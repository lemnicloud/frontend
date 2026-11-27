// Draws the landing's mascot (docs/mascot.md) as pixel art and writes src/components/mascot-art.ts.
//
//   bun dev/mascot/draw.ts                 writes the sprites
//   bun dev/mascot/draw.ts --preview DIR   also writes a PPM of every pose and frame into DIR
//
// She's built from shapes (ellipses, polygons, curves), part by part, back to front. Each part is
// painted with a one-pixel dark outline around it, over anything of another part, then filled;
// hand-placed details (eyes, mouth, bow) go on top. A pose is a set of options: eyes, mouth, where
// her arms are, and props. Animations are channels of two frames (a blink, a wave, a flap): the
// output keeps the pixels every frame shares once, and only the pixels a channel changes per frame.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

type P = [number, number];
type Mask = (x: number, y: number) => boolean;
type Color = (x: number, y: number) => string;

// --- Palette ------------------------------------------------------------------------------------

const PAL: Record<string, string> = {
  K: "#2e1f57", // outline
  k: "#5b3f99", // soft line
  // turquoise hair
  C: "#7ee8e4", c: "#3fc4cf", d: "#258fa8", "1": "#d9fffb",
  // purple hair
  V: "#c09af2", v: "#9a6fe0", x: "#7348c4", "2": "#efe2ff",
  // skin
  S: "#fff1e8", s: "#f5cbbb", B: "#f7a3bd",
  // eyes and mouth
  A: "#2cc8d2", a: "#0f6f86", Z: "#a6f7f3", M: "#a368ec", q: "#4f2aa0", "4": "#cba8ff", Y: "#ffffff", m: "#e0607a",
  // seifuku
  W: "#ffffff", w: "#e4def6", U: "#9b6cf0", u: "#7647d1", R: "#5fe6e0", r: "#2aa9bd", "3": "#d0fffb",
  O: "#ffffff", Q: "#dcd5f0", N: "#8a5636", n: "#5c351f", o: "#b07a52",
  // wings
  F: "#ffffff", f: "#e1d9f7", e: "#c3b7e8", X: "#8a5ad6", J: "#a984ec",
  // halo, horn
  T: "#2cc8d2", E: "#e6fffc", "5": "#1d8c9c", H: "#8f5fe0", h: "#b896f5", i: "#5f36b0",
  // cloud
  L: "#f6f2ff", P: "#ddd2fb", p: "#bfb0ef",
  // props: hard hat, metal, sweat
  y: "#f5c542", D: "#b8860b", "6": "#ffe58a", g: "#c9c2d9", G: "#8a829a", b: "#9fe8ff", z: "#e07ba0",
};

// --- Canvas -------------------------------------------------------------------------------------

// Wide enough for every pose's props; each sprite is cropped to what it draws.
const X0 = -12, X1 = 82, Y0 = -12, Y1 = 76;

class Canvas {
  col = new Map<string, string>();
  grp = new Map<string, string>();
  key = (x: number, y: number) => `${x},${y}`;
  get = (x: number, y: number) => this.col.get(this.key(x, y));
  put(x: number, y: number, c: string, g?: string) {
    this.col.set(this.key(x, y), c);
    if (g) this.grp.set(this.key(x, y), g);
  }
  /** A part: a one-pixel outline around it (over anything of another part), then its fill. */
  layer(group: string, mask: Mask, color: Color, edge = "K") {
    const pts: P[] = [];
    const inside = new Set<string>();
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (mask(x, y)) (pts.push([x, y]), inside.add(this.key(x, y)));
    if (edge)
      for (const [x, y] of pts)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = this.key(x + dx, y + dy);
          if (!inside.has(k) && this.grp.get(k) !== group) {
            this.col.set(k, edge);
            this.grp.set(k, group + ":edge");
          }
        }
    for (const [x, y] of pts) this.put(x, y, color(x, y), group);
  }
  stamp(x0: number, y0: number, rows: string[], g?: string, map?: Record<string, string>) {
    rows.forEach((row, dy) => [...row].forEach((c, dx) => c !== "." && this.put(x0 + dx, y0 + dy, map?.[c] ?? c, g)));
  }
}

// --- Shapes -------------------------------------------------------------------------------------

const rad = (d: number) => (d * Math.PI) / 180;
function ell(cx: number, cy: number, rx: number, ry: number, ang = 0): Mask {
  const ca = Math.cos(rad(ang)), sa = Math.sin(rad(ang));
  return (x, y) => {
    const px = x + 0.5 - cx, py = y + 0.5 - cy;
    const u = px * ca + py * sa, v = -px * sa + py * ca;
    return (u / rx) ** 2 + (v / ry) ** 2 <= 1;
  };
}
function poly(pts: P[]): Mask {
  return (x, y) => {
    const px = x + 0.5, py = y + 0.5;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}
const anyof = (...fs: Mask[]): Mask => (x, y) => fs.some((f) => f(x, y));
const circ = (cx: number, cy: number, r: number): Mask => (x, y) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r;
function segDist(px: number, py: number, [ax, ay]: P, [bx, by]: P) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
/** A thick line through points, with round ends. */
const capsule = (pts: P[], r: number): Mask => (x, y) => pts.slice(1).some((b, i) => segDist(x + 0.5, y + 0.5, pts[i], b) <= r);
function line(x0: number, y0: number, x1: number, y1: number) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  const out = new Set<string>();
  for (let t = 0; t <= n; t++) out.add(`${Math.round(x0 + ((x1 - x0) * t) / n)},${Math.round(y0 + ((y1 - y0) * t) / n)}`);
  return out;
}
const bez = (p0: P, p1: P, p2: P, t: number): P => [0, 1].map((i) => (1 - t) ** 2 * p0[i] + 2 * (1 - t) * t * p1[i] + t * t * p2[i]) as P;

