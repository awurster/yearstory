"""End-to-end test of the fictional demo using an isolated local Chromium."""
import base64
import ctypes
import json
import os
import tempfile
import threading
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
import pypdfium2
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / "examples/mobile-editor"
SAMPLE = json.loads((ROOT / "demo.json").read_text())


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        for line in (ROOT / "_headers").read_text().splitlines():
            if line.startswith("  ") and ":" in line:
                key, value = line.strip().split(":", 1)
                self.send_header(key, value.strip())
        super().end_headers()

    def log_message(self, *args):
        pass


PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAICAIAAABPmPnhAAAAEUlEQVR4nGM4oKCABzEMV2kA9TJQASd8LEQAAAAASUVORK5CYII=")


def first_time_user(browser, base, errors):
    """The path from the sample to a finished newsletter, as someone would do it on a phone."""
    context = browser.new_context(accept_downloads=True, viewport={"width": 375, "height": 812})
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.goto(base)
    page.locator("#start").click()
    expect(page.locator("#start-prompt")).to_have_value((ROOT / "start-prompt.txt").read_text().strip())
    page.locator("#start-close").click()
    page.goto(base + "editor/")
    expect(page.locator(".module")).to_have_count(4)
    header = page.locator(".studio")
    assert header.bounding_box()["height"] < 120, header.bounding_box()
    page.locator(".sn-contents a").last.click()
    title = page.locator(".module h2").last
    page.wait_for_timeout(300)
    assert title.bounding_box()["y"] >= header.bounding_box()["height"], "contents link lands behind the header"
    expect(page.locator(".primary").first).to_have_text("Preview")

    # Language flags: editing one language marks the others until each is checked.
    page.locator("h1 span").first.fill("Changed headline")
    page.locator("h1 span").first.blur()
    page.locator("#view").click()
    expect(page.locator('[data-lang="es"]')).to_have_attribute("data-stale", "")
    page.locator('[data-lang="es"]').click()
    expect(page.locator("h1 span").first).to_have_text(SAMPLE["cover"]["es"]["title"])
    page.locator("h1 span").first.focus()
    page.locator("h1 span").first.blur()
    expect(page.locator('[data-lang="es"]')).not_to_have_attribute("data-stale", "")
    expect(page.locator('[data-lang="de"]')).to_have_attribute("data-stale", "")
    page.locator('[data-lang="en"]').click()
    page.locator("#view").click()

    # A blank story, the year, a new section and numbers.
    page.locator("#settings").click()
    page.locator("#blank").click()
    expect(page.locator(".stock-photo")).to_have_count(0)
    page.locator("#year").fill("2025")
    page.locator("#year").blur()
    expect(page.locator(".sn-issue strong")).to_have_text("2025")
    page.locator("#kind").select_option("stats")
    page.locator("#add").click()
    page.wait_for_timeout(300)
    added = page.locator('.module[data-kind="stats"]')
    box = added.bounding_box()
    assert header.bounding_box()["height"] <= box["y"] < 812, box
    assert added.locator("h2").evaluate("(e) => e === document.activeElement")
    added.locator("h2").fill("Our numbers")
    added.locator(".add-number").click()
    added.locator(".stat strong span").first.fill("4100")
    added.locator(".stat strong span").nth(1).fill("km")
    added.locator(".stat small").first.fill("travelled")
    added.locator(".stat small").first.blur()

    # A photo from the device: shown, kept after a reload, never uploaded.
    page.locator("h1 span").first.fill("Our first year")
    page.locator("h1 span").first.blur()
    with page.expect_file_chooser() as chooser:
        page.locator(".module .photo-actions button").first.click()
    chooser.value.set_files({"name": "me.png", "mimeType": "image/png", "buffer": PNG})
    expect(page.locator(".stock-photo")).to_have_count(1)
    expect(page.locator("#status")).to_have_text("Saved on this device")
    page.reload()
    expect(page.locator(".stock-photo")).to_have_count(1)
    assert page.locator(".stock-photo").evaluate("async (i) => { await i.decode(); return i.naturalWidth; }") == 10
    with page.expect_file_chooser() as chooser:
        page.locator(".frame .photo-actions button").first.click()
    chooser.value.set_files({"name": "IMG_1.HEIC", "mimeType": "image/heic", "buffer": b"not decodable here"})
    expect(page.locator("#status")).to_contain_text("Photo Kind: JPEG")
    with page.expect_file_chooser() as chooser:
        page.locator(".frame .photo-actions button").first.click()
    chooser.value.set_files({"name": "IMG_1.MOV", "mimeType": "video/quicktime", "buffer": b"motion"})
    expect(page.locator("#status")).to_contain_text("Live Photo is added as a still")

    # Print: readable numbers, no empty slots or editing buttons.
    page.emulate_media(media="print")
    expect(page.locator(".photo.empty").first).to_be_hidden()
    expect(page.locator(".photo-actions").first).to_be_hidden()
    expect(page.locator(".stats")).to_have_css("color", "rgb(17, 17, 17)")
    expect(page.locator(".stock-photo")).to_have_css("filter", "none")
    page.emulate_media(media="screen")

    # The finished file: only finished content, works offline, asks the network for nothing.
    page.locator("#mode").click()
    expect(page.locator(".frame")).to_have_count(0)
    page.locator("#print").click()
    with page.expect_download() as downloaded:
        page.locator("#download").click()
    text = Path(downloaded.value.path()).read_text()
    body = text.split("</style>")[1]
    for word in ("<script", "contenteditable", "photo-actions", "blob:", "local:", "Fictional", "Add a photo"):
        assert word not in body, word
    offline = browser.new_context(offline=True, viewport={"width": 390, "height": 800})
    reader = offline.new_page()
    seen = []
    reader.on("request", lambda r: seen.append(r.url))
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "newsletter.html"
        path.write_text(text)
        reader.goto(path.as_uri())
        expect(reader.locator("h1")).to_contain_text("Our first year")
        expect(reader.locator(".stat")).to_contain_text("4100 km")
        expect(reader.locator(".stock-photo")).to_have_count(1)
        assert reader.locator(".stock-photo").evaluate("(i) => i.naturalWidth") == 10
        assert reader.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert reader.evaluate("document.fonts.ready.then(() => [...document.fonts].some(f => f.status === 'loaded'))")
    assert all(u.startswith(("file:", "data:")) for u in seen), [u[:80] for u in seen]
    offline.close()
    context.close()


