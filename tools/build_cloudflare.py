#!/usr/bin/env python3
"""Package an approved static site for a private link on Cloudflare.

The result is https://DOMAIN/newsletters/<random key>/<version>. Makes or updates a private
folder ready for `wrangler deploy`; one folder holds every letter for a domain. Uploads nothing.
"""
import argparse
import hashlib
import html
import json
import os
import re
import secrets
import shutil
import string
from pathlib import Path

HERE = Path(__file__).resolve().parent
ALLOWED = set(".html .css .js .mjs .woff .woff2 .ttf .otf .txt .jpg .jpeg .png .webp .avif .gif .svg .ico .mp4 .webm .pdf .webmanifest".split())
IGNORED = {"_headers", "_redirects", ".DS_Store", ".assetsignore"}
MAX_FILE = 25 * 1024 * 1024
MAX_FILES = 20000
KEY_LETTERS = string.ascii_letters + string.digits
MARKER = ".yearstory-cloudflare"
COVER = "link-preview.jpg"
MAX_COVER = 300 * 1024  # WhatsApp may skip bigger pictures


def fail(message):
    raise SystemExit(message)


def has_location(path):
    data = path.read_bytes()
    if path.suffix.lower() in {".jpg", ".jpeg"}:
        try:
            from PIL import Image
        except ImportError:
            return b"Exif\0\0" in data[:65536]  # can't look inside, so treat any camera data as a problem
        with Image.open(path) as image:
            return bool(image.getexif().get_ifd(0x8825))
    return path.suffix.lower() == ".mp4" and (b"\xa9xyz" in data or b"location.ISO6709" in data)


def site_files(site):
    if not (site / "index.html").is_file():
        fail(f"No index.html in {site}. Choose the folder that holds the site itself.")
    files, problems = [], []
    for path in sorted(site.rglob("*")):
        name = path.relative_to(site)
        if path.is_symlink():
            problems.append(f"{name}: is a link to another file")
        elif path.is_file() and path.name not in IGNORED:
            if path.suffix.lower() not in ALLOWED or any(p.startswith(".") for p in name.parts):
                problems.append(f"{name}: not a website file")
            elif path.stat().st_size > MAX_FILE:
                problems.append(f"{name}: larger than Cloudflare's 25 MiB limit")
            elif has_location(path):
                problems.append(f"{name}: may contain the place it was taken")
            files.append(name)
    if problems:
        fail("Nothing was made. Fix or remove these first:\n- " + "\n- ".join(problems))
    return files


def preview_tags(page, title, summary):
    """Title, summary and picture for the card that chat apps show under a link."""
    if re.search(r'property=["\']og:', page):
        fail("The page already has link preview tags. Change those instead of using --summary and --cover.")
    found = re.search(r"<title>(.*?)</title>", page, re.S)
    if not found:
        fail("index.html needs a <title> for the link preview.")
    values = {"type": "article", "title": html.escape(title) if title else found[1].strip(),
              "description": html.escape(summary), "image": COVER}
    tags = "".join(f'\n<meta property="og:{name}" content="{value}">' for name, value in values.items())
    return page[:found.end()] + tags + '\n<meta name="twitter:card" content="summary_large_image">' + page[found.end():]


def full_image_address(page, base):
    """Chat apps ignore relative picture addresses, and only this tool knows the full one."""
    def fix(tag):
        return re.sub(r'(content=["\'])(?![a-z]+:|/)', lambda m: m[1] + base, tag[0])
    return re.sub(r'<meta[^>]*property=["\']og:image["\'][^>]*>', fix, page)


def private_write(path, text):
    path.unlink(missing_ok=True)
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as handle:
        handle.write(text)