// --- Her parts ----------------------------------------------------------------------------------

/** Feathered wing on the angel side: a curved leading edge from her back up to the wingtip, long
    rounded feathers hanging from it (longest at the tip), and small coverts along the edge. Lines
    between feathers are soft lavender; only the silhouette gets the dark outline. up raises it. */
function angelWing(cv: Canvas, up: boolean) {
  const lift = (p: P): P => (up ? [p[0] - (24 - p[0]) * 0.12, p[1] - (24 - p[0]) * 0.32] : p);
  const EDGE: P[] = ([[4, 25], [7, 22.5], [11, 23], [15, 26.5], [19.5, 31], [23.5, 36.5]] as P[]).map(lift);
  const segs = EDGE.slice(1).map((b, i) => Math.hypot(b[0] - EDGE[i][0], b[1] - EDGE[i][1]));
  const along = (u: number): P => {
    let d = u * segs.reduce((a, b) => a + b, 0);
    for (let i = 0; i < segs.length; i++) {
      if (d <= segs[i] || i === segs.length - 1) {
        const t = d / segs[i];
        return [EDGE[i][0] + (EDGE[i + 1][0] - EDGE[i][0]) * t, EDGE[i][1] + (EDGE[i + 1][1] - EDGE[i][1]) * t];
      }
      d -= segs[i];
    }
    return EDGE[EDGE.length - 1];
  };
  const FEATHERS: [number, number, number][] = [[0.02, 13, 117], [0.16, 15, 111], [0.3, 15.5, 105], [0.45, 14.5, 99], [0.6, 12.5, 94], [0.75, 10, 90], [0.9, 7, 88]];
  const parts: Mask[] = [];
  FEATHERS.map((f, i) => [f, i] as const).reverse().forEach(([[u, ln, a], i]) => {
    const [bx, by] = along(u);
    const ang = a + (up ? 14 * (1 - u) : 0);
    const f = ell(bx + (Math.cos(rad(ang)) * ln) / 2, by + (Math.sin(rad(ang)) * ln) / 2, ln / 2, 2.4, ang);
    parts.push(f);
    cv.layer(`feather${i}`, f, () => (i >= 5 ? "f" : "F"));
  });
  const coverts = anyof(poly([...EDGE, ...([[21, 39], [16, 32], [10, 28.5], [5, 29]] as P[]).map(lift)]), ...[0.08, 0.26, 0.44, 0.62, 0.8].map((u) => circ(along(u)[0], along(u)[1] + 4.2, 2.3)));
  parts.push(coverts);
  cv.layer("covert", coverts, (x) => (x >= 19 ? "f" : "F"));
  const all = anyof(...parts);
  for (const [k, c] of cv.col) {
    const [x, y] = k.split(",").map(Number);
    if (c === "K" && all(x, y)) cv.col.set(k, "e");
  }
}

/** Bat wing on the daemon side: an arm bone up to the wrist (with a little claw), three finger
    bones fanning out to the tips, the membrane scalloped in between. up raises it. */
function batWing(cv: Canvas, up: boolean) {
  const lift = ([x, y]: P): P => (up ? [x + (x - 40) * 0.05, y - (x - 40) * 0.35] : [x, y]);
  const WRIST = lift([53, 30]);
  const TIPS = ([[63, 31], [61, 42], [54, 48]] as P[]).map(lift);
  const outline = ([[40, 39], [46, 34], [53, 29.5], [57, 29.5], [63, 30], [63, 31], [58, 33.5], [57, 37], [61, 42], [56.5, 40], [54, 41], [53, 43], [54, 48], [51, 43.5], [47.5, 43], [42, 46]] as P[]).map(lift);
  const bones = new Set<string>();
  const r = (p: P): P => [Math.round(p[0]), Math.round(p[1])];
  const [wx, wy] = r(WRIST);
  for (const t of TIPS) for (const k of line(wx, wy, ...r(t))) bones.add(k);
  for (const k of line(41, 38, wx, wy)) bones.add(k);
  for (const k of line(42, 39, wx, wy + 1)) bones.add(k);
  cv.layer("wingR", poly(outline), (x, y) => (bones.has(`${x},${y}`) ? "J" : "X"));
  cv.put(wx - 1, wy - 2, "K");
  cv.put(wx, wy - 1, "K");
}

function cloud(cv: Canvas) {
  const m = anyof(ell(14, 56, 7, 6), ell(23, 52, 8, 7), ell(32, 51, 8, 7), ell(41, 52, 8, 7), ell(50, 56, 7, 6), ell(32, 58, 19, 5));
  cv.layer("cloud", m, (x, y) => (y >= 61 ? "p" : y >= 58 ? "P" : "L"));
}

function armDown(cv: Canvas, side: "L" | "R") {
  const [sx, hx] = side === "L" ? [22, 20] : [42, 44];
  const d = side === "L" ? 3 : -3;
  cv.layer(`arm${side}`, poly([[sx, 37], [sx + d, 37], [hx + d + Math.sign(d), 48], [hx, 48]]), (x, y) => (y === 46 || y === 47 ? "U" : (side === "L" && x <= 21) || (side === "R" && x >= 44) ? "w" : "W"));
  cv.layer(`hand${side}`, ell(hx + (side === "L" ? 1.5 : -1.5) + 0.5, 50, 2.2, 1.7), () => "S");
}