COLORS = """() => [...document.querySelectorAll("#story, #story *")].map(e => {
  const s = getComputedStyle(e); return [e.tagName, e.className, s.color, s.backgroundColor, s.textShadow].join(" ");
})"""


def appearance_and_print(browser, base, errors):
    """The theme follows the device until someone chooses one, and paper always gets the light colors."""
    context = browser.new_context(color_scheme="dark", viewport={"width": 1000, "height": 800})
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    body, theme = page.locator("body"), page.locator("#appearance")
    page.goto(base)
    expect(theme).to_have_value("system")
    expect(body).to_have_attribute("data-appearance", "dark")
    page.emulate_media(color_scheme="light")
    expect(body).to_have_attribute("data-appearance", "light")
    theme.select_option("dark")
    page.reload()
    expect(theme).to_have_value("dark")
    expect(body).to_have_attribute("data-appearance", "dark")
    theme.select_option("light")
    page.emulate_media(color_scheme="dark")
    expect(body).to_have_attribute("data-appearance", "light")
    theme.select_option("system")
    expect(body).to_have_attribute("data-appearance", "dark")

    # Choices saved by the old on/off button carry over; anything unreadable follows the device.
    for saved, value in (({"dark": True}, "dark"), ({"dark": False}, "light"), ({"theme": "neon"}, "system")):
        page.evaluate("v => localStorage.setItem('yearstory-view-v1', JSON.stringify(v))", saved)
        page.reload()
        expect(theme).to_have_value(value)

    # Print opens the PDF dialog. Only a draft carries the privacy warning.
    page.locator("#print").click()
    expect(page.locator("#share-dialog")).to_contain_text("fictional")
    expect(page.locator("#pdf-status")).to_contain_text("Ready")
    page.locator("#share-close").click()
    page.goto(base + "editor/")
    expect(page.locator(".module")).to_have_count(4)
    page.locator("#print").click()
    expect(page.locator("#share-dialog")).to_contain_text("private")
    page.locator("#share-close").click()
    expect(page.locator("h1 [contenteditable], h1[contenteditable]").first).to_be_visible()

    # The keyboard focus outline stays easy to see in both themes.
    page.locator("#settings").click()
    for choice, outline in (("light", "rgb(53, 116, 179)"), ("dark", "rgb(130, 191, 255)")):
        theme.select_option(choice)
        for control in ("#undo", "#year", "#appearance"):
            page.locator("#settings").focus()
            page.keyboard.press("Tab")
            page.locator(control).focus()
            if page.locator(control).is_enabled():
                expect(page.locator(control)).to_have_css("outline-color", outline)
                expect(page.locator(control)).to_have_css("outline-style", "solid")
    for style in ("sandy", "editorial-web"):
        page.locator("#format").select_option(style)
        for palette in ("warm-paper", "ink", "pine", "wine"):
            page.locator("#palette").select_option(palette)
            seen = []
            for choice in ("light", "dark"):
                theme.select_option(choice)
                page.emulate_media(media="print")
                seen.append(page.evaluate(COLORS))
                page.emulate_media(media="screen")
            assert seen[0] == seen[1], (style, palette, [x for x in zip(*seen) if x[0] != x[1]][:3])
    page.emulate_media(media="print")
    expect(page.locator(".module").first).to_have_css("break-inside", "avoid")
    page.emulate_media(media="screen")
    page.locator("#lettering").select_option("shadow-black")
    page.locator("#module").select_option(index=1)
    page.locator("#tone").select_option("dark")
    page.emulate_media(media="print")
    expect(page.locator("h1 span").first).to_have_css("color", "rgb(17, 17, 17)")
    expect(page.locator('.module[data-tone="dark"]').first).to_have_css("color", "rgb(17, 17, 17)")
    context.close()


