# Stage 2 of tracing the hero perch girl: vectorise the retouched figure (.work/edited.png from prep.py, U x the
# 2x image) into layered paths. Needs potrace on the PATH (brew install potrace).
#   cells   = connected regions between the navy outlines; each gets its own colours by clustering, so
#             flat fills stay flat and real details (strands, highlights, stripes, blush) survive
#   groups  = angel wing, bat wing, figure; ink is split between them, junction ink goes to the figure
#   fills   are extended under their group's ink, so no gaps show; ink is traced on top
# Output: dev/hero/traced.json, path data in the 2x image's pixel space, which dev/hero/gen.ts draws from.
import numpy as np, cv2, subprocess, re, os, json

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, ".work")
U = 4


def hexs(bgr):
    b, g, r = [int(round(v)) for v in bgr]
    return f"#{r:02x}{g:02x}{b:02x}"


def potrace(mask, t=16, a=1.1, O=0.8, smooth=1.8):
    h, w = mask.shape
    pgm = os.path.join(WORK, "_m.pgm")
    m = mask.astype(np.float32)
    if smooth:
        m = cv2.GaussianBlur(m, (0, 0), smooth)
    cv2.imwrite(pgm, np.where(m >= 0.5, 0, 255).astype(np.uint8))
    out = os.path.join(WORK, "_m.svg")
    subprocess.run(["potrace", "-s", "--flat", "-t", str(t), "-a", str(a), "-O", str(O), "-u", "10", "-o", out, pgm], check=True)
    return to_abs(open(out).read(), h)


def to_abs(svg, h):
    d = " ".join(re.findall(r' d="([^"]+)"', svg))
    toks = re.findall(r"[MmCcLlZz]|-?\d+(?:\.\d+)?", d)
    out = []
    i = 0
    cx = cy = sx = sy = 0.0
    cmd = None

    def f(v):
        s = f"{v:.1f}"
        if s.endswith(".0"):
            s = s[:-2]
        if s == "-0":
            s = "0"
        if s.startswith("0."):
            s = s[1:]
        elif s.startswith("-0."):
            s = "-" + s[2:]
        return s

    pen = [0.0, 0.0]   # absolute pen in output units, after rounding

    def emit_abs(x, y):
        X, Y = round(x * 0.1 / U, 1), round((h - y * 0.1) / U, 1)
        return X, Y
    while i < len(toks):
        t = toks[i]
        if t in "MmCcLlZz":
            cmd = t
            i += 1
            if t in "Zz":
                out.append("z")
                cx, cy = sx, sy
                pen = list(spen)
            continue
        if cmd in "Mm":
            x, y = float(toks[i]), float(toks[i + 1])
            i += 2
            if cmd == "m":
                x += cx; y += cy
            cx, cy, sx, sy = x, y, x, y
            X, Y = emit_abs(x, y)
            out.append(f"M{f(X)} {f(Y)}")
            pen = [X, Y]; spen = (X, Y)
            cmd = "l" if cmd == "m" else "L"
        elif cmd in "Ll":
            x, y = float(toks[i]), float(toks[i + 1])
            i += 2
            if cmd == "l":
                x += cx; y += cy
            cx, cy = x, y
            X, Y = emit_abs(x, y)
            out.append(f"l{f(X - pen[0])} {f(Y - pen[1])}")
            pen = [X, Y]
        else:
            v = [float(z) for z in toks[i:i + 6]]
            i += 6
            if cmd == "c":
                v = [v[0] + cx, v[1] + cy, v[2] + cx, v[3] + cy, v[4] + cx, v[5] + cy]
            cx, cy = v[4], v[5]
            a1 = emit_abs(v[0], v[1]); a2 = emit_abs(v[2], v[3]); a3 = emit_abs(v[4], v[5])
            out.append("c" + " ".join(f"{f(q[0] - pen[0])} {f(q[1] - pen[1])}" for q in (a1, a2, a3)))
            pen = [a3[0], a3[1]]
    return "".join(out)