/** An arm raised or bent: a white sleeve through shoulder, elbow and hand, a purple cuff, and the
    hand. finger points one finger from the hand to a spot. */
function armBent(cv: Canvas, side: string, pts: P[], finger?: P) {
  const hand = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const len = Math.hypot(hand[0] - prev[0], hand[1] - prev[1]);
  const cuffAt: P = [hand[0] - ((hand[0] - prev[0]) / len) * 2.2, hand[1] - ((hand[1] - prev[1]) / len) * 2.2];
  const sleeve = capsule([...pts.slice(0, -1), cuffAt], 1.7);
  const cuff = capsule([cuffAt, [hand[0] - ((hand[0] - prev[0]) / len) * 1.2, hand[1] - ((hand[1] - prev[1]) / len) * 1.2]], 1.75);
  const palm = circ(hand[0], hand[1], 1.75);
  const fing = finger ? capsule([hand, finger], 0.6) : () => false;
  const all = anyof(sleeve, cuff, palm, fing);
  cv.layer(`arm${side}`, all, (x, y) => (palm(x, y) || fing(x, y) ? "S" : cuff(x, y) ? "U" : "W"));
}

function body(cv: Canvas) {
  cv.layer("skirt", poly([[25, 44], [39, 44], [43, 51], [21, 51]]), (x, y) => ((x % 3 === 0 && y > 45) || y === 50 ? "u" : "U"));
  for (const lx of [26, 34]) {
    cv.layer(`leg${lx}`, poly([[lx, 50], [lx + 4, 50], [lx + 4, 58], [lx, 58]]), (x, y) => (y < 53 ? (x < lx + 3 ? "S" : "s") : x < lx + 3 ? "O" : "Q"));
    cv.layer(`shoe${lx}`, poly([[lx - 1, 58], [lx + 5, 58], [lx + 5, 62], [lx - 1, 62]]), (x, y) => (y === 61 ? "n" : y === 58 && (x === lx || x === lx + 1) ? "o" : "N"));
  }
  cv.layer("shirt", poly([[26, 36], [38, 36], [40, 45], [24, 45]]), (x, y) => ([24, 25, 39].includes(x) || y === 44 ? "w" : "W"));
  cv.stamp(30, 35, ["sssss"], "shirt");
  cv.layer("collar", poly([[25, 36], [39, 36], [40, 39], [35, 39], [32, 43], [29, 39], [24, 39]]), (x, y) => (y === 38 && (x <= 28 || x >= 36) ? "W" : "U"));
  cv.stamp(30, 36, ["SSSSS", ".SSS.", "..S.."], "collar");
  cv.stamp(28, 39, ["KKK...KKK", "KR3K.K3RK", "KRRRKRRRK", "KrRKRKRrK", ".KKKRKKK.", "..KrKrK..", "..KK.KK.."], "bow");
}

const HEAD_X = 32;
const FRINGE = new Map<number, number>([24, 22, 20, 21, 19, 20, 21, 18, 19, 20, 21, 18, 17, 18, 20, 21, 19, 18, 20, 21, 19, 21, 24].map((b, i) => [21 + i, b]));

function horn(cv: Canvas) {
  const HB: P = [41.5, 12], HC: P = [49.5, 6], HT: P = [44, 0];
  const left: P[] = [], right: P[] = [], mid: P[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const [x, y] = bez(HB, HC, HT, t), [x2, y2] = bez(HB, HC, HT, Math.min(t + 0.01, 1));
    const n = Math.hypot(x2 - x, y2 - y) || 1;
    const nx = -(y2 - y) / n, ny = (x2 - x) / n;
    const hw = 2.6 * (1 - t) ** 1.5;
    left.push([x - nx * hw, y - ny * hw]);
    right.push([x + nx * hw, y + ny * hw]);
    mid.push([x, y]);
  }
  const back = [...right].reverse();
  const inner = poly([...mid, ...back]);
  cv.layer("horn", poly([...left, ...back]), (x, y) => (y >= 11 ? "i" : inner(x, y) ? "H" : "h"));
}

function head(cv: Canvas, hat: boolean) {
  const hairBack = anyof(ell(32, 21, 14, 14), poly([[18.5, 21], [45.5, 21], [46, 31], [48, 35], [44, 35.5], [42, 36], [22, 36], [20, 35.5], [16, 35], [18, 31]]));
  cv.layer("hair", hairBack, (x, y) => {
    const l = x < HEAD_X;
    if (y >= 32) return l ? "d" : "x";
    if (y >= 27 || (l && x <= 20) || (!l && x >= 44)) return l ? "c" : "v";
    return l ? "C" : "V";
  });
  cv.layer("face", ell(32, 25, 10, 10.5), () => "S");
  if (!hat) horn(cv);
  const crown = ell(32, 21, 14, 14);
  const bangs: Mask = (x, y) => crown(x, y) && FRINGE.has(x) && y < FRINGE.get(x)!;
  const locks = anyof(poly([[18.5, 22], [22.5, 22], [22.5, 32], [20.5, 36], [18.5, 32]]), poly([[42.5, 22], [46.5, 22], [46.5, 32], [44.5, 36], [42.5, 32]]));
  cv.layer("hair", anyof(bangs, locks), (x, y) => {
    const l = x < HEAD_X;
    if ((y === 11 || y === 12) && (x + (y % 2)) % 4 !== 0 && x >= 22 && x <= 42) return l ? "1" : "2";
    if (y >= 30) return l ? "d" : "x";
    if ((FRINGE.has(x) && y === FRINGE.get(x)! - 1 && y > 18) || y >= 26) return l ? "c" : "v";
    return l ? "C" : "V";
  });
  for (const [x, y0, y1] of [[26, 14, 18], [30, 13, 17], [35, 13, 17], [39, 14, 18]]) for (let y = y0; y < y1; y++) cv.put(x, y, x < HEAD_X ? "d" : "x");
  for (const [x, b] of FRINGE) if (cv.get(x, b) === "S") cv.put(x, b, "s");
}

