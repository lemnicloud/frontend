# Exports the hero perch girl's three poses from Grok's pictures (dev/hero/grok/, transparent) as they are
# drawn, cropped to her and scaled for the page so her head is the same size in each:
#   peek  7-peek      watching the code, just her head over the edge
#   duck  5-reading   reading along while they type
#   pop   6-wink-v    wink and V sign, over Deploy
# Writes src/assets/hero/{peek,duck,pop}.webp at 1x and @2x, and prints each pose's CSS geometry for
# Landing.tsx (PEEKS): size, how far down the window edge falls, and the left offset that puts her head over
# the middle of her 150px box.
#
#   python3 -m venv /tmp/hero-venv && /tmp/hero-venv/bin/pip install numpy pillow
#   /tmp/hero-venv/bin/python dev/hero/export.py
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "src", "assets", "hero"))
HEAD = 85      # her head's width in CSS pixels
BOX = 150      # her box's width in CSS pixels
# source picture, crop (x0, y0, x1, y1), window-edge row, head centre x and width (source pixels)
POSES = {
    "peek": ("7-peek", (170, 210, 1850, 945), 897, 1076, 490),
    "duck": ("5-reading", (0, 40, 2880, 1340), 1295, 1552, 700),
    "pop": ("6-wink-v", (0, 40, 2880, 1340), 1295, 1552, 700),
}


def main():
    for pose, (src, (x0, y0, x1, y1), edge, cx, head) in POSES.items():
        img = np.array(Image.open(os.path.join(HERE, "grok", f"{src}.webp")).convert("RGBA")).astype(np.float32) / 255
        img = img[y0:y1, x0:x1]
        # Grok cut her out of a green screen and left a green fringe on some edges; none of her colours has
        # more green than both red and blue, so clamp green to the larger of the two
        img[..., 1] = np.minimum(img[..., 1], np.maximum(img[..., 0], img[..., 2]))
        pm = np.dstack([img[..., :3] * img[..., 3:], img[..., 3:]])  # scale premultiplied
        s = HEAD / head  # CSS px per source px
        w1, h1 = round((x1 - x0) * s), round((y1 - y0) * s)
        for k, suffix in ((1, ""), (2, "@2x")):
            chans = [np.array(Image.fromarray(pm[..., c]).resize((w1 * k, h1 * k), Image.LANCZOS)) for c in range(4)]
            a = np.clip(chans[3], 0, 1)
            rgb = np.stack([np.where(a > 1e-4, np.clip(chans[c], 0, 1) / np.maximum(a, 1e-4), 0) for c in range(3)], -1)
            out = (np.dstack([np.clip(rgb, 0, 1), a]) * 255 + 0.5).astype(np.uint8)
            Image.fromarray(out, "RGBA").save(os.path.join(OUT, f"{pose}{suffix}.webp"), quality=90, method=6, alpha_quality=100)
        print(f'{pose}: {{ w: {w1}, h: {h1}, edge: {round((edge - y0) * s, 1)}, left: {round(BOX / 2 - (cx - x0) * s)} }}')


if __name__ == "__main__":
    main()