def print_margins(browser, base, errors):
    """Text keeps its distance from the paper's edge, even with "Margins: None" in the print dialog."""
    page = browser.new_page(viewport={"width": 1200, "height": 900}, bypass_csp=True)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "/", wait_until="networkidle")
    assert page.locator("#story img[loading=lazy]").count() == 0, "photos you haven't scrolled to would print blank"
    page.add_style_tag(content="@page{margin:0!important}")
    document = pypdfium2.PdfDocument(page.pdf(format="A4", print_background=True, prefer_css_page_size=False))
    assert len(document) >= 2
    for number in range(len(document)):
        sheet = document[number]
        width, height = sheet.get_size()
        text = sheet.get_textpage()
        boxes = [text.get_charbox(i) for i in range(text.count_chars()) if text.get_text_range(i, 1).strip()]
        assert min(b[0] for b in boxes) > 28 and max(b[2] for b in boxes) < width - 28, f"side margin on page {number + 1}"
        assert min(b[1] for b in boxes) > 28 and max(b[3] for b in boxes) < height - 28, f"top or bottom margin on page {number + 1}"
    page.close()


def read_pdf(page, paper):
    """Make a PDF through the dialog, then return its text, photo count, size and page count."""
    page.locator("#print").click()
    page.locator("#pdf-size").select_option(paper)
    expect(page.locator("#pdf-status")).to_contain_text("Ready", timeout=30000)
    assert page.locator("#print-open").get_attribute("href").startswith("blob:")
    with page.expect_download() as downloaded:
        page.locator("#pdf-download").click()
    data = Path(downloaded.value.path()).read_bytes()
    page.locator("#share-close").click()
    document, text, photos = pypdfium2.PdfDocument(data), [], 0
    for sheet in document:
        width, height = sheet.get_size()
        assert (round(width), round(height)) == {"A4": (595, 842), "Letter": (612, 792), "Phone": (390, 720)}[paper]
        edge = 15 if paper == "Phone" else 30
        words = sheet.get_textpage()
        text.append(words.get_text_range())
        for i in range(words.count_chars()):
            if not words.get_text_range(i, 1).strip():
                continue
            left, bottom, right, top = words.get_charbox(i)
            assert edge <= left and right <= width - edge and 12 <= bottom and top <= height - edge, (text[-1][i:i + 20], left, bottom)
        photos += sum(1 for item in sheet.get_objects() if item.type == 3 and item.get_px_size()[0] > 300)
    return " ".join(" ".join(text).split()), photos, len(data), len(document), pdf_links(document)