export type Eyes = "open" | "shut" | "happy" | "wink" | "sleep";
const EYE = ["......K", ".KKKKKK", "KDDDDDK", ".DYYDD.", ".DYIDD.", ".IIIII.", ".ILLLI.", ".ILLYI.", "..KKK.."];
const HAPPY = ["..KKK..", ".K...K.", "K.....K"];
const SHUT = ["K.....K", ".KKKKK.", "......."];
const SLEEP = ["K.....K", ".K...K.", "..KKK.."];

/** Paints skin over an eye's box, so a closed eye shows no open one under it. */
function clearEye(cv: Canvas, x0: number) {
  for (let y = 21; y <= 29; y++) for (let x = x0; x < x0 + 7; x++) if (cv.grp.get(`${x},${y}`) === "face" || cv.grp.get(`${x},${y}`) === undefined) cv.put(x, y, "S");
}
function eye(cv: Canvas, side: "L" | "R", kind: "open" | "happy" | "shut" | "sleep") {
  const x0 = side === "L" ? 23 : 34;
  const flip = side === "L";
  const rows = (r: string[]) => (flip ? r.map((s) => [...s].reverse().join("")) : r);
  if (kind === "open") {
    const [D, I, L] = side === "L" ? ["a", "A", "Z"] : ["q", "M", "4"];
    cv.stamp(x0, 21, rows(EYE), undefined, { D, I, L });
    return;
  }
  clearEye(cv, x0);
  if (kind === "happy") cv.stamp(x0, 24, rows(HAPPY));
  if (kind === "shut") cv.stamp(x0, 26, rows(SHUT));
  if (kind === "sleep") cv.stamp(x0, 25, rows(SLEEP));
}
function eyes(cv: Canvas, kind: Eyes) {
  const [l, r] = kind === "wink" ? (["open", "happy"] as const) : kind === "open" ? (["open", "open"] as const) : ([kind, kind] as const);
  eye(cv, "L", l);
  eye(cv, "R", r);
  for (const x of [23, 24, 25, 38, 39, 40]) cv.put(x, 30, "B");
}

export type Mouth = "open" | "smile" | "o" | "cat" | "grin";
function mouth(cv: Canvas, kind: Mouth) {
  if (kind === "open") cv.stamp(30, 31, ["KKKK", "KmmK", ".KK."]);
  if (kind === "smile") cv.stamp(30, 31, ["K..K", ".KK."]);
  if (kind === "o") cv.stamp(31, 31, ["KK", "KK"]);
  if (kind === "cat") cv.stamp(29, 31, ["K.K.K", ".K.K."]);
  if (kind === "grin") cv.stamp(29, 31, ["KKKKKK", "KmmmmK", ".KKKK."]);
}

function halo(cv: Canvas, lift: number) {
  const HCX = 20, HCY = 6 - lift, HRX = 9.5, HRY = 3.2, ang = rad(-16);
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const ring = new Map<string, boolean>();
  for (let k = 0; k < 720; k++) {
    const t = rad(k / 2);
    const u = HRX * Math.cos(t), v = HRY * Math.sin(t);
    ring.set(`${Math.floor(HCX + u * ca - v * sa)},${Math.floor(HCY + u * sa + v * ca)}`, Math.sin(t) > 0);
  }
  const band = new Set(ring.keys());
  for (const [k, front] of ring) if (front) band.add(k.replace(/,(-?\d+)$/, (_, y) => `,${+y + 1}`));
  cv.layer("halo", (x, y) => band.has(`${x},${y}`), (x, y) => {
    const k = `${x},${y}`;
    if (!ring.has(k)) return "5";
    return ring.get(k) && x >= HCX - 7 && x <= HCX - 3 ? "E" : "T";
  });
}

// --- Props --------------------------------------------------------------------------------------

/** A hard hat over her hair, her horn poking up through it. */
function hardHat(cv: Canvas) {
  const dome = (x: number, y: number) => ell(32, 15, 14.5, 9)(x, y) && y <= 14;
  const brim = poly([[15.5, 13], [48.5, 13], [48.5, 16], [15.5, 16]]);
  cv.layer("hat", anyof(dome, brim), (x, y) => (y >= 15 ? "D" : y === 14 || y === 13 ? (y === 13 && brim(x, y) && !dome(x, y) ? "y" : "y") : x >= 23 && x <= 26 && y <= 10 ? "6" : x === 32 ? "D" : "y"));
  horn(cv);
}

/** A git branch, held up: a trunk with a node at each end, and a branch curving off to a node. */
function gitBranch(cv: Canvas, x: number, y: number) {
  const trunk = capsule([[x, y], [x, y + 13]], 0.9);
  const twig = capsule([[x + 0.3, y + 9], [x + 3.5, y + 7], [x + 6, y + 3.5]], 0.9);
  const nodes = anyof(circ(x, y, 2.4), circ(x + 6.5, y + 2.5, 2.4), circ(x, y + 14, 2.4));
  const shine = anyof(circ(x - 0.8, y - 0.8, 0.9), circ(x + 5.7, y + 1.7, 0.9), circ(x - 0.8, y + 13.2, 0.9));
  cv.layer("branch", anyof(trunk, twig, nodes), (px, py) => (shine(px, py) ? "E" : nodes(px, py) ? "T" : "r"));
}