def potrace_rings(svg, h, scale):
    """Absolute polylines (finely sampled curves) from potrace's SVG output; y flipped, coordinates scaled."""
    d = " ".join(re.findall(r' d="([^"]+)"', svg))
    toks = re.findall(r"[MmCcLlZz]|-?\d+(?:\.\d+)?", d)
    rings, cur = [], []
    i = 0
    cx = cy = sx = sy = 0.0
    cmd = None
    P = lambda x, y: (x * 0.1 * scale, (h - y * 0.1) * scale)
    while i < len(toks):
        t = toks[i]
        if t in "MmCcLlZz":
            cmd = t
            i += 1
            if t in "Zz":
                if cur:
                    rings.append(cur)
                cur = []
                cx, cy = sx, sy
            continue
        if cmd in "Mm":
            x, y = float(toks[i]), float(toks[i + 1]); i += 2
            if cmd == "m":
                x += cx; y += cy
            cx, cy, sx, sy = x, y, x, y
            if cur:
                rings.append(cur)
            cur = [P(x, y)]
            cmd = "l" if cmd == "m" else "L"
        elif cmd in "Ll":
            x, y = float(toks[i]), float(toks[i + 1]); i += 2
            if cmd == "l":
                x += cx; y += cy
            cx, cy = x, y
            cur.append(P(x, y))
        else:
            v = [float(z) for z in toks[i:i + 6]]; i += 6
            if cmd == "c":
                v = [v[0] + cx, v[1] + cy, v[2] + cx, v[3] + cy, v[4] + cx, v[5] + cy]
            p0 = np.array([cx, cy]); p1 = np.array(v[0:2]); p2 = np.array(v[2:4]); p3 = np.array(v[4:6])
            for tt in np.linspace(0, 1, 17)[1:]:
                q = (1 - tt) ** 3 * p0 + 3 * (1 - tt) ** 2 * tt * p1 + 3 * (1 - tt) * tt ** 2 * p2 + tt ** 3 * p3
                cur.append(P(q[0], q[1]))
            cx, cy = v[4], v[5]
    if cur:
        rings.append(cur)
    return rings