def pdf_links(document):
    """Every web address the PDF links to, and proof that links hold no other kind of action."""
    raw, found = pypdfium2.raw, []
    for sheet in document:
        position, link = ctypes.c_int(0), raw.FPDF_LINK()
        while raw.FPDFLink_Enumerate(sheet, position, link):
            action = raw.FPDFLink_GetAction(link)
            if not action:
                continue
            assert raw.FPDFAction_GetType(action) == raw.PDFACTION_URI
            size = raw.FPDFAction_GetURIPath(document, action, None, 0)
            buffer = ctypes.create_string_buffer(size)
            raw.FPDFAction_GetURIPath(document, action, buffer, size)
            found.append(buffer.value.decode())
    return found


def pdf_download(browser, base, errors):
    """The PDF has every word and photo, inside the margins, at a size that suits a chat app."""
    context = browser.new_context(accept_downloads=True)
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "editor/")
    expect(page.locator(".module")).to_have_count(4)
    for code, paper in (("en", "A4"), ("uk", "Letter")):
        page.locator(f'[data-lang="{code}"]').click()
        text, photos, size, pages, _ = read_pdf(page, paper)
        for module in SAMPLE["modules"]:
            assert " ".join(module["copy"][code]["body"].split())[:40] in text, (code, text)
        assert (photos, pages) == (4, 2) and size < 1_500_000, (photos, pages, size)
    page.locator('[data-lang="en"]').click()

    story = json.loads(json.dumps(SAMPLE))
    story["theme"]["format"] = "photo-journal"
    story["cover"]["en"]["title"] = "A very long headline about a very long year " * 3
    story["coverPhotoId"] = "stock-summer"
    sections = []
    for i in range(12):
        module = json.loads(json.dumps(SAMPLE["modules"][i % 4]))
        module.update(id=f"m{i}", layout=("split", "reverse", "stack", "full")[i % 4], photoIds=[["stock-spring"], [], ["stock-autumn", "stock-winter", "stock-spring"]][i % 3])
        module["copy"]["en"].update(title=f"Chapter {i}", body=" ".join(f"s{i}w{n}" for n in range(60 * i + 5)) + "\n\nŁukasz 🎉 " + "x" * 200)
        sections.append(module)
    sections[1]["statItems"] = [{"label": {"en": "driven"}, "value": 4100, "unit": "km", "method": "m", "certainty": "estimated"}]
    addresses = ["https://en.wikipedia.org/wiki/Mercury_(planet)", "https://example.org/)/S/JavaScript/JS(app.alert(1))", "https://example.org/(open"]
    for module, address in zip(sections, addresses):
        module["link"] = address
    story["modules"] = sections
    page.locator("#file").set_input_files({"name": "long.json", "mimeType": "application/json", "buffer": json.dumps(story).encode()})
    expect(page.locator(".module")).to_have_count(12)
    for paper, limit in (("A4", 3_000_000), ("Phone", 6_000_000)):
        text, photos, size, pages, links = read_pdf(page, paper)
        found = text.split()
        for i in range(12):
            assert [w for w in found if w.startswith(f"s{i}w")] == [f"s{i}w{n}" for n in range(60 * i + 5)], (paper, i)
        assert links == addresses, links
        assert "4100 km" in text and "approx." in text
        assert photos == 17 and size < limit, (paper, photos, size)

    # Web page: the steps follow the chosen host. Own site: a ZIP that a static host can unpack.
    page.locator("#print").click()
    expect(page.locator("#web-prompt")).to_be_hidden()
    page.locator("#web-host").select_option("chatgpt")
    expect(page.locator("#web-prompt")).to_be_visible()
    expect(page.locator('p[data-host="chatgpt"]')).to_be_visible()
    expect(page.locator('p[data-host="claude"]')).to_be_hidden()
    page.locator("#share-dialog summary").click()
    with page.expect_download() as downloaded:
        page.locator("#site").click()
    with zipfile.ZipFile(downloaded.value.path()) as site:
        assert site.testzip() is None and sorted(site.namelist()) == ["_headers", "index.html"]
        assert "noindex" in site.read("_headers").decode()
        html = site.read("index.html").decode().split("</style>")[1]
        assert "s11w600" in html and "Łukasz 🎉" in html and "contenteditable" not in html and "<script" not in html
    page.locator("#share-close").click()
    context.close()