/** A hammer: a handle from the hand to the head. */
function hammer(cv: Canvas, hand: P, head: P, dir: P) {
  cv.layer("handle", capsule([hand, head], 0.7), () => "o");
  const [hx, hy] = head, [dx, dy] = dir;
  const block = poly([[hx - dx * 3 - dy * 1.6, hy - dy * 3 + dx * 1.6], [hx + dx * 3 - dy * 1.6, hy + dy * 3 + dx * 1.6], [hx + dx * 3 + dy * 1.6, hy + dy * 3 - dx * 1.6], [hx - dx * 3 + dy * 1.6, hy - dy * 3 - dx * 1.6]]);
  cv.layer("hammer", block, (x, y) => ((x - hx) * -dy + (y - hy) * dx > 0.6 ? "g" : "G"));
}

/** A padlock, with its shackle, and a sparkle. */
function padlock(cv: Canvas, x: number, y: number) {
  cv.layer("shackle", (px, py) => ell(x + 3.5, y + 3, 2.6, 3.2)(px, py) && !ell(x + 3.5, y + 3, 1.2, 1.9)(px, py) && py <= y + 3, () => "g");
  cv.layer("lock", poly([[x, y + 3.5], [x + 7, y + 3.5], [x + 7, y + 9], [x, y + 9]]), (px, py) => (px === x + 3 && py >= y + 5 && py <= y + 6 ? "D" : py === y + 3 || px === x ? "6" : "y"));
  cv.stamp(x + 8, y - 3, [".E.", "ETE", ".E."]);
}

/** A drive, hugged in her lap: wider than she is, a silver case with a lighter lid, two bays and
    a turquoise light. */
function drive(cv: Canvas) {
  cv.layer("drive", poly([[20.5, 40], [43.5, 40], [43.5, 51], [20.5, 51]]), (x, y) => {
    if (y <= 41) return "L";
    if (y === 50 || x === 43) return "G";
    if ((y === 44 || y === 47) && x >= 22 && x <= 34) return "G";
    if ((y === 43 || y === 46) && x >= 38 && x <= 39) return y === 43 ? "A" : "Z";
    return "g";
  });
}

/** A present in her lap: a pink box, a turquoise ribbon and bow, a database on its front.
    open lifts the lid, with a sparkle. */
function present(cv: Canvas, open: boolean) {
  const lid = open ? -3 : 0;
  const db = (x: number, y: number) => x >= 24 && x <= 29 && y >= 45 && y <= 50;
  cv.layer("box", poly([[20.5, 42], [43.5, 42], [43.5, 53], [20.5, 53]]), (x, y) => (x === 32 || x === 33 ? "R" : db(x, y) ? (y === 44 || y === 47 ? "w" : x === 25 || x === 29 ? "w" : "W") : x === 43 || y === 52 ? "z" : "B"));
  cv.layer("lid", poly([[19.5, 38.5 + lid], [44.5, 38.5 + lid], [44.5, 42 + lid], [19.5, 42 + lid]]), (x, y) => (x === 32 || x === 33 ? "R" : y === 41 + lid ? "z" : "B"));
  cv.stamp(28, 34 + lid, ["KKK....KKK", "KRRK..KRRK", "KR3RKKR3RK", ".KRRrrRRK.", "..KKKKKK.."]);
  if (open) cv.stamp(22, 27, [".E.......T.", "ETE.....TET", ".E.......T."]);
}

/** A tin-can phone at her ear, its string sagging over to a little house. */
function tinCan(cv: Canvas) {
  cv.layer("can", poly([[43.5, 23], [48.5, 23], [48.5, 29], [43.5, 29]]), (x, y) => (y === 23 ? "g" : x === 44 ? "g" : "G"));
}
function house(cv: Canvas, x: number, y: number) {
  cv.layer("roof", poly([[x - 0.5, y + 4.5], [x + 4.5, y - 0.5], [x + 9.5, y + 4.5]]), () => "U");
  cv.layer("house", poly([[x + 0.5, y + 4.5], [x + 8.5, y + 4.5], [x + 8.5, y + 10], [x + 0.5, y + 10]]), (px, py) => (px >= x + 2 && px <= x + 3 && py >= y + 6 && py <= y + 7 ? "T" : px >= x + 5 && px <= x + 6 && py >= y + 7 ? "u" : "L"));
}
function string(cv: Canvas, from: P, to: P, sag: number) {
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const [x, y] = bez(from, [(from[0] + to[0]) / 2, Math.max(from[1], to[1]) + sag], to, t);
    const k = `${Math.round(x)},${Math.round(y)}`;
    if (!["can", "house", "roof"].includes(cv.grp.get(k) ?? "")) cv.put(Math.round(x), Math.round(y), "k");
  }
}

/** A gear, turning in two steps: teeth square on, then diagonal. */
function gear(cv: Canvas, cx: number, cy: number, turned: boolean) {
  const teeth: Mask = (x, y) => {
    const a = Math.atan2(y + 0.5 - cy, x + 0.5 - cx) + (turned ? Math.PI / 8 : 0);
    const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    return r <= 3.2 || (r <= 4.6 && Math.cos(a * 4) > 0.45);
  };
  cv.layer("gear", (x, y) => teeth(x, y) && !circ(cx, cy, 1.2)(x, y), (x, y) => (y < cy - 1 ? "g" : "G"));
}

