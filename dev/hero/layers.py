# Cuts the hero perch girl's layers out of Grok's six pictures (dev/hero/grok/, 2880x1440, transparent):
#   1-master          her, peeking over the window edge, with halo, ahoge and both wings
#   2-no-wings        the same with both wings removed
#   3-no-halo-ahoge   the same with the halo and ahoge removed and the crown redrawn
#   4-blink           eyes closed
#   5-reading         eyes down, mouth "o"
#   6-wink-v          wink, open smile, right hand up in a V sign
# Every edit sits on the master within a fraction of a pixel, so each layer is the master (or an edit) masked
# to what differs. Writes dev/hero/layers/*.webp at OUT_SCALE and dev/hero/layers.json, which gen.ts reads.
#
#   python3 -m venv /tmp/hero-venv && /tmp/hero-venv/bin/pip install numpy opencv-python-headless pillow
#   /tmp/hero-venv/bin/python dev/hero/layers.py && bun dev/hero/gen.ts
import json, os
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "grok")
OUT = os.path.join(HERE, "layers")
OUT_SCALE = 1 / 3          # output px per source px: her head (~700 source px) comes out ~233 px wide
TOP, BOTTOM = 40, 1340     # source rows kept: room above the halo for its float, down past the fists
EDGE = 1295                # source row of the window's top edge (the shirt's cut line)


def load(name):
    img = np.array(Image.open(os.path.join(SRC, f"{name}.webp")).convert("RGBA")).astype(np.float32) / 255
    # Grok cut her out of a green screen and left a green fringe on some edges; none of her colours has more
    # green than both red and blue, so clamp green to the larger of the two
    img[..., 1] = np.minimum(img[..., 1], np.maximum(img[..., 0], img[..., 2]))
    return img[TOP:BOTTOM]  # RGBA, straight alpha


def dil(m, r):
    return cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))) > 0


def changed(a, b, thr=0.12):
    """Where two pictures differ (colour premultiplied by alpha, so background never counts)."""
    pa = a[..., :3] * a[..., 3:]
    pb = b[..., :3] * b[..., 3:]
    return (np.abs(pa - pb).max(-1) > thr) | (np.abs(a[..., 3] - b[..., 3]) > thr)


def components(m, min_area):
    n, lbl, st, cen = cv2.connectedComponentsWithStats(m.astype(np.uint8), 8)
    return [(lbl == i, st[i], cen[i]) for i in range(1, n) if st[i, 4] >= min_area]


def stretch(rgba, region, axis, reverse=False, back=3):
    """Carry a layer on into region (what hides behind another layer) by repeating, along each row (axis 1) or
    column (axis 0), its last solid pixel before the region, taken `back` px inside its edge: the lines that run
    into the region simply continue, nothing smears. reverse runs right-to-left / bottom-to-top."""
    a = rgba if axis == 1 else rgba.transpose(1, 0, 2)
    reg = region if axis == 1 else region.T
    if reverse:
        a, reg = a[:, ::-1], reg[:, ::-1]
    n = a.shape[1]
    idx = np.where(a[..., 3] > 0.97, np.arange(n)[None, :], -1)
    last = np.maximum.accumulate(idx, axis=1)
    src = np.clip(last - back, 0, n - 1)
    rows = np.arange(a.shape[0])[:, None]
    fill = a[rows, src]
    ok = reg & (last >= 0) & (a[..., 3] < 0.99)
    out = a.copy()
    out[ok, :3] = fill[ok, :3]
    out[ok, 3] = 1
    if reverse:
        out = out[:, ::-1]
    return out if axis == 1 else out.transpose(1, 0, 2)


layers = {}


