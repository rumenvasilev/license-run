#!/usr/bin/env python3
# Licence Run — Apache License 2.0
"""Bake the Poly Haven HDR panoramas into 8-bit sRGB PNGs for the Unity sky.

HDR (RGBE) textures come out wrong in some WebGL builds, and a sky brighter than
the bloom threshold smears over the whole frame. A pre-exposed panorama with a
soft shoulder (1 - exp(-k*x)) avoids both: darks stay linear, brights roll off
below 1.0, and the PNG renders the same on every browser.

usage: python3 sky_ldr.py            (reads source-images/hdri/*.hdr, writes Assets/Resources/Sky/*.png)
needs: numpy, pillow
"""
import pathlib
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / "source-images" / "hdri"
DST = HERE.parent.parent / "Assets" / "Resources" / "Sky"
# shoulder strength per sky: higher = brighter
SKIES = {"day": ("potsdamer_platz_1k.hdr", 1.2), "night": ("hansaplatz_1k.hdr", 2.5)}


def read_hdr(path):
    """Minimal Radiance RGBE reader (new-style RLE scanlines)."""
    b = path.read_bytes()
    i = 0
    while True:
        j = b.index(b"\n", i)
        line = b[i:j]
        i = j + 1
        if line.startswith(b"-Y"):
            parts = line.split()
            h, w = int(parts[1]), int(parts[3])
            break
    out = np.zeros((h, w, 4), np.uint8)
    d = memoryview(b)[i:]
    p = 0
    for y in range(h):
        if d[p] != 2 or d[p + 1] != 2:
            raise ValueError("unsupported (non-RLE) HDR scanline")
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = d[p]
                p += 1
                if n > 128:
                    n -= 128
                    out[y, x:x + n, c] = d[p]
                    p += 1
                else:
                    out[y, x:x + n, c] = np.frombuffer(d[p:p + n], np.uint8)
                    p += n
                x += n
    e = out[..., 3].astype(np.int32)
    f = np.where(e > 0, np.ldexp(1.0, e - 136), 0.0)
    return out[..., :3] * f[..., None]


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def main():
    DST.mkdir(parents=True, exist_ok=True)
    for name, (src, k) in SKIES.items():
        lin = read_hdr(SRC / src)
        ldr = 1.0 - np.exp(-k * lin)
        img = (to_srgb(ldr) * 255 + 0.5).astype(np.uint8)
        Image.fromarray(img, "RGB").save(DST / f"{name}.png", optimize=True)
        print(name, img.shape, "->", DST / f"{name}.png")


if __name__ == "__main__":
    main()
