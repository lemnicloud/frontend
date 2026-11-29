# Exports the hero perch girl's three poses from Grok's pictures (dev/hero/grok/, 2880x1440, transparent) as
# they are drawn, cropped to her and scaled for the page:
#   peek  1-master    watching the code
#   duck  5-reading   reading along while they type
#   pop   6-wink-v    wink and V sign, over Deploy
# Writes src/assets/hero/{peek,duck,pop}.webp at 1x and @2x. Landing.tsx (PERCH) places them by the window
# edge, which is source row EDGE.
#
#   python3 -m venv /tmp/hero-venv && /tmp/hero-venv/bin/pip install numpy pillow
#   /tmp/hero-venv/bin/python dev/hero/export.py
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "src", "assets", "hero"))
TOP, BOTTOM = 40, 1340     # source rows kept: just above the halo down past the fists
EDGE = 1295                # source row of the window's top edge (the shirt's cut line)
WIDTH = 350                # 1x width in CSS pixels
POSES = {"peek": "1-master", "duck": "5-reading", "pop": "6-wink-v"}


def main():
    for pose, src in POSES.items():
        img = np.array(Image.open(os.path.join(HERE, "grok", f"{src}.webp")).convert("RGBA")).astype(np.float32) / 255
        img = img[TOP:BOTTOM]
        # Grok cut her out of a green screen and left a green fringe on some edges; none of her colours has
        # more green than both red and blue, so clamp green to the larger of the two
        img[..., 1] = np.minimum(img[..., 1], np.maximum(img[..., 0], img[..., 2]))
        # scale premultiplied, so the transparent edge doesn't darken
        pm = np.dstack([img[..., :3] * img[..., 3:], img[..., 3:]])
        for scale, suffix in ((1, ""), (2, "@2x")):
            w = WIDTH * scale
            h = round(pm.shape[0] * w / pm.shape[1])
            chans = [np.array(Image.fromarray(pm[..., c]).resize((w, h), Image.LANCZOS)) for c in range(4)]
            a = np.clip(chans[3], 0, 1)
            rgb = np.stack([np.where(a > 1e-4, np.clip(chans[c], 0, 1) / np.maximum(a, 1e-4), 0) for c in range(3)], -1)
            out = (np.dstack([np.clip(rgb, 0, 1), a]) * 255 + 0.5).astype(np.uint8)
            Image.fromarray(out, "RGBA").save(os.path.join(OUT, f"{pose}{suffix}.webp"), quality=90, method=6, alpha_quality=100)
    w = WIDTH
    print(f"size {w}x{round((BOTTOM - TOP) * w / 2880)}  edge {round((EDGE - TOP) * w / 2880, 2)}  head cx {round(1552 * w / 2880, 1)}")


if __name__ == "__main__":
    main()
