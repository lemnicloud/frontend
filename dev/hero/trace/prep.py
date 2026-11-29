# Stage 1 of tracing the hero perch girl from the closing card's illustration (src/assets/hero/ascend@2x.webp,
# 818x864): keep the part above the window edge, upscale it U times and retouch it:
#   - remove the waving hand, forearm and raised sleeve; rebuild what they covered (the angel wing's top
#     outline, white body, stripes and covert scallops, the teal lock's left outline) and lower the left
#     sleeve to mirror the right one
#   - erase Grok's halo and ahoge (re-drawn as vector shapes) and the loose sparkles, and redraw the
#     crown outline the ahoge stood on
#   - lift the closed eyes and the open mouth out of the face (saved as separate rasters) and fill skin
# Coordinates are the 2x image's pixels. Writes the retouched figure and the lifted features to .work/ for
# trace.py. Needs numpy and opencv-python-headless:
#
#   python3 -m venv /tmp/hero-venv && /tmp/hero-venv/bin/pip install numpy opencv-python-headless
#   /tmp/hero-venv/bin/python dev/hero/trace/prep.py && /tmp/hero-venv/bin/python dev/hero/trace/trace.py
import numpy as np, cv2, os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
WORK = os.path.join(HERE, ".work")
U = 4
H2 = 384
GREEN = (0, 255, 0)


def load(src):
    img = cv2.imread(src, cv2.IMREAD_UNCHANGED).astype(np.float32)[:H2]
    a = img[..., 3:4] / 255.0
    comp = img[..., :3] * a + np.array(GREEN, np.float32) * (1 - a)
    up = cv2.resize(comp, (img.shape[1] * U, H2 * U), interpolation=cv2.INTER_CUBIC)
    return np.clip(up, 0, 255).astype(np.uint8)


def P(pts):
    return (np.array(pts, np.float64) * U * 16).round().astype(np.int32)


def bez(p0, p1, p2, p3, n=80):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2, p3 = map(np.array, (p0, p1, p2, p3))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3


def qbez(p0, c, p2, n=80):
    t = np.linspace(0, 1, n)[:, None]
    p0, c, p2 = map(np.array, (p0, c, p2))
    return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * c + t ** 2 * p2


def poly_mask(shape, pts):
    m = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(m, [P(pts)], 255, cv2.LINE_AA, 4)
    return m > 127


def stroke(img, pts, w, col):
    cv2.polylines(img, [P(pts)], False, col, max(1, int(round(w * U))), cv2.LINE_AA, 4)


def stroke_mask(shape, pts, w):
    m = np.zeros(shape[:2], np.uint8)
    stroke(m, pts, w, 255)
    return m > 40


def fill(img, pts, col):
    cv2.fillPoly(img, [P(pts)], col, cv2.LINE_AA, 4)


def hexbgr(h):
    return (int(h[5:7], 16), int(h[3:5], 16), int(h[1:3], 16))


INK = hexbgr("#1e1d61")
WHITE = hexbgr("#fcfefe")
SKIN = hexbgr("#fbeee7")
LAV = hexbgr("#e6e0f7")
TINT = hexbgr("#c9e7ed")
TEAL = hexbgr("#67c8d9")


def classes(img):
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[..., 0] * 100 / 255
    b, g, r = [img[..., i].astype(np.int16) for i in range(3)]
    bg = (g - np.maximum(r, b)) > 60
    ink = (L < 36) & ~bg
    A, B = lab[..., 1] - 128, lab[..., 2] - 128
    teal = (~ink) & (~bg) & (A < -8) & (B < -4) & (L > 50) & (L < 88)
    purple = (~ink) & (~bg) & (A > 10) & (B < -18) & (L > 48)
    return bg, ink, teal, purple


def dil(m, r):
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    return cv2.dilate(m.astype(np.uint8), k) > 0


def big_components(m, min_area):
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * U + 1, 2 * U + 1)))
    n, lbl, st, _ = cv2.connectedComponentsWithStats(m, 8)
    return np.isin(lbl, [i for i in range(1, n) if st[i, 4] >= min_area])


def smooth_fit(xs, ys, deg):
    c = np.polyfit(xs, ys, deg)
    return np.poly1d(c)