def save(name, rgba, mask=None):
    """Write the layer (cropped to what it covers) scaled down to OUT_SCALE; record where it goes."""
    a = rgba.copy()
    if mask is not None:
        a[..., 3] *= mask.astype(np.float32)
    ys, xs = np.nonzero(a[..., 3] > 0.004)
    x0, x1 = xs.min(), xs.max() + 1
    y0, y1 = ys.min(), ys.max() + 1
    # snap the crop to the output grid, so the layer lands on whole output pixels
    k = round(1 / OUT_SCALE)
    x0, y0 = x0 // k * k, y0 // k * k
    x1, y1 = -(-x1 // k) * k, -(-y1 // k) * k
    c = a[y0:y1, x0:x1]
    pm = c[..., :3] * c[..., 3:]
    size = ((x1 - x0) // k, (y1 - y0) // k)
    pm = cv2.resize(pm, size, interpolation=cv2.INTER_AREA)
    al = cv2.resize(c[..., 3], size, interpolation=cv2.INTER_AREA)
    rgb = np.where(al[..., None] > 1e-4, pm / np.maximum(al[..., None], 1e-4), 0)
    out = np.dstack([np.clip(rgb, 0, 1), np.clip(al, 0, 1)])
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA").save(os.path.join(OUT, f"{name}.webp"), quality=90, method=6, alpha_quality=100)
    layers[name] = {"x": int(x0 // k), "y": int(y0 // k), "w": int(size[0]), "h": int(size[1])}


def main():
    os.makedirs(OUT, exist_ok=True)
    master, nowings, nohalo = load("1-master"), load("2-no-wings"), load("3-no-halo-ahoge")
    blink, reading, wink = load("4-blink"), load("5-reading"), load("6-wink-v")
    H, W = master.shape[:2]
    edge = EDGE - TOP
    ys = np.arange(H)[:, None]
    xs = np.arange(W)[None, :]

    # ---- body: the no-halo picture limited to the no-wings silhouette --------------------------------------
    body = nohalo.copy()
    body[..., 3] = np.minimum(nohalo[..., 3], nowings[..., 3])
    solid = body[..., 3] > 0.5

    # ---- the fists: flood the skin from inside each fist, out to and over its navy outline ------------------
    rgb8 = (body[..., :3] * 255).astype(np.uint8)
    fists = {}
    for name, seed in (("fistL", (1284, 1250 - TOP)), ("fistR", (1780, 1250 - TOP))):
        ff = np.zeros((H + 2, W + 2), np.uint8)
        img = rgb8.copy()
        cv2.floodFill(img, ff, seed, (0, 0, 0), (12, 12, 12), (12, 12, 12), 8 | cv2.FLOODFILL_MASK_ONLY | (255 << 8))
        skin = ff[1:-1, 1:-1] > 0
        fist = dil(skin, 16) & solid & (ys > edge - 150)
        fists[name] = fist
        save(name, body, dil(fist, 4))   # with its soft outer edge
    # the body without the fists: inpaint the shirt behind them, and nothing below the edge
    no_fists = body.copy()
    hole = (fists["fistL"] | fists["fistR"]) & (ys < edge)
    no_fists[..., 3] *= ~dil(fists["fistL"] | fists["fistR"], 4)
    no_fists = stretch(no_fists, hole, axis=0, back=6)
    no_fists[ys[:, 0] >= edge] = 0
    save("body", no_fists)

    # ---- wings: what the master has outside the no-wings silhouette, grown in under the body ---------------
    # (not the outer edge of the body's own outline, which the no-wings picture shows as half transparent)
    wing_px = (master[..., 3] > 0.02) & ~dil(nowings[..., 3] > 0.02, 3) & (ys > 180)
    for name, side in (("wingA", xs < W // 2), ("wingB", xs >= W // 2)):
        m = wing_px & side
        parts = components(m, 150)
        m = np.zeros((H, W), bool)
        for c, _, _ in parts:
            m |= c
        rgba = master.copy()
        rgba[..., 3] = np.where(m, master[..., 3], 0)
        # under the body, out to 60 source px, so nothing opens up when the wing turns about its root
        # Under the body (not under the fists, which stay put while she moves) the wing carries on as a plain
        # fill of its own colour near the root, so whatever peeks out as it turns is wing, not streaks.
        under = dil(m, 45) & dil(nowings[..., 3] > 0.02, 4) & side & (ys < edge)
        near = dil(under, 20) & m & (master[..., 3] > 0.97)
        lum = master[..., :3].mean(-1)
        tone = np.median(master[near & (lum > np.percentile(lum[near], 30))][:, :3], axis=0)
        fill = under & (rgba[..., 3] < 0.99)
        rgba[fill, :3] = tone
        rgba[fill, 3] = 1
        save(name, rgba, m | under)
        # its root: the middle of where the wing meets the body
        meet = dil(m, 12) & solid
        my, mx = np.nonzero(meet)
        layers[name]["pivot"] = [round(float(mx.mean()) * OUT_SCALE, 1), round(float(my.mean()) * OUT_SCALE, 1)]

    # ---- halo and ahoge: what the no-halo picture took away -------------------------------------------------
    gone = changed(master, nohalo) & (master[..., 3] > 0.5) & (ys < 420 - TOP)
    parts = sorted(components(dil(gone, 3), 400), key=lambda c: -c[1][2])   # widest first
    halo = parts[0][0]
    ahoge = np.zeros_like(halo)
    for p in parts[1:]:
        ahoge |= p[0]
    save("halo", master, dil(halo, 2))
    save("ahoge", master, dil(ahoge, 2))
    ay, ax = np.nonzero(ahoge)
    layers["ahoge"]["pivot"] = [round(float(ax[ay == ay.max()].mean()) * OUT_SCALE, 1), round(float(ay.max()) * OUT_SCALE, 1)]
    hy, hx = np.nonzero(halo)
    layers["halo"]["pivot"] = [round(float(hx.mean()) * OUT_SCALE, 1), round(float(hy.mean()) * OUT_SCALE, 1)]

    # ---- face overlays --------------------------------------------------------------------------------------
    # Each edit also redraws every outline a pixel or so off, which shows as hairlines in the difference; drop
    # those (an opening), keep the real changes as blobs.
    def real_change(a, b, min_area=300):
        d = cv2.morphologyEx(changed(a, b).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) > 0
        return components(d, min_area)
    face_zone = (ys > 600 - TOP) & (ys < 1120 - TOP) & (xs > 1250) & (xs < 1850)
    def face_part(a):
        # inside the face the jittered outlines are harmless (the edit's own pixels go on top), and the eyes
        # looking down move only a few px, so keep everything but specks
        d = changed(master, a) & face_zone
        d = cv2.morphologyEx(d.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
        return dil(d, 10) & face_zone
    save("blink", blink, face_part(blink))
    save("reading", reading, face_part(reading))
    # the wink and smile, then the V arm (the blob reaching down to the edge on the right), plus where the
    # right fist was, so the fist can fade out under it
    blobs = real_change(master, wink)
    arm = np.zeros((H, W), bool)
    face6 = np.zeros((H, W), bool)
    for c, st, cen in blobs:
        if st[0] + st[2] > 1700 and st[1] + st[3] > edge - 60:
            arm |= c
        elif face_zone[int(cen[1]), int(cen[0])]:
            face6 |= c
    save("wink", wink, face_part(wink) & ~dil(arm, 12))
    arm = (dil(arm, 10) | (fists["fistR"] & (wink[..., 3] > 0.5))) & (ys < edge) & (wink[..., 3] > 0.004)
    save("varm", wink, arm)

    meta = {"w": round(W * OUT_SCALE), "h": round(H * OUT_SCALE), "edge": round(edge * OUT_SCALE, 2),
            "head": {"cx": round(1552 * OUT_SCALE, 1), "w": round(700 * OUT_SCALE, 1)}, "layers": layers}
    json.dump(meta, open(os.path.join(HERE, "layers.json"), "w"), indent=1)
    for k, v in layers.items():
        print(k, v, os.path.getsize(os.path.join(OUT, f"{k}.webp")))


if __name__ == "__main__":
    main()
