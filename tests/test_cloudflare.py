import hashlib
import json
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_cloudflare  # noqa: E402
import share_list  # noqa: E402


class CloudflareTests(unittest.TestCase):
    def setUp(self):
        holder = tempfile.TemporaryDirectory()
        self.addCleanup(holder.cleanup)
        self.tmp = Path(holder.name).resolve()
        self.site = self.tmp / "site"
        (self.site / "img").mkdir(parents=True)
        (self.site / "index.html").write_text("<h1>Invented</h1>")
        (self.site / "img/a.png").write_bytes(b"x")
        self.out = self.tmp / "out"

    def package(self, letter="family", **more):
        return build_cloudflare.package(self.site, self.out, "example.com", letter, **more)

    def links(self, letter="family"):
        return (self.out / f"link-{letter}.txt").read_text().splitlines()

    @unittest.skipUnless(shutil.which("node"), "Node.js is not installed")
    def test_worker(self):
        done = subprocess.run(["node", "--test", str(ROOT / "tests/worker_test.mjs")], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)

    def test_package(self):
        self.assertEqual(self.package()[0], 2)
        config = json.loads((self.out / "wrangler.jsonc").read_text())
        self.assertIs(config["assets"]["run_worker_first"], True)
        self.assertIs(config["workers_dev"], False)
        self.assertIs(config["preview_urls"], False)
        self.assertEqual(config["routes"], [{"pattern": "example.com/newsletters/*", "zone_name": "example.com"}])
        [link] = self.links()
        self.assertRegex(link, r"^https://example\.com/newsletters/[A-Za-z0-9]{32}/live$")
        key = link.split("/")[4]
        saved = (self.out / "secrets.json").read_text()
        self.assertEqual(json.loads(json.loads(saved)["LETTERS"]), {hashlib.sha256(key.encode()).hexdigest(): "family"})
        self.assertNotIn(key, saved + json.dumps(config))
        for name in ("link-family.txt", "secrets.json", build_cloudflare.MARKER):
            self.assertEqual(stat.S_IMODE((self.out / name).stat().st_mode), 0o600)
        self.assertEqual(sorted(p.name for p in (self.out / "public/family/live").iterdir()), ["img", "index.html"])

    def test_versions_letters_and_new_links(self):
        self.package()
        before = self.links()
        (self.site / "img/a.png").unlink()
        self.package(version="2026-12-24")
        self.assertTrue((self.out / "public/family/live/img/a.png").exists())
        self.assertEqual([x.rsplit("/", 1)[1] for x in self.links()], ["live", "2026-12-24"])
        self.package("draft")
        self.assertEqual(len(json.loads(json.loads((self.out / "secrets.json").read_text())["LETTERS"])), 2)
        self.package()
        self.assertEqual(self.links()[0], before[0])
        self.assertFalse((self.out / "public/family/live/img/a.png").exists())
        other = self.links("draft")
        self.package(rotate=True)
        self.assertNotEqual(self.links()[0], before[0])
        self.assertEqual(self.links("draft"), other)
        for bad in ("../x", "a/b", "", ".."):
            with self.assertRaises(SystemExit):
                self.package(version=bad)

    def test_link_preview(self):
        cover = self.tmp / "cover.jpg"
        cover.write_bytes(b"\xff\xd8\xff" + b"x" * 100)
        (self.site / "index.html").write_text("<head><title>Our &amp; year</title></head>")
        (self.site / "en.html").write_text('<meta property="og:image" content="img/a.png"><meta property="og:image" content="https://cdn.example.com/a.png">')
        build_cloudflare.has_location, real = (lambda path: False), build_cloudflare.has_location
        self.addCleanup(setattr, build_cloudflare, "has_location", real)
        self.package(summary='Stories & "photos"', cover=cover)
        self.package(version="v2", summary="Later", cover=cover)
        pages = self.out / "public/family"
        base = self.links()[0]
        page = (pages / "live/index.html").read_text()
        self.assertIn('og:title" content="Our &amp; year"', page)
        self.assertIn('og:description" content="Stories &amp; &quot;photos&quot;"', page)
        self.assertIn(f'og:image" content="{base}/link-preview.jpg"', page)
        self.assertTrue((pages / "live/link-preview.jpg").is_file())
        other = (pages / "live/en.html").read_text()
        self.assertIn(f'content="{base}/img/a.png"', other)
        self.assertIn('content="https://cdn.example.com/a.png"', other)
        self.package(version="v2", rotate=True, summary="Later", cover=cover)
        self.assertIn(f'content="{self.links()[0]}/link-preview.jpg"', (pages / "live/index.html").read_text())
        self.assertNotIn(base.split("/")[4], "".join(p.read_text() for p in pages.rglob("*.html")))
        for bad in ({"summary": "x"}, {"cover": cover}, {"summary": "x", "cover": self.site / "img/a.png"}):
            with self.assertRaises(SystemExit):
                self.package(**bad)

    def test_refuses_private_or_unsafe_input(self):
        for name, data in (("notes.json", b"{}"), (".env", b"x"), ("clip.mp4", b"..\xa9xyz.."), ("clip.MOV", b"x")):
            path = self.site / name
            path.write_bytes(data)
            with self.assertRaises(SystemExit, msg=name):
                self.package()
            self.assertFalse(self.out.exists())
            path.unlink()
        (self.tmp / ".git").mkdir()
        with self.assertRaises(SystemExit):
            self.package()

    def test_refuses_other_peoples_folders(self):
        self.out.mkdir()
        (self.out / "keep.txt").write_text("mine")
        with self.assertRaises(SystemExit):
            self.package()
        self.assertEqual((self.out / "keep.txt").read_text(), "mine")

    def test_messages(self):
        raw = ("\ufeffName;Email;Phone;Telegram;Language\nÀlex <b>;alex@example.com;+34 600 000 001;yes;es\n{link};;0034600000002;@some_one;\n"
               "Bo;bad;600000003;a b;\nÀlex;ALEX@example.com;+34600000001;YES;\n").encode()
        people, problems = share_list.read_people(raw)
        self.assertEqual([p["name"] for p in people], ["Àlex <b>", "{link}"])
        self.assertEqual(len(problems), 5)
        link = "https://example.com/newsletters/k/live"
        page = share_list.build(people, link, {"": share_list.DEFAULT, "es": "Subject: Hola\n\n{name} & más: {link}"})
        self.assertNotIn("<b>", page)
        links = [x.replace("&amp;", "&") for x in re.findall(r'<a href="([^"]+)"', page)]
        self.assertEqual(len(links), 5)
        mail = parse_qs(urlsplit(links[0]).query)
        self.assertEqual((mail["subject"], mail["body"]), (["Hola"], [f"Àlex <b> & más: {link}"]))
        self.assertTrue(links[1].startswith("https://wa.me/34600000001?text="))
        self.assertTrue(links[2].startswith("https://t.me/+34600000001?text="))
        self.assertTrue(links[4].startswith("https://t.me/some_one?text="))
        self.assertIn("Hi {link},", parse_qs(urlsplit(links[3]).query)["text"][0])


if __name__ == "__main__":
    unittest.main()
