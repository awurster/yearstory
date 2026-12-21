"""End-to-end test of the fictional demo using an isolated local Chromium."""
import json
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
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


def run(base):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(accept_downloads=True)
        page = context.new_page()
        errors, requests = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: requests.append(r.url))
        response = page.goto(base)
        assert "object-src 'none'" in response.headers["content-security-policy"]
        expect(page.locator(".module")).to_have_count(4)
        expect(page.locator(".stock-photo")).to_have_count(4)
        for img in page.locator(".stock-photo").all():
            img.scroll_into_view_if_needed()
            expect(img).to_have_js_property("complete", True)
            assert img.evaluate("(i) => i.naturalWidth > 0")
        for code in ("es", "de", "uk", "en"):
            page.locator(f'[data-lang="{code}"]').click()
            expect(page.locator("#story")).to_have_attribute("lang", code)
            expect(page.locator("h1 span").first).to_have_text(SAMPLE["cover"][code]["title"])
            expect(page.locator(".module h2").first).to_have_text(SAMPLE["modules"][0]["copy"][code]["title"])
        page.locator("#appearance").select_option("dark")
        page.locator("#monochrome").click()
        expect(page.locator("body")).to_have_attribute("data-appearance", "dark")
        expect(page.locator("#story")).to_have_css("filter", "grayscale(1)")
        for width in (320, 390, 430, 1440):
            page.set_viewport_size({"width":width, "height":900})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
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
        other=browser.new_context(color_scheme="light")
        peer=other.new_page()
        peer.goto(base+"editor/")
        expect(peer.locator("h1 span").first).to_have_text(SAMPLE["cover"]["en"]["title"])
        expect(peer.locator("body")).to_have_attribute("data-appearance", "light")
        page.locator("#settings").click()
        with page.expect_download() as downloaded:
            page.locator("#export").click()
        draft=json.loads(Path(downloaded.value.path()).read_text())
        assert draft["cover"]["en"]["title"]=="Browser-only test"
        def import_json(data):
            page.locator("#file").set_input_files({"name":"qa.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
        bad=json.loads(json.dumps(SAMPLE))
        bad["modules"][0]["link"]="javascript:alert(1)"
        import_json(bad)
        expect(page.locator("#status")).to_contain_text("Import rejected")
        malformed=json.loads(json.dumps(SAMPLE))
        malformed["modules"]=[None]
        import_json(malformed)
        expect(page.locator("#status")).to_contain_text("Import rejected")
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
        assert all(r.startswith(base) for r in requests), requests
        assert not errors, errors
        browser.close()
    print("Browser QA passed: seasonal images, four languages, view preferences, responsive layout, storage isolation, export, hostile imports, preview, reset, and same-origin requests.")


if __name__ == "__main__":
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        run(f"http://127.0.0.1:{server.server_port}/")
    finally:
        server.shutdown()