def smooth_silhouette(fg):
    """Fit the figure's outline at the source's own resolution, where the cut-out's stair-steps are single
    pixels that potrace smooths away, and draw it back at the working resolution."""
    H, W = fg.shape
    m2 = cv2.resize(fg.astype(np.float32), (W // U, H // U), interpolation=cv2.INTER_AREA) >= 0.5
    h2, w2 = m2.shape
    pbm = os.path.join(WORK, "_sil.pbm")
    with open(pbm, "wb") as fh:
        fh.write(f"P4\n{w2} {h2}\n".encode())
        fh.write(np.packbits(m2, axis=1).tobytes())
    svg = subprocess.run(["potrace", "-s", "-a", "1.25", "-t", "30", "-O", "0.3", "-u", "10", "-o", "-", pbm], check=True, capture_output=True).stdout.decode()
    out = np.zeros((H, W), np.uint8)
    for ring in potrace_rings(svg, h2, U):
        tmp = np.zeros_like(out)
        cv2.fillPoly(tmp, [(np.array(ring) * 16).round().astype(np.int32)], 1, cv2.LINE_8, 4)
        out ^= tmp
    return out > 0


def classes(img):
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[..., 0] * 100 / 255
    b, g, r = [img[..., i].astype(np.int16) for i in range(3)]
    bg = (g - np.maximum(r, b)) > 60
    return lab, L, bg


def kmeans_colors(px_lab, kmax=4, tol=7.0):
    """Cluster a cell's interior colours; return centres (Lab) ordered by size, merged below tol."""
    if len(px_lab) > 24000:
        sel = np.random.default_rng(0).choice(len(px_lab), 24000, replace=False)
        px = px_lab[sel]
    else:
        px = px_lab
    px = px.astype(np.float32)
    best = None
    for k in range(1, kmax + 1):
        if len(px) < k * 20:
            break
        crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.3)
        _, lbl, cen = cv2.kmeans(px, k, None, crit, 3, cv2.KMEANS_PP_CENTERS)
        cnt = np.bincount(lbl.ravel(), minlength=k)
        best = (cen, cnt)
        d = np.sqrt(((px - cen[lbl.ravel()]) ** 2).sum(1))
        if np.percentile(d, 99.4) < tol * 2.55 / 2:
            break
    cen, cnt = best
    order = np.argsort(-cnt)
    cen, cnt = cen[order], cnt[order]
    keep = []
    for c, n in zip(cen, cnt):
        if n < max(30, 0.004 * cnt.sum()):
            continue
        if any(np.sqrt(((c - k) ** 2).sum()) < tol * 2.55 for k, _ in keep):
            continue
        keep.append((c, n))
    if not keep:
        keep = [(cen[0], cnt[0])]
    return [c for c, _ in keep]


def lab2bgr(c):
    return cv2.cvtColor(np.array(c, np.float32).reshape(1, 1, 3).clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).reshape(3)


def main():
    img = cv2.imread(os.path.join(WORK, "edited.png"))
    H, W = img.shape[:2]
    lab, L, bg_raw = classes(img)
    # The source's cut-out edge is stair-stepped pixel by pixel, with a pale matte fringe. Count the fringe as
    # background, smooth the silhouette, and fill the notches between it and the outline with ink, so the
    # outer outline runs smooth.
    near_bg = cv2.dilate(bg_raw.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(1.5 * U) + 1,) * 2)) > 0
    bg_raw = bg_raw | ((L > 78) & near_bg)
    sil = smooth_silhouette(~bg_raw)
    raw_ink = cv2.GaussianBlur(L, (0, 0), 1.4) < 36
    notch = sil & bg_raw & (cv2.dilate(raw_ink.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(2 * U) + 1,) * 2)) > 0)
    bg = ~sil
    Ls = cv2.GaussianBlur(L, (0, 0), 1.4)
    ink_draw = ((Ls < 36) | notch) & ~bg  # traced outline layer
    ink_sep = cv2.morphologyEx(((L < 40) & ~bg).astype(np.uint8), cv2.MORPH_CLOSE,
                               cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * U + 1, 2 * U + 1))) > 0  # closed, to keep cells apart
    free = ~ink_sep & ~bg
    n, cells, st, cen = cv2.connectedComponentsWithStats(free.astype(np.uint8), 4)
    # groups by centroid (2x px)
    dist_free = cv2.distanceTransform(free.astype(np.uint8), cv2.DIST_L2, 5)
    thick = np.zeros(n, np.float32)
    np.maximum.at(thick, cells.ravel(), dist_free.ravel())
    touches_bg = np.zeros(n, bool)
    touches_bg[np.unique(cells[cv2.dilate(bg.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0])] = True

    def group_of(i):
        x, y = cen[i] / U
        if st[i, 4] < 6 * U * U:
            return None
        if touches_bg[i] and thick[i] < 1.6 * U:
            return None
        if x < 352 and y > 128:
            return "wingA"
        if x > 590 and 150 < y < 362:
            return "wingB"
        return "figure"
    gid = {"wingA": 1, "wingB": 2, "figure": 3}
    cell_group = np.zeros(n, np.int32)
    for i in range(1, n):
        g = group_of(i)
        cell_group[i] = gid[g] if g else 0
    gmap = cell_group[cells]
    gmap[~free] = 0

    # colours per cell
    dist_ink = cv2.distanceTransform((~(ink_sep | bg)).astype(np.uint8), cv2.DIST_L2, 5)
    color_idx = np.full((H, W), -1, np.int32)
    palette = []  # Lab centres, merged globally

    def pal_index(c):
        for j, p in enumerate(palette):
            if np.sqrt(((p - c) ** 2).sum()) < 3.2 * 2.55 / 2:
                return j
        palette.append(c)
        return len(palette) - 1

    for i in range(1, n):
        if cell_group[i] == 0:
            continue
        x, y, w, h, area = st[i]
        sub = cells[y:y + h, x:x + w] == i
        dsub = dist_ink[y:y + h, x:x + w]
        interior = sub & (dsub > 1.6 * U)
        if interior.sum() < 20:
            interior = sub
        px = lab[y:y + h, x:x + w][interior]
        cents = kmeans_colors(px)
        allpx = lab[y:y + h, x:x + w][sub]
        dd = ((allpx[:, None, :] - np.array(cents)[None]) ** 2).sum(-1)
        li = dd.argmin(1)
        # near the outlines everything is the cell's base colour (anti-aliasing is not a detail)
        near = dsub[sub] <= 1.4 * U
        li[near] = 0
        lbl_sub = np.full(sub.shape, -1, np.int32)
        lbl_sub[sub] = li
        # majority filter inside the cell, to drop speckle
        if len(cents) > 1:
            best = np.zeros(sub.shape, np.float32)
            bestl = np.zeros(sub.shape, np.int32)
            for k in range(len(cents)):
                c = cv2.boxFilter((lbl_sub == k).astype(np.float32), -1, (5, 5), normalize=False)
                upd = c > best
                best[upd] = c[upd]
                bestl[upd] = k
            lbl_sub = np.where(sub, bestl, -1)
        gl = [pal_index(c) for c in cents]
        tgt = color_idx[y:y + h, x:x + w]
        for k, j in enumerate(gl):
            tgt[lbl_sub == k] = j

    # extend fills under their group's ink: nearest cell pixel of the same group
    hexes = [hexs(lab2bgr(c)) for c in palette]
    out = {"groups": {}}
    face_cell = cells[int(262 * U), int(467 * U)]
    fig_cells = gmap == gid["figure"]
    d_fig = cv2.distanceTransform((~fig_cells).astype(np.uint8), cv2.DIST_L2, 5)
    fig_ink = ink_sep & (d_fig < 7 * U)     # every outline the figure touches is the figure's, whole
    for gname, g in gid.items():
        gcells = (gmap == g)
        d_this = cv2.distanceTransform((~gcells).astype(np.uint8), cv2.DIST_L2, 5)
        if gname == "figure":
            gink = fig_ink
        else:
            gink = ink_sep & (d_this < 14 * U) & ~fig_ink
        gink_draw = ink_draw & gink
        # nearest-colour fill under the ink (and, for wings, under the hair near the root)
        reach = gcells | gink
        if gname != "figure":
            reach |= (gmap == gid["figure"]) & (d_this < 10 * U)
        src = np.where(gcells, 0, 1).astype(np.uint8)
        _, lab_near = cv2.distanceTransformWithLabels(src, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        ys, xs = np.nonzero(gcells)
        # map label id -> colour of that seed pixel
        seed_col = np.zeros(lab_near.max() + 1, np.int32)
        seed_col[lab_near[ys, xs]] = color_idx[ys, xs]
        filled = np.where(reach, seed_col[lab_near], -1)
        layers = []
        counts = [(int((filled == j).sum()), j) for j in range(len(palette))]
        for cnt, j in sorted(counts, reverse=True):
            if cnt < 10 * U * U:
                continue
            m = filled == j
            m = cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
            m &= reach & ~bg
            layers.append({"c": hexes[j], "d": potrace(m)})
        layers.append({"c": "ink", "d": potrace(gink_draw, t=10, smooth=3.0)})
        out["groups"][gname] = layers
        print(gname, len(layers), sum(len(l["d"]) for l in layers))
    # the face's skin cell, for clipping the drawn-on features; it reaches 1.5px under the surrounding outline
    # (5px wide), so the features tuck under the hair without a seam
    face = cv2.dilate((cells == face_cell).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(1.5 * U) + 1,) * 2)) > 0
    out["faceClip"] = potrace(face)

    # lifted features
    feats = {}
    for k in ("eyeClosedL", "eyeClosedR", "mouthOpen"):
        f = cv2.imread(os.path.join(WORK, f"feat_{k}.png"))
        flab, fL, fbg = classes(f)
        layers = []
        if k == "mouthOpen":
            fink = (fL < 36) & ~fbg
            # only what the mouth's outline encloses (not the skin around it)
            ff = (~fink).astype(np.uint8)
            h_, w_ = ff.shape
            msk = np.zeros((h_ + 2, w_ + 2), np.uint8)
            cv2.floodFill(ff, msk, (0, 0), 2)
            nonbg = (ff == 1)
            px = flab[nonbg & ~fink]
            cents = kmeans_colors(px, kmax=4, tol=9)
            dd = ((flab[..., None, :] - np.array(cents)[None, None]) ** 2).sum(-1)
            li = dd.argmin(-1)
            for kk, c in enumerate(cents):
                m = nonbg & (li == kk)
                if m.sum() < 8 * U * U:
                    continue
                m = cv2.dilate(m.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
                layers.append({"c": hexs(lab2bgr(c)), "d": potrace(m)})
            layers.append({"c": "ink", "d": potrace(fink, t=10)})
        else:
            layers.append({"c": "ink", "d": potrace((fL < 40) & ~fbg, t=10)})
        feats[k] = layers
    out["features"] = feats
    json.dump(out, open(os.path.join(HERE, "..", "traced.json"), "w"), separators=(",", ":"))


if __name__ == "__main__":
    main()
