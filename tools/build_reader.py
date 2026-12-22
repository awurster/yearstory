#!/usr/bin/env python3
"""Build one shareable, offline HTML newsletter from a story JSON and a folder of photos.

  python3 tools/build_reader.py private/story.json --photos private/photos --output private/newsletter.html

A photo is matched by its media ID (galicia.jpg for "galicia") or by the file name in "src".
Only photos marked approved are used. Every photo is redrawn, so location and camera data is
left out. Photos need Pillow; stories without photos need only Python.
"""
import argparse
import base64
import html
import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "examples/mobile-editor"
MAX_SIDE, LONG_BODY = 1800, 600
IMAGE_TYPES = (".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif")
HEIC_HELP = ("can't be opened here because it's an iPhone HEIC photo. Send it as a JPEG: on a Mac, "
             "Photos > File > Export, then Photo Kind: JPEG. Or install pillow-heif.")
POLICY = ("default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; "
          "base-uri 'none'; form-action 'none'")
WORDS = {"en": ("In this issue", "Read today", "Annual edition", "approx.", "not confirmed", "Read more"),
         "es": ("En esta edición", "En este número", "Edición anual", "aprox.", "sin confirmar", "Leer más"),
         "de": ("In dieser Ausgabe", "Heute lesen", "Jahresausgabe", "ca.", "nicht bestätigt", "Weiterlesen"),
         "uk": ("У цьому випуску", "Читайте сьогодні", "Річний випуск", "прибл.", "не підтверджено", "Читати далі")}


class BuildError(Exception):
    pass


def esc(value):
    return html.escape(str(value), quote=True)


def tag(name, css, text):
    return f'<{name} class="{css}">{esc(text)}</{name}>' if text else ""


def photo_matches(media, files):
    """Return the files named after the media ID, and those named like its "src"."""
    wanted = Path(media["src"].replace("\\", "/")).name.lower()
    return [p for p in files if p.stem == media["id"]], [p for p in files if p.name.lower() == wanted]


def find_photo(media, folder, others=()):
    if not folder:
        return None
    files = [p for p in sorted(Path(folder).iterdir()) if p.is_file() and not p.is_symlink() and p.suffix.lower() in IMAGE_TYPES]
    by_id, by_src = photo_matches(media, files)
    found = by_id or by_src
    if len(found) > 1:
        raise BuildError(f"More than one file matches the photo {media['id']}: {', '.join(p.name for p in found)}. Keep only one")
    for other in others if found else ():
        same_photo = other["approved"] and other["src"] == media["src"]
        if other["id"] != media["id"] and not same_photo and found[0] in sum(photo_matches(other, files), []):
            raise BuildError(f"{found[0].name} matches two photos, {media['id']} and {other['id']}. Name each file after its media ID")
    return found[0] if found else None


def open_photo(path):
    try:
        from PIL import Image
    except ImportError:
        raise BuildError("Photos need Pillow. Run: python3 -m pip install Pillow")
    if path.suffix.lower() not in (".heic", ".heif"):
        try:
            return Image.open(path, formats=("JPEG", "PNG", "WEBP"))
        except OSError:
            raise BuildError(f"{path.name} isn't a photo that can be opened")
    try:
        import pillow_heif
        pillow_heif.register_heif_opener()
        return Image.open(path, formats=("HEIF",))
    except (ImportError, OSError, ValueError):
        pass
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp) / "photo.jpg"
        source = path.resolve()
        for command in (["sips", "-s", "format", "jpeg", str(source), "--out", str(target)], ["heif-convert", str(source), str(target)]):
            if shutil.which(command[0]) and subprocess.run(command, capture_output=True).returncode == 0 and target.is_file():
                image = Image.open(target, formats=("JPEG",))
                image.load()
                return image
    raise BuildError(f"{path.name} {HEIC_HELP}")