/** A trident, Beastie's fork, held upright in her daemon-side hand. */
function trident(cv: Canvas, x: number, top: number, bottom: number) {
  const shaft = capsule([[x, top + 5], [x, bottom]], 0.6);
  const prongs = anyof(capsule([[x - 3, top + 1], [x - 3, top + 4], [x + 3, top + 4], [x + 3, top + 1]], 0.6), capsule([[x, top - 1], [x, top + 5]], 0.6));
  const tips = anyof(...[-3, 0, 3].map((d) => poly([[x + d - 1.4, top + 1.8 - (d ? 0 : 2)], [x + d + 0.5, top - 1.5 - (d ? 0 : 2)], [x + d + 1.4, top + 1.8 - (d ? 0 : 2)]])));
  cv.layer("trident", anyof(shaft, prongs, tips), (px, py) => (py <= top + 4 ? (px < x ? "h" : "H") : "i"));
}

// --- Miniatures --------------------------------------------------------------------------------

// Her head on its own, 16 by 13, for small spots (peeking over a roof, a chart's corner): drawn by
// hand, since the whole of her scaled down turns to mush. PANIC is the same head with squeezed
// shut eyes, a wail and a sweat drop, for when the requests start failing.
const MINI_HEAD = [
  ".KKKKK.....K....",
  "KTEETTK...KhK...",
  ".KKKKKKKKKKiK...",
  "..KCC1CCVV2VK...",
  ".KCCCCCCVVVVVK..",
  "KCCdCCCdVxVVxVK.",
  "KCKSSSSSSSSSKVK.",
  "KCKSaaSSSqqSKVK.",
  "KCKSAYSSSMYSKVK.",
  "KcKSAASSSMMSKvK.",
  "KcKBSSSmSSSBKvK.",
  ".KdKKSSSSSKKxK..",
  "..KK.KKKKK..KK..",
];
const MINI_PANIC = [
  ".KKKKK.....K....",
  "KTEETTK...KhK...",
  ".KKKKKKKKKKiK...",
  "..KCC1CCVV2VK.b.",
  ".KCCCCCCVVVVVKbb",
  "KCCdCCCdVxVVxVKb",
  "KCKSSSSSSSSSKVK.",
  "KCKSKSSSSSKSKVK.",
  "KCKSSKSSSKSSKVK.",
  "KcKSKSSSSSKSKvK.",
  "KcKBSSKKKSSBKvK.",
  ".KdKKSKmKSKKxK..",
  "..KK.KKKKK..KK..",
];
// Standing, 16 by 21: two copies of her stand on her cloud in the scale pose. In a hard hat, with
// her halo off and her horn through the hat, she's the smith at the hero's forge.
const MINI_BODY = [
  "....KWUSUWK.....",
  "...KWWRRRWWK....",
  "..KSKWWRWWKSK...",
  "..KKKUUUUUKKK...",
  "...KUuUuUuUK....",
  "....KKKKKKK.....",
  ".....KSKSK......",
  ".....KOKOK......",
  "....KNNKNNK.....",
];
const MINI_STAND = [...MINI_HEAD.slice(0, 12), ...MINI_BODY];
const MINI_SMITH = [
  "...........K....",
  "...KKKKKK.KhK...",
  "..KyyyyyyKKiK...",
  ".Ky6yyyyyyyKK...",
  "KDDDDDDDDDDDDK..",
  ...MINI_HEAD.slice(5, 12),
  ...MINI_BODY,
];

// --- Poses --------------------------------------------------------------------------------------

type Arm = "down" | { pts: P[]; finger?: P };
type Opts = {
  eyes?: Eyes;
  mouth?: Mouth;
  armL?: Arm;
  armR?: Arm;
  wingsUp?: boolean;
  hat?: boolean;
  behind?: (cv: Canvas) => void; // props behind her wings
  lap?: (cv: Canvas) => void; // props in her lap, under her arms
  front?: (cv: Canvas) => void; // props in front of everything
};

function draw(o: Opts) {
  const cv = new Canvas();
  o.behind?.(cv);
  angelWing(cv, !!o.wingsUp);
  batWing(cv, !!o.wingsUp);
  cloud(cv);
  if ((o.armL ?? "down") === "down") armDown(cv, "L");
  if ((o.armR ?? "down") === "down") armDown(cv, "R");
  body(cv);
  head(cv, !!o.hat);
  eyes(cv, o.eyes ?? "open");
  mouth(cv, o.mouth ?? "open");
  halo(cv, o.hat ? 6 : 0);
  if (o.hat) hardHat(cv);
  o.lap?.(cv);
  for (const [side, arm] of [["L", o.armL], ["R", o.armR]] as const) if (arm && arm !== "down") armBent(cv, side, arm.pts, arm.finger);
  o.front?.(cv);
  return cv;
}

// Arms, as shoulder, elbow and hand.
const WAVE_UP: Arm = { pts: [[39, 38], [46.5, 36.5], [51, 27]] };
const WAVE_DOWN: Arm = { pts: [[39, 38], [46.5, 37], [53.5, 30.5]] };
const CHEER_L: Arm = { pts: [[25, 38], [20, 35], [16, 28]] };
const CHEER_R: Arm = { pts: [[39, 38], [44, 35], [48, 28]] };
const HUG_L: Arm = { pts: [[25, 38], [21.5, 41], [22.5, 45]] };
const HUG_R: Arm = { pts: [[39, 38], [42.5, 41], [41.5, 45]] };

type Channel = { timing: "blink" | "toggle" | "flap"; frames: Opts[] };
type Prop = { cls: string; delay?: number; draw: (cv: Canvas) => void };
type PoseDef = { base: Opts; channels?: Channel[]; props?: Prop[] };

