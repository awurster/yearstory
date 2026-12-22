#!/usr/bin/env python3
"""Adapted from Sandy theme contributors (MIT; see examples/mobile-editor/themes/sandy/LICENSE).

Make the grayscale and newsprint versions of photos.

    python3 tools/sandy_print_photos.py photos/color/*.webp --out photos

writes photos/grayscale/<name>.webp and photos/newsprint/<name>.webp. The colour
originals are never changed. All metadata (EXIF, location, camera, colour
profile) is left out of the new files. Needs Pillow and numpy.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageOps

# One entry per print style.
#   paper, ink   the two ends of the tone scale
#   cell         distance between dots in pixels; larger is coarser
#   mix          share of the dot screen; the rest is the smooth photo
#   contrast, gamma   tone before printing (gamma below 1 lightens the midtones)
#   grain        strength of the paper noise
STYLES = {
    "grayscale": dict(paper=(239, 233, 220), ink=(28, 25, 22), cell=3.2, mix=0.55, contrast=1.10, gamma=0.82, grain=6),
    "newsprint": dict(paper=(214, 211, 203), ink=(52, 51, 49), cell=3.8, mix=0.65, contrast=0.92, gamma=0.85, grain=8),
}
ANGLE = 45      # screen angle; 45 degrees is the least visible for one ink
OVERSAMPLE = 3  # dots are drawn at three times the size, then reduced


def halftone(gray, cell, angle=ANGLE, scale=OVERSAMPLE):
    """Round-dot screen. Returns 0 (ink) to 1 (paper) for each pixel of `gray`."""
    width, height = gray.size
    big = (width * scale, height * scale)
    step = cell * scale
    # Average tone per dot: blur-reduce once, then read it back at each dot centre.
    small = gray.resize((max(1, round(width / cell)), max(1, round(height / cell))), Image.BOX)
    tone = np.asarray(small, dtype=np.float32) / 255
    y, x = np.mgrid[0:big[1], 0:big[0]].astype(np.float32)
    cos, sin = np.cos(np.radians(angle)), np.sin(np.radians(angle))
    u, v = (x * cos + y * sin) / step, (y * cos - x * sin) / step
    cu, cv = np.floor(u) + 0.5, np.floor(v) + 0.5
    cx, cy = (cu * cos - cv * sin) * step, (cu * sin + cv * cos) * step
    row = np.clip(cy / big[1] * tone.shape[0], 0, tone.shape[0] - 1).astype(np.int32)
    col = np.clip(cx / big[0] * tone.shape[1], 0, tone.shape[1] - 1).astype(np.int32)
    radius = 0.72 * np.sqrt(1 - tone[row, col])
    ink = (u - cu) ** 2 + (v - cv) ** 2 < radius ** 2
    dots = Image.fromarray(np.where(ink, 0, 255).astype(np.uint8)).resize((width, height), Image.LANCZOS)
    return np.asarray(dots, dtype=np.float32) / 255


def print_photo(image, style):
    """Returns `image` as if printed in the given STYLES entry."""
    s = STYLES[style]
    gray = ImageOps.autocontrast(ImageOps.grayscale(image), cutoff=1)
    gray = ImageEnhance.Contrast(gray).enhance(s["contrast"])
    gray = gray.point([round(255 * (v / 255) ** s["gamma"]) for v in range(256)])
    smooth = np.asarray(gray, dtype=np.float32) / 255
    level = (smooth * (1 - s["mix"]) + halftone(gray, s["cell"]) * s["mix"])[..., None]
    paper, ink = np.array(s["paper"], np.float32), np.array(s["ink"], np.float32)
    noise = np.random.default_rng(5).normal(0, s["grain"], level.shape).astype(np.float32)
    return Image.fromarray(np.clip(ink + (paper - ink) * level + noise, 0, 255).astype(np.uint8))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("photos", nargs="+", type=Path)
    parser.add_argument("--out", type=Path, required=True, help="folder that receives grayscale/ and newsprint/")
    parser.add_argument("--max", type=int, default=1200, help="longest side in pixels (default 1200)")
    parser.add_argument("--quality", type=int, default=72)
    args = parser.parse_args()
    for path in args.photos:
        with Image.open(path) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
        image.thumbnail((args.max, args.max), Image.LANCZOS)
        for style in STYLES:
            target = args.out / style / (path.stem + ".webp")
            if target.resolve() == path.resolve():
                raise SystemExit(f"Refusing to overwrite the original: {path}")
            target.parent.mkdir(parents=True, exist_ok=True)
            print_photo(image, style).save(target, quality=args.quality, method=6)
            print(target)


if __name__ == "__main__":
    main()