def safe_copy(path):
    """Return (data URL, width, height) for a smaller copy that carries no metadata."""
    from PIL import Image, ImageOps
    try:
        image = ImageOps.exif_transpose(open_photo(path)).convert("RGBA")
    except (OSError, ValueError, Image.DecompressionBombError):
        raise BuildError(f"{path.name} isn't a photo that can be opened")
    image.thumbnail((MAX_SIDE, MAX_SIDE))
    clean = Image.new("RGB", image.size, "white")
    clean.paste(image, mask=image.getchannel("A"))
    out = io.BytesIO()
    clean.save(out, "JPEG", quality=86, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode(), *clean.size


def styles(path):
    text = path.read_text(encoding="utf-8")
    text = re.sub(r"@import\s+url\(['\"]?([^'\")]+)['\"]?\);", lambda m: styles(path.parent / m[1]), text)
    return re.sub(r"url\(['\"]?([^'\")]+\.woff2)['\"]?\)",
                  lambda m: "url(data:font/woff2;base64," + base64.b64encode((path.parent / m[1]).read_bytes()).decode() + ")", text)


def figure(photo_ids, caption, media, photos, lang):
    shown = []
    for photo_id in photo_ids:
        if photo_id in photos:
            url, width, height = photos[photo_id]
            alt = media[photo_id]["alt"].get(lang) or media[photo_id]["alt"].get("en", "")
            shown.append(f'<div class="sn-photo-print"><img class="stock-photo" src="{url}" width="{width}" height="{height}" alt="{esc(alt)}"></div>')
    return f'<figure class="photo">{"".join(shown)}{tag("figcaption", "", caption)}</figure>' if shown else ""


def stats(items, lang, words):
    out = []
    for item in items:
        certainty = item["certainty"]
        note = words[3] if certainty in ("estimated", "mixed") else words[4] if certainty == "unknown" else ""
        value = " ".join(str(v) for v in (item["value"], item["unit"]) if v != "")
        out.append(f'<div class="stat"><strong>{esc(value)}</strong>{tag("small", "", item["label"].get(lang, ""))}{tag("small", "certainty", note)}</div>')
    return f'<div class="stats">{"".join(out)}</div>' if out else ""


def build(story, folder=None, lang=None):
    if type(story["year"]) is not int or not 1900 <= story["year"] <= 2200:
        raise BuildError("The year must be a whole number from 1900 to 2200")
    lang = lang or story["languages"][0]
    if lang not in story["languages"]:
        raise BuildError(f"This story has no {lang} text. Choose from: {', '.join(story['languages'])}")
    words, theme, cover = WORDS.get(lang, WORDS["en"]), story["theme"], story["cover"][lang]
    sandy = theme["format"] == "sandy"
    media = {m["id"]: m for m in story["media"]}
    used = {story["coverPhotoId"], *(p for m in story["modules"] for p in m["photoIds"])} - {""}
    photos, missing = {}, []
    for photo_id in sorted(used):
        path = find_photo(media[photo_id], folder, story["media"]) if media[photo_id]["approved"] else None
        if path:
            photos[photo_id] = safe_copy(path)
        else:
            missing.append(photo_id)
    sections, contents = [], []
    for m in story["modules"]:
        c = m["copy"][lang]
        get = lambda key: c.get(key, "")
        long_body = ' data-long="true"' if len(get("body")) > LONG_BODY else ""
        parts = [tag("div", "label", get("label")), f"<h2>{esc(get('title'))}</h2>" if get("title") else "",
                 f'<div class="body"{long_body}>{esc(get("body"))}</div>' if get("body") else "",
                 tag("blockquote", "quote", get("quote")), tag("p", "signature", get("signature")),
                 stats(m.get("statItems", []), lang, words)]
        if m.get("link"):
            if not m["link"].startswith("https://"):
                raise BuildError(f"The link in {m['id']} must start with https://")
            parts.append(f'<a href="{esc(m["link"])}" rel="noopener noreferrer" target="_blank">{esc(get("linkLabel") or words[5])}</a>')
        photo = figure(m["photoIds"], get("caption"), media, photos, lang)
        if not photo and not any(parts):
            continue
        anchor = f"story-{m['id']}"
        sections.append(f'<section class="module{" has-photo" if photo else ""}" id="{esc(anchor)}" data-kind="{esc(m["kind"])}" data-layout="{esc(m["layout"])}" '
                        f'data-tone="{esc(m["tone"])}"><div class="copy">{"".join(parts)}</div>{photo}</section>')
        if get("title") or get("label"):
            short = get("label").split("·")[0].strip() or get("title")
            contents.append((anchor, short, get("title") or short))
    cover_photo = figure([story["coverPhotoId"]], cover.get("caption", ""), media, photos, lang)
    accent = f'<span class="accent">{esc(cover["accent"])}</span>' if cover.get("accent") else ""
    hero = f'<div class="hero-copy">{tag("div", "byline", cover.get("byline"))}<h1><span>{esc(cover["title"])}</span>{accent}</h1>{tag("p", "deck", cover["deck"])}</div>{cover_photo}'
    masthead, edition = tag("div", "masthead", cover.get("masthead")), tag("div", "edition", cover.get("edition"))
    top = masthead + edition
    if sandy:
        ticker = "".join(f'<a class="sn-ticker-link" href="#{esc(a)}">{esc(s)}</a>' for a, s, _ in contents)
        listing = "".join(f'<li><a href="#{esc(a)}">{esc(s)}{f"<small>{esc(t)}</small>" if t != s else ""}</a></li>' for a, s, t in contents)
        top = (f'<nav class="sn-ticker" aria-label="{words[0]}"><strong>{words[0]}</strong>{ticker}</nav>' if contents else "") + \
              f'<div class="sn-masthead"><div class="sn-issue"><small>{words[2]}</small><strong>{esc(story["year"])}</strong></div>{masthead or "<div></div>"}' + \
              (f'<div class="sn-issue sn-edition">{edition}</div>' if edition else "<div></div>") + "</div>"
        if contents:
            hero += f'<nav class="sn-contents" aria-label="{words[1]}"><h2 class="sn-contents-heading">{words[1]}</h2><ol class="sn-contents-list">{listing}</ol></nav>'
    title = (cover.get("masthead") or " ".join(filter(None, (cover["title"], cover.get("accent"))))) + f' {story["year"]}'
    css = styles(SITE / "styles.css") + styles(SITE / "themes/sandy/sandy.css")
    page = (f'<!doctype html>\n<html lang="{esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<meta http-equiv="Content-Security-Policy" content="{POLICY}"><meta name="robots" content="noindex"><title>{esc(title)}</title><style>{css}</style></head>'
            f'<body data-mode="newsletter" data-appearance="light" data-monochrome="false"><main id="story" class="{"sandy" if sandy else ""}" lang="{esc(lang)}" '
            f'data-palette="{esc(theme["palette"])}" data-lettering="{esc(theme["lettering"])}" data-format="{esc(theme["format"])}" data-photos="color">'
            f'<section class="cover{" has-photo" if cover_photo else ""}" data-layout="{esc(story["coverLayout"])}">{top}<div class="hero">{hero}</div></section>{"".join(sections)}</main></body></html>\n')
    return page, missing


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("story", type=Path)
    parser.add_argument("--photos", type=Path, help="folder holding the approved photos")
    parser.add_argument("--language", help="language code; defaults to the story's first language")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.photos and not args.photos.is_dir():
            raise BuildError(f"No photo folder at {args.photos}")
        story = json.loads(args.story.read_text(encoding="utf-8"))
        page, missing = build(story, args.photos, args.language)
        unapproved = [m["id"] for m in story["modules"] if m.get("approved") is not True]
        args.output.write_text(page, encoding="utf-8")
    except BuildError as error:
        parser.exit(2, f"{error}\n")
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.exit(2, f"Couldn't build from that story ({type(error).__name__}). Check it with: python3 tools/validate_kit.py --validate story FILE\n")
    print(f"Newsletter saved: {args.output}")
    if missing:
        print("Left out (not approved, or no matching file): " + ", ".join(missing))
    if unapproved:
        print("Check before sharing. These sections are included but not marked approved: " + ", ".join(unapproved), file=sys.stderr)


if __name__ == "__main__":
    main()