def package(site, output, domain, letter, version="live", rotate=False, title="", summary="", cover=""):
    """Add or replace one version of one letter. Returns the number of files and the link file."""
    site, output = Path(site).expanduser().resolve(), Path(output).expanduser().resolve()
    if not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}", domain):
        fail("--domain must be a plain address such as example.com, without https://.")
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?", letter):
        fail("--letter can use only small letters, numbers and dashes.")
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]{0,28}[a-z0-9])?", version):
        fail("--version can use only small letters, numbers, dots and dashes.")
    if output == site or output in site.parents or site in output.parents:
        fail("Choose an output folder outside the site folder.")
    if any((folder / ".git").exists() for folder in (output, *output.parents)):
        fail("The output holds private content and keys, so it can't be inside a Git repository.")
    if output.exists() and any(output.iterdir()) and not (output / MARKER).is_file():
        fail(f"{output} already has other files in it. Choose a new folder.")
    state = json.loads((output / MARKER).read_text()) if (output / MARKER).is_file() else {"domain": domain, "keys": {}}
    if state["domain"] != domain:
        fail(f"That folder belongs to {state['domain']}. Choose a new folder.")
    files = site_files(site)
    if bool(summary) != bool(cover) or (title and not cover):
        fail("A link preview needs both --summary and --cover.")
    if cover:
        cover = Path(cover).expanduser()
        if not cover.is_file() or cover.read_bytes()[:3] != b"\xff\xd8\xff" or cover.stat().st_size > MAX_COVER:
            fail("--cover must be a JPEG of at most 300 KB. 1200 x 630 works best.")
        if has_location(cover):
            fail("The cover picture may contain the place it was taken.")
        index = preview_tags((site / "index.html").read_text(encoding="utf-8"), title, summary)

    output.mkdir(parents=True, exist_ok=True)
    output.chmod(0o700)
    # Clear this version first, or something you took out of the letter would stay online.
    public = output / "public"
    shutil.rmtree(public / letter / version, ignore_errors=True)
    for file in files:
        target = public / letter / version / file
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(site / file, target)
    if cover:
        shutil.copyfile(cover, public / letter / version / COVER)
        (public / letter / version / "index.html").write_text(index, encoding="utf-8")
    total = sum(p.is_file() for p in public.rglob("*"))
    if total > MAX_FILES:
        fail(f"{total} files in all: more than Cloudflare's free limit of {MAX_FILES}. Remove an old version from {public}.")
    shutil.copyfile(HERE / "cloudflare/worker.mjs", output / "worker.mjs")

    keys = state["keys"]
    if rotate or letter not in keys:
        keys[letter] = "".join(secrets.choice(KEY_LETTERS) for _ in range(32))
    base = f"https://{domain}/newsletters/{{}}/{{}}/"
    for page in public.rglob("*.html"):
        name, tag, *inside = page.relative_to(public).parts
        if name == letter:
            # After a new link, the other versions still carry the old address, so swap that too.
            text = page.read_text(encoding="utf-8")
            new = re.sub(re.escape(f"https://{domain}/newsletters/") + r"[A-Za-z0-9]{32}/", f"https://{domain}/newsletters/{keys[letter]}/", text)
            new = full_image_address(new, base.format(keys[letter], tag) + "".join(f"{folder}/" for folder in inside[:-1]))
            if new != text:
                page.write_text(new, encoding="utf-8")
    letters = {hashlib.sha256(key.encode()).hexdigest(): name for name, key in keys.items()}
    private_write(output / MARKER, json.dumps(state))
    private_write(output / "secrets.json", json.dumps({"LETTERS": json.dumps(letters)}))
    share = output / f"link-{letter}.txt"
    versions = sorted((p.name for p in (public / letter).iterdir()), key=lambda name: (name != "live", name))
    private_write(share, "".join(f"https://{domain}/newsletters/{keys[letter]}/{name}\n" for name in versions))
    (output / "wrangler.jsonc").write_text(json.dumps({
        "name": "newsletters", "main": "worker.mjs", "compatibility_date": "2026-12-01",
        "assets": {"directory": "./public", "binding": "ASSETS", "run_worker_first": True,
                   "html_handling": "none", "not_found_handling": "none"},
        "routes": [{"pattern": f"{domain}/newsletters/*", "zone_name": domain}],
        "workers_dev": False, "preview_urls": False, "send_metrics": False,
        "observability": {"enabled": False}, "secrets": {"required": ["LETTERS"]},
    }, indent=2) + "\n")
    return len(files), share


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", help="Folder with the approved site (it must contain index.html)")
    parser.add_argument("--output", required=True, help="Private folder to make or update, outside any Git repository")
    parser.add_argument("--domain", required=True, help="Domain on Cloudflare, such as example.com")
    parser.add_argument("--letter", required=True, help="Private name for this letter, such as family-2026. Readers don't see it")
    parser.add_argument("--version", default="live", help="Last part of the address (default: live)")
    parser.add_argument("--summary", default="", help="One or two sentences for the card chat apps show under the link")
    parser.add_argument("--cover", default="", help="JPEG for that card, at most 300 KB, best at 1200 x 630")
    parser.add_argument("--title", default="", help="Title for that card (default: the page's own title)")
    parser.add_argument("--rotate", action="store_true", help="Make a new link; the old one stops working after you deploy")
    args = parser.parse_args()
    count, share = package(args.site, args.output, args.domain, args.letter, args.version, args.rotate,
                           args.title, args.summary, args.cover)
    print(f"Packaged {count} files. Nothing is online yet.")
    print(f"The link is in {share}. Keep that whole folder private.")


if __name__ == "__main__":
    main()