def feedback(browser, base, errors):
    """Feedback becomes a GitHub draft with technical context and nothing from the story."""
    context = browser.new_context()
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "editor/")
    page.locator("h1 span").first.fill("Secret family headline")
    page.locator("h1 span").first.blur()
    page.locator("#feedback").click()
    page.locator("#feedback-kind").select_option("idea")
    page.locator("#feedback-text").fill("Add a recipe page & more")

    def draft():
        address = urlsplit(page.locator("#feedback-open").get_attribute("href"))
        assert address.netloc + address.path == "github.com/awurster/yearstory/issues/new"
        assert (ROOT.parents[1] / ".github/ISSUE_TEMPLATE" / parse_qs(address.query)["template"][0]).is_file()
        return parse_qs(address.query)
    fields = draft()
    assert fields["template"] == ["idea.yml"] and fields["details"] == ["Add a recipe page & more"]
    assert "Page: editor" in fields["context"][0] and "Browser: " in fields["context"][0]
    assert "Secret" not in str(fields)
    page.locator("#feedback-text").fill("Ї" * 3000)
    assert "details" not in draft()
    expect(page.locator("#feedback-status")).to_contain_text("too long")
    page.goto(base)
    page.locator("#feedback").click()
    assert "Page: sample" in draft()["context"][0]
    context.close()


