import base64
import io
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_reader  # noqa: E402

try:
    from PIL import Image
except ImportError:
    Image = None


def sample():
    return json.loads((ROOT / "examples/mobile-editor/demo.json").read_text())


class BuildReaderTests(unittest.TestCase):
    def test_no_private_fields_or_network(self):
        story = sample()
        story["modules"][0]["evidenceIds"] = ["secret-evidence"]
        story["modules"][0]["reviewFlags"] = ["secret-flag"]
        page, missing = build_reader.build(story)
        self.assertNotIn("secret-", page)
        self.assertNotIn("Fictional demo", page)
        self.assertNotIn("contenteditable=", page.split("</style>")[1])
        self.assertNotIn("<script", page)
        self.assertEqual(re.findall(r'(?:src|href)="(?!#|data:)[^"]*"', page), [])
        self.assertEqual(re.findall(r"url\((?![\"']?data:|%23)[^)]*\)", page), [])
        self.assertEqual(len(missing), 4)
        self.assertNotIn("<figure", page)

    def test_text_is_escaped(self):
        story = sample()
        story["cover"]["en"]["title"] = '<img src=x onerror="alert(1)">'
        self.assertNotIn("<img src=x", build_reader.build(story)[0])

    def test_language(self):
        page, _ = build_reader.build(sample(), lang="de")
        self.assertIn("Kleine Dinge", page)
        with self.assertRaises(build_reader.BuildError):
            build_reader.build(sample(), lang="fr")

    def test_certainty_wording(self):
        story = sample()
        item = lambda c: {"label": {"en": c + "-label"}, "value": 3, "unit": "km", "method": "m", "certainty": c}
        story["modules"][0]["statItems"] = [item("count"), item("estimated")]
        page = build_reader.build(story)[0]
        self.assertEqual(page.count('class="certainty"'), 1)
        self.assertIn("approx.", page)

    @unittest.skipUnless(Image, "Pillow not installed")
    def test_photo_metadata_and_approval(self):
        story = sample()
        with tempfile.TemporaryDirectory() as tmp:
            for name in ("stock-spring", "stock-summer"):
                exif = Image.Exif()
                exif[0x010F] = "PrivateCamera"
                exif.get_ifd(0x8825)[2] = (41.0, 23.0, 0.0)
                Image.new("RGB", (2400, 1200), "red").save(Path(tmp) / f"{name}.jpg", exif=exif)
            next(m for m in story["media"] if m["id"] == "stock-summer")["approved"] = False
            page, missing = build_reader.build(story, tmp)
        images = re.findall(r'src="data:image/jpeg;base64,([^"]+)"', page)
        self.assertEqual(len(images), 1)
        self.assertIn("stock-summer", missing)
        raw = base64.b64decode(images[0])
        self.assertNotIn(b"PrivateCamera", raw)
        copy = Image.open(io.BytesIO(raw))
        self.assertEqual(dict(copy.getexif()), {})
        self.assertEqual(copy.size, (1800, 900))

    @unittest.skipUnless(Image, "Pillow not installed")
    def test_unreadable_heic_explains_what_to_do(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "stock-spring.heic").write_bytes(b"not a photo")
            story = Path(tmp) / "story.json"
            story.write_text(json.dumps(sample()))
            result = subprocess.run([sys.executable, str(ROOT / "tools/build_reader.py"), str(story), "--photos", tmp, "--output", tmp + "/o.html"], capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn("Photo Kind: JPEG", result.stderr)


if __name__ == "__main__":
    unittest.main()