const blink = (o: Opts): Channel => ({ timing: "blink", frames: [o, { ...o, eyes: "shut" }] });
const drips: Prop[] = [16, 24, 32, 40, 48].map((x, i) => ({ cls: "pixel-drip", delay: i * 0.18, draw: (cv) => cv.layer(`drop${i}`, capsule([[x, 64.5], [x, 65.5]], 0.6), () => "T", "5") }));
const zz = (x: number, y: number, delay: number): Prop => ({ cls: "pixel-zz", delay, draw: (cv) => cv.stamp(x, y, ["KKKK", "..K.", ".K..", "KKKK"], undefined, { K: "x" }) });

const POSES: Record<string, PoseDef> = {};
function pose(name: string, def: PoseDef) {
  POSES[name] = def;
}

{
  const plain: Opts = {};
  pose("plain", { base: plain, channels: [blink(plain)] });

  // Waving hello, her daemon-side hand going back and forth over the bat wing.
  const wave: Opts = { armR: WAVE_UP };
  pose("wave", { base: wave, channels: [blink(wave), { timing: "toggle", frames: [wave, { ...wave, armR: WAVE_DOWN }] }] });

  // Check out: holding up a git branch like a wand, and it sparkles.
  const branch: Opts = { armR: { pts: [[39, 38], [44, 39], [47.5, 33.5]] }, front: (cv) => gitBranch(cv, 48, 18) };
  pose("branch", { base: branch, channels: [blink(branch)], props: [{ cls: "pixel-twinkle", draw: (cv) => cv.stamp(57, 13, [".E.", "ETE", ".E."]) }] });

  // Build: a hard hat (her halo floats over it, her horn pokes through), and a hammer going up and down.
  const hatUp: Opts = { hat: true, mouth: "grin", armR: { pts: [[39, 38], [44, 39], [46.5, 34]] }, front: (cv) => hammer(cv, [46.5, 34], [49, 24], [1, 0]) };
  const hatDown: Opts = { ...hatUp, armR: { pts: [[39, 38], [44, 39], [47, 37]] }, front: (cv) => hammer(cv, [47, 37], [56, 33], [0.4, 0.9]) };
  pose("hardhat", { base: hatUp, channels: [blink(hatUp), { timing: "toggle", frames: [hatUp, hatDown] }] });

  // Roll out: arms up, happy, and her cloud rains the release down.
  const rain: Opts = { eyes: "happy", armL: CHEER_L, armR: CHEER_R };
  pose("rain", { base: rain, props: drips });

  // Environment variables: a secret. A wink and a finger to her lips, by a padlock.
  const lock: Opts = { eyes: "wink", mouth: "smile", armR: { pts: [[39, 38], [41.5, 41], [35, 34.5]], finger: [32.5, 31] }, front: (cv) => padlock(cv, 50, 15) };
  pose("lock", { base: lock });

  // Scale out: two little copies of her stand on her cloud, waving.
  const minis = (up: boolean) => (cv: Canvas) => {
    cv.stamp(-1, 36, MINI_STAND, "mini");
    cv.stamp(50, 36, MINI_STAND, "mini");
    if (!up) return;
    // Their outer hands wave: up beside their heads.
    cv.stamp(-1, 50, ["KKK", "..."], "mini");
    cv.stamp(-3, 45, [".K.", "KSK", "KSK", ".K."], "mini");
    cv.stamp(60, 50, ["KKK", "..."], "mini");
    cv.stamp(62, 45, [".K.", "KSK", "KSK", ".K."], "mini");
  };
  const scale: Opts = { eyes: "happy", front: minis(false) };
  pose("scale", { base: scale, channels: [{ timing: "toggle", frames: [scale, { ...scale, front: minis(true) }] }] });

  // Volumes: she hugs a drive in her lap.
  const driveO: Opts = { armL: HUG_L, armR: HUG_R, mouth: "smile", lap: drive };
  pose("drive", { base: driveO, channels: [blink(driveO)] });

  // Private networks: a tin-can phone at her ear, its string over to a little house.
  const net: Opts = {
    armR: { pts: [[39, 38], [45, 37], [46.5, 30.5]] },
    front: (cv) => {
      tinCan(cv);
      house(cv, 60, 38);
      string(cv, [48, 28], [63, 40], 4);
    },
  };
  pose("network", { base: net, channels: [blink(net)] });

  // Workers: asleep on her cloud while a gear turns beside her, working in the background.
  const sleep: Opts = { eyes: "sleep", mouth: "o", front: (cv) => gear(cv, 58, 52, false) };
  pose("sleep", { base: sleep, channels: [{ timing: "toggle", frames: [sleep, { ...sleep, front: (cv) => gear(cv, 58, 52, true) }] }], props: [zz(48, 12, 0), zz(54, 4, 0.9)] });

  // Ready-made apps: a present with a database on it, its lid popping open.
  const gift: Opts = { armL: HUG_L, armR: HUG_R, eyes: "happy", lap: (cv) => present(cv, false) };
  pose("database", { base: gift, channels: [{ timing: "toggle", frames: [gift, { ...gift, lap: (cv) => present(cv, true) }] }] });

  // The underworld: Beastie's trident, and a cat smile.
  const fork: Opts = { mouth: "cat", armR: { pts: [[39, 38], [44, 41], [48, 39]] }, front: (cv) => trident(cv, 49, 8, 56) };
  pose("trident", { base: fork, channels: [blink(fork)] });

  // Rising back to heaven: arms up, happy, wings flapping.
  const angel: Opts = { eyes: "happy", armL: CHEER_L, armR: CHEER_R };
  pose("angel", { base: angel, channels: [{ timing: "flap", frames: [angel, { ...angel, wingsUp: true }] }] });
}