def run(base):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        context = browser.new_context(accept_downloads=True)
        page = context.new_page()
        errors, requests = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: requests.append(r.url))
        response = page.goto(base)
        assert "object-src 'none'" in response.headers["content-security-policy"]
        expect(page.locator(".module")).to_have_count(4)
        expect(page.locator(".stock-photo")).to_have_count(4)
        expect(page.locator("#story")).to_have_class("sandy")
        expect(page.locator(".sn-masthead .masthead")).to_have_text(SAMPLE["cover"]["en"]["masthead"])
        expect(page.locator(".sn-ticker a")).to_have_count(4)
        expect(page.locator(".sn-contents a")).to_have_count(4)
        for link in page.locator(".sn-contents a").all():
            assert page.locator(link.get_attribute("href")).count() == 1
        expect(page.locator(".sn-issue strong")).to_have_text(str(SAMPLE["year"]))
        for img in page.locator(".stock-photo").all():
            img.scroll_into_view_if_needed()
            expect(img).to_have_js_property("complete", True)
            assert img.evaluate("(i) => i.naturalWidth > 0")
        for code in ("es", "de", "uk", "en"):
            page.locator(f'[data-lang="{code}"]').click()
            expect(page.locator("#story")).to_have_attribute("lang", code)
            expect(page.locator("h1 span").first).to_have_text(SAMPLE["cover"][code]["title"])
            expect(page.locator(".module h2").first).to_have_text(SAMPLE["modules"][0]["copy"][code]["title"])
        page.locator("#newsprint").click()
        expect(page.locator("#story")).to_have_attribute("data-photos","newsprint")
        page.reload()
        expect(page.locator("#newsprint")).to_have_attribute("aria-pressed","true")
        expect(page.locator("#story")).to_have_attribute("data-photos","newsprint")
        page.locator("#newsprint").click()
        expect(page.locator("#story")).to_have_attribute("data-photos","color")
        page.locator("#appearance").select_option("dark")
        page.locator("#monochrome").click()
        expect(page.locator("body")).to_have_attribute("data-appearance", "dark")
        expect(page.locator("#story")).to_have_css("filter", "grayscale(1)")
        for width in (320, 390, 430, 1440):
            page.set_viewport_size({"width":width, "height":900})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        for lang_code in ("en","es","de","uk"):
            page.locator(f'[data-lang="{lang_code}"]').click()
            for width in (320,390,430,820,1440):
                page.set_viewport_size({"width":width,"height":900})
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (lang_code,width)
        page.locator('[data-lang="en"]').click()
        page.emulate_media(media="print")
        expect(page.locator(".studio")).to_be_hidden()
        expect(page.locator(".sn-ticker")).to_be_hidden()
        page.emulate_media(media="screen")
        page.goto(base+"editor/")
        expect(page.locator(".module")).to_have_count(4)
        expect(page.locator("body")).to_have_attribute("data-appearance", "dark")
        expect(page.locator("#story")).to_have_css("filter", "grayscale(1)")
        title=page.locator("h1 span").first
        title.fill("Browser-only test")
        title.blur()
        expect(page.locator("#status")).to_have_text("Saved on this device")
        page.reload()
        expect(title).to_have_text("Browser-only test")
        reader=context.new_page()
        reader.goto(base)
        expect(reader.locator("h1 span").first).to_have_text(SAMPLE["cover"]["en"]["title"])
        other=browser.new_context()
        peer=other.new_page()
        peer.goto(base+"editor/")
        expect(peer.locator("h1 span").first).to_have_text(SAMPLE["cover"]["en"]["title"])
        expect(peer.locator("body")).to_have_attribute("data-appearance", "light")
        page.locator("#settings").click()
        page.locator("#format").select_option("editorial-web")
        expect(page.locator(".sn-masthead")).to_have_count(0)
        page.locator("#format").select_option("sandy")
        expect(page.locator(".sn-masthead")).to_have_count(1)
        module_title=page.locator(".module h2").first
        module_title.fill("Edited seasonal headline")
        module_title.blur()
        expect(page.locator(".sn-contents a").first).to_contain_text("Edited seasonal headline")
        page.locator("#undo").click()
        expect(module_title).to_have_text(SAMPLE["modules"][0]["copy"]["en"]["title"])
        with page.expect_download() as downloaded:
            page.locator("#export").click()
        draft=json.loads(Path(downloaded.value.path()).read_text())
        assert draft["cover"]["en"]["title"]=="Browser-only test"
        def import_json(data):
            page.locator("#file").set_input_files({"name":"qa.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
        bad=json.loads(json.dumps(SAMPLE))
        bad["modules"][0]["link"]="javascript:alert(1)"
        import_json(bad)
        expect(page.locator("#status")).to_contain_text("Couldn't open that backup")
        malformed=json.loads(json.dumps(SAMPLE))
        malformed["modules"]=[None]
        import_json(malformed)
        expect(page.locator("#status")).to_contain_text("Couldn't open that backup")
        hostile=json.loads(json.dumps(SAMPLE))
        hostile["cover"]["en"]["title"]='<img src=x onerror="alert(1)">'
        hostile["media"][0]["src"]="https://example.invalid/track"
        import_json(hostile)
        expect(title).to_have_text(hostile["cover"]["en"]["title"])
        expect(page.locator(".stock-photo")).to_have_count(3)
        expect(page.locator(".frame")).to_have_count(1)
        page.locator("#mode").click()
        expect(page.locator("[contenteditable]")).to_have_count(0)
        expect(title).to_have_text(hostile["cover"]["en"]["title"])
        page.locator("#mode").click()
        page.locator("#settings").click()
        page.once("dialog", lambda d: d.accept())
        page.locator("#reset").click()
        expect(title).to_have_text(SAMPLE["cover"]["en"]["title"])
        expect(page.locator(".stock-photo")).to_have_count(4)
        expect(page.locator(".sn-contents a")).to_have_count(4)
        appearance_and_print(browser, base, errors)
        print_margins(browser, base, errors)
        pdf_download(browser, base, errors)
        feedback(browser, base, errors)
        first_time_user(browser, base, errors)
        assert all(r.startswith((base, "blob:"+base)) for r in requests), requests
        assert not errors, errors
        browser.close()
    print("Browser QA passed: Sandy masthead and navigation, seasonal images, four languages, print, appearance and photo styles, responsive layout, format selection, inline navigation refresh, undo, storage isolation, export, hostile imports, preview, reset, same-origin requests, system theme, print colors, A4 and phone PDFs, web page and site downloads, feedback drafts, and the first-time-user path: starter prompt, phone header, language flags, blank story, numbers, device photos, print and offline newsletter.")


if __name__ == "__main__":
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        run(f"http://127.0.0.1:{server.server_port}/")
    finally:
        server.shutdown()
