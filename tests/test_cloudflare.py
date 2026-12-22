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

    def package(self, mode="link", **more):
        return build_cloudflare.package(self.site, self.out, "letter", "letter.example.com", mode, **more)

    @unittest.skipUnless(shutil.which("node"), "Node.js is not installed")
    def test_worker(self):
        done = subprocess.run(["node", "--test", str(ROOT / "tests/worker_test.mjs")], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)

    def test_locked_package(self):
        self.assertEqual(self.package(), 2)
        config = json.loads((self.out / "wrangler.jsonc").read_text())
        self.assertIs(config["assets"]["run_worker_first"], True)
        self.assertIs(config["workers_dev"], False)
        self.assertIs(config["preview_urls"], False)
        share = (self.out / "share.txt").read_text().strip()
        key = share.rsplit("/", 1)[1]
        self.assertGreaterEqual(len(key), 32)
        keys = json.loads((self.out / "secrets.json").read_text())
        self.assertEqual(keys["GATE_HASH"], build_cloudflare.keyed_hash(keys["GATE_KEY"], "link", key))
        self.assertNotIn(key, json.dumps(keys) + json.dumps(config))
        for name in ("share.txt", "secrets.json"):
            self.assertEqual(stat.S_IMODE((self.out / name).stat().st_mode), 0o600)
        self.assertEqual(sorted(p.name for p in (self.out / "public").iterdir()), ["img", "index.html"])

    def test_update_keeps_link_and_removes_old_files(self):
        self.package()
        before = (self.out / "share.txt").read_text()
        (self.site / "img/a.png").unlink()
        self.package()
        self.assertEqual((self.out / "share.txt").read_text(), before)
        self.assertFalse((self.out / "public/img/a.png").exists())
        self.package(rotate=True)
        self.assertNotEqual((self.out / "share.txt").read_text(), before)
        self.package("password")
        self.assertRegex((self.out / "share.txt").read_text(), r"Password: \w{4}-\w{4}-\w{4}\n")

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
        raw = ("\ufeffName;Email;Phone;Language\nÀlex <b>;alex@example.com;+34 600 000 001;es\n{link};;0034600000002;\n"
               "Bo;bad;600000003;\nÀlex;ALEX@example.com;+34600000001;\n").encode()
        people, problems = share_list.read_people(raw)
        self.assertEqual([p["name"] for p in people], ["Àlex <b>", "{link}"])
        self.assertEqual(len(problems), 4)
        link = "https://letter.example.com/open/k-_1"
        page = share_list.build(people, link, {"": share_list.DEFAULT, "es": "Subject: Hola\n\n{name} & más: {link}"})
        self.assertNotIn("<b>", page)
        links = [x.replace("&amp;", "&") for x in re.findall(r'<a href="([^"]+)"', page)]
        self.assertEqual(len(links), 3)
        mail = parse_qs(urlsplit(links[0]).query)
        self.assertEqual((mail["subject"], mail["body"]), (["Hola"], [f"Àlex <b> & más: {link}"]))
        self.assertTrue(links[1].startswith("https://wa.me/34600000001?text="))
        self.assertIn("Hi {link},", parse_qs(urlsplit(links[2]).query)["text"][0])


if __name__ == "__main__":
    unittest.main()