// --- Output -------------------------------------------------------------------------------------

type Layer = { x: number; y: number; rows: string[]; cls?: string; delay?: number };

function toRows(px: Map<string, string>): Layer {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const k of px.keys()) {
    const [x, y] = k.split(",").map(Number);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  const rows: string[] = [];
  for (let y = y0; y <= y1; y++) {
    let r = "";
    for (let x = x0; x <= x1; x++) r += px.get(`${x},${y}`) ?? ".";
    rows.push(r.replace(/\.+$/, ""));
  }
  return { x: x0, y: y0, rows };
}

function build(def: PoseDef) {
  const base = draw(def.base).col;
  const layers: Layer[] = [];
  const changed = new Set<string>();
  const channelLayers: Layer[] = [];
  for (const [ci, ch] of (def.channels ?? []).entries()) {
    const frames = ch.frames.map((f) => draw(f).col);
    const region = new Set<string>();
    for (const f of frames) for (const k of new Set([...f.keys(), ...base.keys()])) if (f.get(k) !== base.get(k)) region.add(k);
    for (const k of region) changed.add(k);
    frames.forEach((f, i) => {
      const px = new Map<string, string>();
      for (const k of region) if (f.has(k)) px.set(k, f.get(k)!);
      if (px.size) channelLayers.push({ ...toRows(px), cls: `px-${ch.timing}-${i}` });
    });
    void ci;
  }
  const still = new Map<string, string>();
  for (const [k, c] of base) if (!changed.has(k)) still.set(k, c);
  layers.push(toRows(still), ...channelLayers);
  for (const p of def.props ?? []) {
    const cv = new Canvas();
    p.draw(cv);
    layers.push({ ...toRows(cv.col), cls: p.cls, ...(p.delay ? { delay: p.delay } : {}) });
  }
  // Crop everything to the drawing.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of layers) {
    x0 = Math.min(x0, l.x); y0 = Math.min(y0, l.y);
    x1 = Math.max(x1, l.x + Math.max(...l.rows.map((r) => r.length))); y1 = Math.max(y1, l.y + l.rows.length);
  }
  // ox, oy: where her own origin landed, so a page can line her body up across poses whose props differ.
  return { w: x1 - x0, h: y1 - y0, ox: -x0, oy: -y0, layers: layers.map((l) => ({ ...l, x: l.x - x0, y: l.y - y0 })) };
}

// Her cloud's last row, and the middle of her body, in her own pixels.
const CLOUD_BOTTOM = 63;
const BODY_MID = 32;

const out: Record<string, ReturnType<typeof build>> = {};
for (const [name, def] of Object.entries(POSES)) out[name] = build(def);

const here = import.meta.dirname;
const file = resolve(here, "../../src/components/mascot-art.ts");
writeFileSync(
  file,
  `// Generated by dev/mascot/draw.ts. Don't edit by hand: change the drawing there and run it again.\n\n` +
    `/** Her palette: one character per color. */\n` +
    `export const MASCOT_COLORS: Record<string, string> = ${JSON.stringify(PAL)};\n\n` +
    `/** A pixel map at (x, y). cls animates it; frames of a channel share a cls prefix. */\n` +
    `export type MascotLayer = { x: number; y: number; rows: string[]; cls?: string; delay?: number };\n` +
    `/** w and h: the pose's size. ox and oy: where her body's origin is in it, the same spot in every pose (her cloud's bottom is at oy + ${CLOUD_BOTTOM}, its middle at ox + ${BODY_MID}). */\n` +
    `export type MascotSprite = { w: number; h: number; ox: number; oy: number; layers: MascotLayer[] };\n\n` +
    `export const CLOUD_BOTTOM = ${CLOUD_BOTTOM};\nexport const BODY_MID = ${BODY_MID};\n\n` +
    `export const MASCOT_SPRITES = ${JSON.stringify(out)} satisfies Record<string, MascotSprite>;\n\n` +
    `/** Her head on its own, 16 by 13, and the same head panicking. */\n` +
    `export const MINI_HEAD = ${JSON.stringify(MINI_HEAD)};\n` +
    `export const MINI_PANIC = ${JSON.stringify(MINI_PANIC)};\n` +
    `/** Her standing, 16 by 21, and as the forge's smith in a hard hat. */\n` +
    `export const MINI_STAND = ${JSON.stringify(MINI_STAND)};\n` +
    `export const MINI_SMITH = ${JSON.stringify(MINI_SMITH)};\n`,
);
console.log("wrote", file);

// --- Preview ------------------------------------------------------------------------------------

const pi = process.argv.indexOf("--preview");
if (pi > 0) {
  const dir = process.argv[pi + 1];
  mkdirSync(dir, { recursive: true });
  const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  for (const [name, s] of Object.entries(out)) {
    // Frame 0 and frame 1 of every channel, props shown.
    for (const f of [0, 1]) {
      const buf = Buffer.alloc(s.w * s.h * 3, 255);
      for (const l of s.layers) {
        const m = l.cls?.match(/^px-\w+-(\d)$/);
        if (m && +m[1] !== f) continue;
        l.rows.forEach((r, y) => [...r].forEach((c, x) => {
          if (c === ".") return;
          const i = ((l.y + y) * s.w + l.x + x) * 3;
          buf.set(hex(PAL[c]), i);
        }));
      }
      writeFileSync(resolve(dir, `${name}-${f}.ppm`), Buffer.concat([Buffer.from(`P6 ${s.w} ${s.h} 255\n`), buf]));
    }
  }
  console.log("previews in", dir);
}
