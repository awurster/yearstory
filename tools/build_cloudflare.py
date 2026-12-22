#!/usr/bin/env python3
"""Package an approved static site for Cloudflare, with a lock in front of every file.

Makes a private folder ready for `wrangler deploy`. It uploads nothing itself.
"""
import argparse
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ALLOWED = set(".html .css .js .mjs .woff .woff2 .ttf .otf .txt .jpg .jpeg .png .webp .avif .gif .svg .ico .mp4 .webm .pdf .webmanifest".split())
IGNORED = {"_headers", "_redirects", ".DS_Store", ".assetsignore"}
MAX_FILE = 25 * 1024 * 1024
MAX_FILES = 20000
LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"  # no i, l, o, 0 or 1
MARKER = ".yearstory-cloudflare"
MODES = ("link", "password", "access", "public")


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
    if len(files) > MAX_FILES:
        problems.append(f"{len(files)} files: more than Cloudflare's free limit of {MAX_FILES}")
    if problems:
        fail("Nothing was made. Fix or remove these first:\n- " + "\n- ".join(problems))
    return files


def keyed_hash(key, mode, value):
    digest = hmac.new(key.encode(), f"{mode}:{value}".encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest).decode().rstrip("=")


def private_write(path, text):
    path.unlink(missing_ok=True)
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as handle:
        handle.write(text)


def package(site, output, name, domain, mode, team="", audience="", rotate=False):
    site, output = Path(site).expanduser().resolve(), Path(output).expanduser().resolve()
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,52}[a-z0-9])?", name):
        fail("--name can use only small letters, numbers and dashes.")
    if not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}", domain):
        fail("--domain must be a full address such as letter.example.com, without https://.")
    if mode not in MODES:
        fail("--access must be one of: " + ", ".join(MODES))
    if mode == "access" and (team or audience):
        if not re.fullmatch(r"[a-z0-9-]+\.cloudflareaccess\.com", team) or not re.fullmatch(r"[0-9a-f]{64}", audience):
            fail("--team looks like example.cloudflareaccess.com and --audience is the 64-character AUD tag. Give both.")
    if output == site or output in site.parents or site in output.parents:
        fail("Choose an output folder outside the site folder.")
    if any((folder / ".git").exists() for folder in (output, *output.parents)):
        fail("The output holds private content and keys, so it can't be inside a Git repository.")
    if output.exists() and any(output.iterdir()) and not (output / MARKER).is_file():
        fail(f"{output} already has other files in it. Choose a new folder.")
    old = {}
    if (output / MARKER).is_file():
        old = json.loads((output / MARKER).read_text())
        if (old["name"], old["domain"]) != (name, domain):
            fail(f"That folder belongs to {old['domain']} ({old['name']}). Choose a new folder.")
    files = site_files(site)

    output.mkdir(parents=True, exist_ok=True)
    output.chmod(0o700)
    # Remove old photos and pages too, or something you took out would stay online.
    shutil.rmtree(output / "public", ignore_errors=True)
    for file in files:
        target = output / "public" / file
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(site / file, target)
    shutil.copyfile(HERE / "cloudflare/worker.mjs", output / "worker.mjs")

    variables = {"MODE": mode}
    if mode == "access":
        variables.update(ACCESS_TEAM=team, ACCESS_AUD=audience)
    config = {
        "name": name, "main": "worker.mjs", "compatibility_date": "2026-12-01",
        "assets": {"directory": "./public", "binding": "ASSETS", "run_worker_first": True,
                   "html_handling": "none", "not_found_handling": "none"},
        "routes": [{"pattern": domain, "custom_domain": True}],
        "workers_dev": False, "preview_urls": False, "send_metrics": False,
        "observability": {"enabled": False}, "vars": variables,
    }
    share, keys = output / "share.txt", output / "secrets.json"
    if mode in ("link", "password"):
        config["secrets"] = {"required": ["GATE_KEY", "GATE_HASH"]}
        config["ratelimits"] = [{"name": "TRIES", "namespace_id": str(int(hashlib.sha256(name.encode()).hexdigest()[:7], 16) + 1),
                                 "simple": {"limit": 10, "period": 60}}]
        if rotate or old.get("mode") != mode or not (keys.is_file() and share.is_file()):
            key = secrets.token_urlsafe(32)
            if mode == "link":
                value = secrets.token_urlsafe(24)
                words = f"https://{domain}/open/{value}\n"
            else:
                value = "".join(secrets.choice(LETTERS) for _ in range(12))
                words = f"https://{domain}/\nPassword: {'-'.join(re.findall('....', value))}\n"
            private_write(keys, json.dumps({"GATE_KEY": key, "GATE_HASH": keyed_hash(key, mode, value)}))
            private_write(share, words)
    else:
        keys.unlink(missing_ok=True)
        private_write(share, f"https://{domain}/\n")
    (output / "wrangler.jsonc").write_text(json.dumps(config, indent=2) + "\n")
    (output / MARKER).write_text(json.dumps({"name": name, "domain": domain, "mode": mode}))
    return len(files)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", help="Folder with the approved site (it must contain index.html)")
    parser.add_argument("--output", required=True, help="Private folder to make, outside any Git repository")
    parser.add_argument("--name", required=True, help="Name for the Cloudflare Worker, such as letter-2026")
    parser.add_argument("--domain", required=True, help="Address, such as letter.example.com")
    parser.add_argument("--access", required=True, choices=MODES)
    parser.add_argument("--team", default="", help="Access only: your-team.cloudflareaccess.com")
    parser.add_argument("--audience", default="", help="Access only: the application's AUD tag")
    parser.add_argument("--rotate", action="store_true", help="Make a new link or password; the old one stops working after you deploy")
    args = parser.parse_args()
    count = package(args.site, args.output, args.name, args.domain, args.access, args.team, args.audience, args.rotate)
    output = Path(args.output).expanduser().resolve()
    print(f"Packaged {count} files in {output}. Nothing is online yet.")
    if args.access in ("link", "password"):
        print(f"The {args.access} is in {output / 'share.txt'}. Keep that file and secrets.json private.")
    elif args.access == "public":
        print("WARNING: no lock. Anyone will be able to read it.")
    elif not args.audience:
        print("The site will stay locked for everyone until you add --team and --audience.")


if __name__ == "__main__":
    sys.exit(main())