def main():
    os.makedirs(WORK, exist_ok=True)
    img = load(os.path.join(ROOT, "src", "assets", "hero", "ascend@2x.webp"))
    orig = img.copy()
    Hh, Ww = img.shape[:2]
    bg, ink, teal, purple = classes(img)
    hairbig = big_components(teal | purple, 3000)
    halo_zone = poly_mask(img.shape, [(330, 0), (545, 0), (545, 92), (330, 92)])
    hairbig &= ~halo_zone  # the halo ring is teal too

    # ---- E1: the waving arm -------------------------------------------------------------------
    R = poly_mask(img.shape, [(289, 244), (294, 222), (309, 205), (338, 205), (353, 219), (357, 236),
                              (357, 262), (355, 282), (360, 300), (366, 316), (403, 312), (403, 384),
                              (309, 384), (311, 300), (298, 274), (288, 258)])
    R &= ~hairbig
    # Grok's wing outline is ~8px; continue its centreline (measured to x 292) with an S that flattens
    # into the hair under the thumb
    meas = np.array([(268, 167.75), (276, 175.6), (284, 185.4), (292, 196.6)])
    top_edge = np.vstack([meas, bez((292, 196.6), (309.4, 220.9), (338, 248.5), (360, 257.5))[1:]])
    above = poly_mask(img.shape, [(250, 120), (268, 167.75)] + [tuple(p) for p in top_edge] + [(380, 257.5), (380, 120)])
    img[R & above] = GREEN
    img[R & ~above] = WHITE
    # Only the lowest feather stripe runs on under the forearm (the two above it taper out before it). Measured
    # in the original, its centre rises 0.5px per px and it narrows 1px per 3px (12px wide at x 301); carry it
    # on until it tapers to a point, under the covert scallops drawn next.
    sc = np.vstack([qbez((300, 293.5), (306, 312), (327, 313)), qbez((327, 313), (335, 332), (364, 333))])
    xs_ = np.linspace(303, 339.5, 60)
    cy_ = 343.5 - 0.5 * (xs_ - 301)
    hw_ = np.maximum(0.0, 12.6 - (xs_ - 301) / 3) / 2
    stripe = [(x, y - h) for x, y, h in zip(xs_, cy_, hw_)] + [(x, y + h) for x, y, h in zip(xs_[::-1], cy_[::-1], hw_[::-1])]
    below_sc = poly_mask(img.shape, [tuple(p) for p in sc] + [(364, 400), (290, 400)])
    layer = img.copy()
    fill(layer, stripe, TINT)
    m = R & ~above & below_sc
    img[m] = layer[m]
    layer = img.copy()
    stroke(layer, top_edge, 7.9, INK)
    stroke(layer, sc, 4.0, INK)
    m = (R | stroke_mask(img.shape, top_edge, 8.6)) & ~hairbig
    img[m] = layer[m]
    m = R & stroke_mask(img.shape, sc, 5)
    img[m] = layer[m]

    # the teal lock's left outline, redrawn smoothly where the hand and forearm touched it
    ly = np.array([215, 220, 225, 230, 235, 240, 250, 255, 265, 270, 275, 280, 285, 290, 295, 300, 305, 310, 315])
    lx = np.array([354.25, 354.25, 353.25, 353.25, 353.25, 353.25, 354.25, 353.75, 353.25, 353.5, 353.75, 354.0, 354.25, 354.75, 355.25, 356.25, 357.5, 359.0, 360.5])
    fx = smooth_fit(ly, lx, 3)
    yy = np.linspace(228, 318, 60)
    lock = np.stack([fx(yy) + 2.3, yy], 1)
    layer = img.copy()
    stroke(layer, lock, 4.7, INK)
    m = stroke_mask(img.shape, lock, 5.2) & ~hairbig
    img[m] = layer[m]

    # the teal lock's pointed tips hang over the old sleeve: bring them back from the original, together
    # with the white gaps between them and the sleeve-top arc under them
    Q = poly_mask(img.shape, [(355.5, 286), (406, 286), (406, 338), (397.5, 338), (392, 327), (383, 323.5),
                              (371, 325.5), (366, 323.5), (361.5, 321), (360.5, 315), (359, 310), (357.5, 305),
                              (356.3, 300), (355.5, 290)])
    img[Q] = orig[Q]
    # the lowered left sleeve, mirroring the right one: it hangs from that arc, in front of the wing
    edge = [(377, 321.2), (370, 322.8), (362, 327), (357, 331.5), (354.2, 345), (351.8, 360), (349.8, 384)]
    sleeve = [(406, 338), (397.5, 338), (392, 327), (383, 323.5), (371, 325.5), (362, 328), (357.5, 332),
              (354.5, 345), (352, 360), (350, 384), (406, 384)]
    layer = img.copy()
    fill(layer, sleeve, WHITE)
    fill(layer, [(360, 368), (384, 361), (404, 364), (404, 384), (356, 384)], LAV)
    stroke(layer, edge, 4.4, INK)
    m = poly_mask(img.shape, sleeve) | stroke_mask(img.shape, edge, 5.2)
    m &= ~Q | poly_mask(img.shape, sleeve)
    img[m] = layer[m]

    # ---- E2: Grok's halo, ahoge and loose sparkles; redraw the crown under the ahoge -------------
    dx = np.array([384, 390, 396, 402, 408, 414, 420, 426, 432, 438, 441, 459, 462, 468, 477, 483, 489, 495, 501, 507, 513, 519, 525, 531, 537])
    dy = np.array([121, 113, 107, 101, 97, 93.25, 90, 87, 84.25, 82.25, 81.5, 78.25, 78.25, 78, 78.25, 78.5, 79.25, 80.25, 81.25, 83.25, 85.25, 88.25, 92.25, 96.25, 99])
    crown = smooth_fit(dx, dy, 6)
    ys = np.arange(Hh)[:, None] / U
    xs = np.arange(Ww)[None, :] / U
    cx = np.clip(xs, 384, 537)
    above_crown = (ys < crown(cx) - 0.4) & (xs >= 330) & (xs <= 541)
    left_of = (xs >= 330) & (xs < 384) & (ys < 104)
    img[above_crown | left_of] = GREEN
    xx = np.linspace(430, 472, 40)
    crown_line = np.stack([xx, crown(xx) + 2.4], 1)
    band = poly_mask(img.shape, [(436, 80), (468, 76), (468, 98), (436, 98)])
    under = band & (ys >= crown(cx) + 4.6) & (xs < 469.5)
    img[under] = TEAL
    layer = img.copy()
    stroke(layer, crown_line, 4.8, INK)
    m = stroke_mask(img.shape, crown_line, 5.4) & (xs < 469.5)
    img[m] = layer[m]
    for (x0, y0, x1, y1) in [(290, 100, 326, 140), (680, 100, 716, 140)]:
        img[y0 * U:y1 * U, x0 * U:x1 * U] = GREEN

    # ---- E3: features out of the face ----------------------------------------------------------
    # Each closed eye is a ~7px arc; in every column it is the lowest dark run between the bang tips and
    # the cheek. Erase that run (plus its anti-aliasing) to skin, and the outer flick where it pokes into
    # the side hair back to hair colour.
    Lf = cv2.cvtColor(orig, cv2.COLOR_BGR2LAB)[..., 0].astype(np.float32) * 100 / 255
    dark = Lf < 62
    eyeL = np.zeros((Hh, Ww), bool); eyeR = np.zeros((Hh, Ww), bool)
    for (x0, x1, m) in ((403.5, 453.75, eyeL), (481.0, 531.0, eyeR)):
        for X in range(int(x0 * U), int(x1 * U)):
            col = dark[222 * U:248 * U, X]
            ys_ = np.nonzero(col)[0]
            if len(ys_) == 0:
                continue
            # runs, take the lowest
            br = np.nonzero(np.diff(ys_) > 1)[0]
            start = ys_[br[-1] + 1] if len(br) else ys_[0]
            end = ys_[-1]
            if start <= int(0.6 * U):   # a bang tip hanging in from above, not the eye
                continue
            m[max(0, start + 222 * U - int(1.25 * U)): end + 222 * U + int(1.25 * U) + 1, X] = True
    flickL = poly_mask(img.shape, [(394.5, 227), (398.2, 227), (398.2, 242), (394.5, 242)]) & dark
    flickR = poly_mask(img.shape, [(538.6, 227), (542, 227), (542, 246), (538.6, 246)]) & dark
    mouth = poly_mask(img.shape, [(449, 266), (485, 266), (484, 281), (475, 297), (458, 297), (449, 281)])
    wink = eyeL | poly_mask(img.shape, [(394.5, 227), (404, 227), (404, 243), (394.5, 243)]) & dark
    winkR = eyeR | poly_mask(img.shape, [(530, 227), (542, 227), (542, 247), (530, 247)]) & dark
    for k, m in {"eyeClosedL": wink, "eyeClosedR": winkR, "mouthOpen": mouth}.items():
        cut = np.full_like(img, GREEN)
        cut[m] = orig[m]
        cv2.imwrite(os.path.join(WORK, f"feat_{k}.png"), cut)
    img[eyeL | eyeR] = SKIN
    img[dil(flickL, int(0.75 * U)) & ~poly_mask(img.shape, [(398.2, 220), (420, 220), (420, 250), (398.2, 250)])] = TEAL
    img[dil(flickR, int(0.75 * U)) & ~poly_mask(img.shape, [(500, 220), (538.6, 220), (538.6, 250), (500, 250)])] = hexbgr("#9d7bda")
    img[mouth] = SKIN
    # the blush fades the cheek outline where it crosses it; draw that stretch solid again
    cheekL = [(400.5, 252), (402.5, 260), (405, 265), (407.8, 269), (410.3, 272.5), (413, 276)]
    cheekR = [(934 - x, y) for x, y in cheekL]
    for ch in (cheekL, cheekR):
        stroke(img, ch, 5.4, INK)

    cv2.imwrite(os.path.join(WORK, "edited.png"), img)
    cv2.imwrite(os.path.join(WORK, "edited_2x.png"), cv2.resize(img, (Ww // U, Hh // U), interpolation=cv2.INTER_AREA))
    print("ok", img.shape)


if __name__ == "__main__":
    main()
