// Draws the hero perch girl (the angel/devil who peeks over the landing's demo window) as clean vector art:
// one navy outline weight, flat fills, nothing mirrored between her angel (teal) and devil (purple) sides.
//
//   bun dev/hero/gen.ts    writes src/assets/hero/{peek,duck,pop}.svg
//
// All three poses share one 820×420 canvas; the window edge is y 387. Everything above it is clipped to the
// edge, and the hands are drawn over it. Landing.tsx (PEEKS) positions the images by that edge.
const INK = "#1e1b5e";
const C = {
  skin: "#fcefe9", skinShade: "#f1d9cf",
  teal: "#6fcbd6", tealDeep: "#5fb8c9", tealLine: "#4fb0c2",
  purple: "#9b7ad8", purpleDeep: "#8564c8", purpleLine: "#7a58c0",
  wing: "#ffffff", wingTint: "#e2f5f7", wingLine: "#bfe6ec",
  bat: "#9a78d8", batLight: "#b294e6",
  collar: "#a58ae0", ribbon: "#72cbd8",
  irisL: "#3fbfd0", irisLDeep: "#1f8aa0", irisR: "#9a6ad6", irisRDeep: "#6a3fb0",
  blush: "#f4a9bd", blushLine: "#e57f9c",
};
const EDGE = 387;
const SW = 5;

/** A scalloped edge through points: each step bulges outward (to the left of travel when sweep is 0). */
function scallops(pts: [number, number][], sweep = 0) {
  let d = "";
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const r = Math.hypot(x1 - x0, y1 - y0) * 0.55;
    d += ` A${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${sweep} ${x1} ${y1}`;
  }
  return d;
}

type P = [number, number];
const f1 = (v: number) => +v.toFixed(1);
const pt = (p: P) => `${f1(p[0])} ${f1(p[1])}`;
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const mul = (a: P, k: number): P => [a[0] * k, a[1] * k];
const len = (a: P) => Math.hypot(a[0], a[1]);
const unit = (a: P): P => mul(a, 1 / len(a));
const qAt = (p0: P, c: P, p1: P, t: number): P => {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
};

/** A tapered band lying along a polyline spine, on the side of `side`, `gap` off it, thickest in the middle. */
function band(spine: P[], side: P, gap: number, w: number) {
  const lens = [0];
  for (let i = 1; i < spine.length; i++) lens.push(lens[i - 1] + len(sub(spine[i], spine[i - 1])));
  const total = lens[lens.length - 1];
  const inner: P[] = [], outer: P[] = [];
  spine.forEach((p, i) => {
    const a = spine[Math.max(0, i - 1)], b = spine[Math.min(spine.length - 1, i + 1)];
    const t = unit(sub(b, a));
    let n: P = [-t[1], t[0]];
    if (n[0] * side[0] + n[1] * side[1] < 0) n = mul(n, -1);
    const u = lens[i] / total;
    const k = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.7);
    inner.push(add(p, mul(n, gap)));
    outer.push(add(p, mul(n, gap + w * k)));
  });
  return "M" + [...inner, ...outer.reverse()].map(pt).join(" L") + " Z";
}

function angelWing() {
  // A flat top edge out to a rounded nose; under it a fan of long feathers with rounded ends, turning from
  // pointing left at the top to pointing down by her hand. A scalloped row of coverts crosses the wing
  // diagonally. Feathers part with soft teal bands, not lines; navy only rings the wing and draws the coverts.
  const top = 176;
  const tips: P[] = [[48, 189], [48, 240], [76, 288], [117, 330], [168, 358], [226, 372], [288, 376]];
  const notches: P[] = [[106, 222], [124, 271], [160, 306], [202, 332], [250, 344], [298, 350]];
  const root: P = [360, 312];
  const end: P = [346, 366];
  const r = 14;
  // Every end (the nose and each feather) is an oval stretched along its feather: longer than it is wide, so it
  // reads as a feather tip rather than a capsule cap. It is drawn as two quarter-ellipse curves whose handles
  // line up with the edge coming in and the underside going out, so neither side has a corner.
  const K = 0.5523;
  const capPts = (tip: P, dir: P, rr: number) => {
    const up: P = [-dir[1], dir[0]];
    return { up, pa: add(tip, mul(up, rr)), pb: sub(tip, mul(up, rr)), apex: add(tip, mul(dir, rr * 1.5)) };
  };
  const capPath = (cp: ReturnType<typeof capPts>, rr: number, tin: P, tout: P) =>
    ` C${pt(add(cp.pa, mul(tin, K * rr * 1.5)))} ${pt(add(cp.apex, mul(cp.up, K * rr)))} ${pt(cp.apex)}` +
    ` C${pt(sub(cp.apex, mul(cp.up, K * rr)))} ${pt(sub(cp.pb, mul(tout, K * rr * 1.5)))} ${pt(cp.pb)}`;
  const lower: { from: P; c: P; to: P; up: P }[] = [];
  const underside = (from: P, to: P, up: P) => {
    const c = sub(mul(add(from, to), 0.5), mul(up, 8));
    lower.push({ from, c, to, up });
    return c;
  };
  const lerp = (p: P, q: P, t: number) => add(p, mul(sub(q, p), t));
  const rot = (v: P, deg: number): P => {
    const a = (deg * Math.PI) / 180;
    return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
  };

  // Feathers overlap like the reference: each underside runs on to its notch as a line over the next feather,
  // and the next feather's top edge tucks in under it at a wide angle (a T, not a long narrow V whose two
  // outlines would merge into a thick wedge).
  const T = 0.66, MIN_TUCK = 46, PEEL_JOINS = 3, PEEL = 15, TIP_REACH = 1.1;
  const noseDir = unit([-1, 0.22]);
  const noseTip: P = [54, 192];
  const caps = [capPts(noseTip, unit(add(noseDir, unit(sub(noseTip, notches[0])))), 13)];
  const us = [{ from: caps[0].pb, c: underside(caps[0].pb, notches[0], caps[0].up), to: notches[0] }];
  let d = `M398 290 C374 278 360 268 348 263 C300 260 290 ${top} 243 ${top}`;
  d += ` C180 ${top - 9} ${pt(sub(caps[0].pa, mul(noseDir, 62)))} ${pt(caps[0].pa)}`;
  d += capPath(caps[0], 13, noseDir, unit(sub(us[0].c, caps[0].pb)));
  const overlaps: string[] = [];
  for (let i = 1; i < tips.length; i++) {
    const u = us[i - 1], to = i < notches.length ? notches[i] : end;
    const X = qAt(u.from, u.c, u.to, T);
    const ct = lerp(u.c, u.to, T);
    d += ` Q${pt(lerp(u.from, u.c, T))} ${pt(X)}`;
    const back = unit(sub(lerp(u.from, u.c, T), ct));
    const axis = unit(add(unit(sub(tips[i], notches[i - 1])), unit(sub(tips[i], to))));
    const cp = capPts(tips[i], axis, r);
    if (i <= PEEL_JOINS) {
      // Where the feathers lie nearly parallel (the top ones) the top edge peels off the line above almost
      // tangentially, so the dark join is one smooth sharp taper. From there one quarter-ellipse runs all the way
      // round to the tip (no straight run with a separate tip stuck on), then a short curve turns into the underside.
      const f = axis, up: P = [-f[1], f[0]];
      const dep = unit(rot(back, -PEEL));
      const TP = add(tips[i], mul(f, r * TIP_REACH));
      const pb = sub(tips[i], mul(up, r));
      const rel = sub(TP, X);
      const dx = Math.abs(rel[0] * f[0] + rel[1] * f[1]), dy = Math.abs(rel[0] * up[0] + rel[1] * up[1]);
      const c = underside(pb, to, up);
      const tout = unit(sub(c, pb));
      d += ` C${pt(add(X, mul(dep, K * dx * 1.15)))} ${pt(add(TP, mul(up, Math.max(K * dy, r * 0.75))))} ${pt(TP)}`;
      d += ` C${pt(sub(TP, mul(up, r * 0.6)))} ${pt(sub(pb, mul(tout, r * 0.8)))} ${pt(pb)}`;
      caps.push({ up, pa: TP, pb, apex: TP });
      us.push({ from: pb, c, to });
    } else {
      // Lower down, where they fan out, the top edge tucks under the line above at a wide angle (a T).
      const L = len(sub(cp.pa, X));
      const cu1 = add(X, mul(unit(rot(back, -MIN_TUCK)), L * 0.18));
      const cu2 = sub(cp.pa, mul(axis, L * 0.4));
      caps.push(cp);
      us.push({ from: cp.pb, c: underside(cp.pb, to, cp.up), to });
      d += ` C${pt(cu1)} ${pt(cu2)} ${pt(cp.pa)}` + capPath(cp, r, axis, unit(sub(us[i].c, cp.pb)));
    }
    // The overlap line tapers from the outline's width at the tuck to a point at the notch, like a brush stroke.
    const side: P[] = [], back2: P[] = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, p = qAt(X, ct, u.to, t);
      const tan = unit(add(mul(sub(ct, X), 1 - t), mul(sub(u.to, ct), t)));
      const w = 3.6 * Math.pow(1 - t, 0.85) + 0.3;
      side.push(add(p, mul([-tan[1], tan[0]], w)));
      back2.unshift(sub(p, mul([-tan[1], tan[0]], w)));
    }
    overlaps.push(`M${side.map(pt).join(" L")} L${back2.map(pt).join(" L")} Z`);
  }
  const ul = us[us.length - 1];
  d += ` Q${pt(ul.c)} ${pt(ul.to)}`;
  d += " L398 384 Z";

  const bands = lower.slice(0, notches.length).map(({ from, c, to, up }) => {
    const spine: P[] = [];
    for (let k = 2; k <= 10; k++) spine.push(qAt(from, c, to, k / 10));
    const e = add(to, mul(sub(root, to), 0.6));
    for (let k = 1; k <= 6; k++) spine.push(add(to, mul(sub(e, to), k / 6)));
    return `<path d="${band(spine, up, 4, 11)}" fill="#c8eaef"/>`;
  }).join("");
  const spurs = overlaps.map((o) => `<path d="${o}" fill="${INK}"/>`).join("");

  const cov: P[] = [[155, top - 7], [190, 212], [214, 240], [242, 264], [272, 283], [302, 297], [330, 305], [352, 314]];
  const covert = `M${pt(cov[0])}${scallops(cov)} L398 324 L398 290 C374 278 360 268 348 263 C300 260 290 ${top} 243 ${top} Z`;
  return `<clipPath id="angelWing"><path d="${d}"/></clipPath>
    <path d="${d}" fill="#ffffff"/>
    <g clip-path="url(#angelWing)">${bands}</g>
    <path d="${covert}" fill="#ffffff"/>
    <path d="M${pt(cov[0])}${scallops(cov)}" fill="none" stroke="${INK}" stroke-width="4.5"/>
    ${spurs}
    <path d="${d}" fill="none" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>`;
}

/** A finger bone: a thin strip from `from` (w wide) tapering to a point at `to`, bowed by `bend`. */
function bone(from: P, to: P, w: number, bend: number) {
  const dir = unit(sub(to, from));
  const n: P = [-dir[1], dir[0]];
  const mid = add(mul(add(from, to), 0.5), mul(n, bend));
  const a = add(from, mul(n, w / 2)), b = sub(from, mul(n, w / 2));
  return `<path d="M${pt(a)} Q${pt(add(mid, mul(n, w / 4)))} ${pt(to)} Q${pt(sub(mid, mul(n, w / 4)))} ${pt(b)} Z" fill="#b99be9" stroke="${INK}" stroke-width="3.5"/>`;
}

function batWing() {
  // An arched arm along the top to a pointed tip, with a light strip under it; two finger bones fan from the
  // wrist to the lower tips; the membrane between pulls into deep concave scallops, lighter at the top and
  // darker toward the bottom. A small claw hooks up at the wrist.
  const tip1: P = [792, 235], tip2: P = [725, 322], tip3: P = [637, 362];
  const wrist: P = [632, 214];
  const topEdge = `C660 186 740 192 ${pt(tip1)}`;
  const out = `M568 340 C568 280 590 208 622 196 ${topEdge} C735 236 706 276 ${pt(tip2)} C690 312 645 320 ${pt(tip3)} C625 346 600 340 568 340 Z`;
  const strip = `M622 196 ${topEdge} Q722 206 ${pt(wrist)} Z`;
  // the claw and the bones start under the wing and the arm strip, so they grow out of them
  return `<clipPath id="batWing"><path d="${out}"/></clipPath>
    <path d="M622 206 C622 192 616 182 606 177 C622 174 636 184 640 202 Z" fill="#cdb6f2" stroke="${INK}" stroke-width="4"/>
    <path d="${out}" fill="#a080de"/>
    <g clip-path="url(#batWing)">
      <path d="M560 304 C612 290 662 266 702 250 C738 236 764 226 806 206 L830 420 L560 420 Z" fill="#8664ca"/>
    </g>
    ${bone([640, 204], tip2, 11, 8)}
    ${bone([628, 206], tip3, 11, -6)}
    <path d="${strip}" fill="#b99be9"/>
    <path d="M${pt(wrist)} Q722 206 ${pt(add(tip1, [-4, -1]))}" fill="none" stroke="${INK}" stroke-width="3.5"/>
    <path d="${out}" fill="none" stroke="${INK}" stroke-width="6"/>`;
}

function star(x: number, y: number, r: number, fill: string) {
  const k = r * 0.28;
  return `<path d="M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r} Z" fill="${fill}" stroke="${INK}" stroke-width="3"/>`;
}

function halo(dy: number) {
  const t = `transform="translate(0 ${dy}) rotate(-7 434 48)"`;
  return `<ellipse class="halo-glow" cx="434" cy="48" rx="86" ry="22" fill="none" stroke="${C.teal}" stroke-width="22" opacity="0.45" filter="url(#glow)" ${t}/>
    <ellipse cx="434" cy="48" rx="86" ry="22" fill="none" stroke="${INK}" stroke-width="21" ${t}/>
    <ellipse cx="434" cy="48" rx="86" ry="22" fill="none" stroke="${C.teal}" stroke-width="11" ${t}/>`;
}

function backHair() {
  // Not mirrored: the angel side falls straight and soft; the devil side flares out into a flicked point.
  const d = `M362 362 C338 270 344 156 396 108 C440 72 500 72 544 108 C594 154 604 248 592 318
    C590 334 596 350 606 362 C594 360 584 362 578 362 Z`;
  return `<path clip-path="url(#tealSide)" d="${d}" fill="${C.tealDeep}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <path clip-path="url(#purpleSide)" d="${d}" fill="${C.purpleDeep}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>`;
}

function body() {
  return `<path d="M376 430 C378 372 402 342 440 336 L500 336 C538 342 562 372 564 430 Z" fill="#ffffff" stroke="${INK}" stroke-width="${SW}"/>
    <path d="M455 300 H485 V348 H455 Z" fill="${C.skinShade}" stroke="${INK}" stroke-width="${SW}"/>
    <path d="M412 348 L470 386 L528 348 C544 358 552 374 556 398 L470 424 L384 398 C388 374 396 358 412 348 Z" fill="${C.collar}" stroke="${INK}" stroke-width="${SW}"/>
    <path d="M404 364 L470 406 L536 364" fill="none" stroke="#ffffff" stroke-width="5"/>
    <path d="M470 386 L444 408 L452 380 Z M470 386 L496 408 L488 380 Z" fill="${C.ribbon}" stroke="${INK}" stroke-width="4"/>
    <rect x="461" y="377" width="18" height="15" rx="4" fill="${C.ribbon}" stroke="${INK}" stroke-width="4"/>`;
}

function face() {
  return `<path d="M376 186 C376 262 414 314 470 318 C526 314 564 262 564 186 Z" fill="${C.skin}" stroke="${INK}" stroke-width="${SW}"/>`;
}

function blush() {
  const one = (cx: number) => `<ellipse cx="${cx}" cy="280" rx="18" ry="8" fill="${C.blush}" opacity="0.65"/>` +
    [-9, -1, 7].map((o) => `<path d="M${cx + o} 284 L${cx + o + 5} 276" stroke="${C.blushLine}" stroke-width="2.5"/>`).join("");
  return one(410) + one(530);
}

type Eye = "open" | "wink" | "happy";
function eye(cx: number, iris: string, deep: string, side: -1 | 1, kind: Eye, look = 0) {
  const lash = side < 0
    ? `M${cx - 28} ${232} C${cx - 16} ${216} ${cx + 16} ${214} ${cx + 28} ${228}`
    : `M${cx - 28} ${228} C${cx - 16} ${214} ${cx + 16} ${216} ${cx + 28} ${232}`;
  const flick = side < 0 ? `M${cx - 28} 232 L${cx - 35} 226` : `M${cx + 28} 232 L${cx + 35} 226`;
  if (kind === "wink" || kind === "happy") {
    // a closed, smiling eye: a downward arch with the outer lash flick
    const arch = `M${cx - 24} 252 Q${cx} 232 ${cx + 24} 252`;
    return `<path d="${arch}" fill="none" stroke="${INK}" stroke-width="7"/>` +
      `<path d="${side < 0 ? `M${cx - 24} 252 L${cx - 32} 248` : `M${cx + 24} 252 L${cx + 32} 248`}" stroke="${INK}" stroke-width="5"/>`;
  }
  // The eye blinks as one piece (class blink); the iris and its shines slide inside the white (class look).
  const id = `white${side < 0 ? "L" : "R"}`;
  return `<g class="blink"><clipPath id="${id}"><ellipse cx="${cx}" cy="252" rx="22" ry="28"/></clipPath>
    <ellipse cx="${cx}" cy="252" rx="22" ry="28" fill="#ffffff"/>
    <g clip-path="url(#${id})"><g class="look">
    <ellipse cx="${cx + side * -1}" cy="${256 + look}" rx="18" ry="24" fill="url(#iris${side < 0 ? "L" : "R"})" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="${cx + side * -1}" cy="${262 + look}" rx="10.5" ry="14" fill="${deep}"/>
    <path d="M${cx - 13} 268 Q${cx} 278 ${cx + 13} 268" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.6"/>
    <rect x="${cx + 3}" y="238" width="11" height="11" fill="#ffffff"/>
    <circle cx="${cx - 8}" cy="270" r="3.5" fill="#ffffff"/>
    </g></g>
    <path d="${lash}" fill="none" stroke="${INK}" stroke-width="7"/>
    <path d="${flick}" stroke="${INK}" stroke-width="5"/></g>`;
}

function mouth(kind: "smile" | "open" | "o") {
  if (kind === "open") {
    // Tongue and fang are clipped inside the mouth; the outline goes on last so every edge meets it cleanly.
    const m = "M457 290 Q470 293 483 290 Q481 309 470 309 Q459 309 457 290 Z";
    return `<clipPath id="mouthIn"><path d="${m}"/></clipPath>
    <path d="${m}" fill="#d9566f"/>
    <g clip-path="url(#mouthIn)">
      <ellipse cx="470" cy="310" rx="9.5" ry="6.5" fill="#f59ab0"/>
      <path d="M473 290 L481 290 L477 298.5 Z" fill="#ffffff"/>
    </g>
    <path d="${m}" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
  }
  if (kind === "o") return `<ellipse cx="470" cy="298" rx="5" ry="6" fill="#d9566f" stroke="${INK}" stroke-width="3.5"/>`;
  return `<path d="M460 294 Q465 300 470 296 Q475 300 480 294" fill="none" stroke="${INK}" stroke-width="4"/>
    <path d="M474 297 L479 296.5 L477 302 Z" fill="#ffffff" stroke="${INK}" stroke-width="2"/>`;
}

// Devil horn: it leaves the head heading outward and sweeps up to the tip, so both edges bow the same way
// (outer edge more) like a crescent. Bands are drawn across the girth between matching points on the two edges.
const cub = (a: P, b: P, c: P, d: P, t: number): P => {
  const u = 1 - t;
  return [u*u*u*a[0] + 3*u*u*t*b[0] + 3*u*t*t*c[0] + t*t*t*d[0], u*u*u*a[1] + 3*u*u*t*b[1] + 3*u*t*t*c[1] + t*t*t*d[1]];
};
function horn() {
  const B0: P = [524, 122], B1: P = [566, 130], TIP: P = [592, 34];
  const outer: [P, P, P, P] = [B1, [598, 118], [620, 76], TIP];
  const inner: [P, P, P, P] = [B0, [532, 100], [578, 88], TIP];
  const band = (t: number, bow: number) => {
    const a = cub(...inner, t), b = cub(...outer, t);
    const m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // bow the band toward the base so it wraps round the horn
    const nx = (b[1] - a[1]) / n, ny = -(b[0] - a[0]) / n;
    return `<path d="M${pt(a)} Q${f1(m[0] - nx * bow)} ${f1(m[1] - ny * bow)} ${pt(b)}" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`;
  };
  const hl = [0.3, 0.45, 0.62, 0.76].map(t => { const a = cub(...inner, t), b = cub(...outer, t); return [a[0] + (b[0] - a[0]) * 0.28, a[1] + (b[1] - a[1]) * 0.28] as P; });
  return `<path d="M${pt(B0)} C${pt(inner[1])} ${pt(inner[2])} ${pt(TIP)} C${pt(outer[2])} ${pt(outer[1])} ${pt(B1)} Z" fill="#8a64d0" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    ${band(0.34, 5)}${band(0.56, 4)}
    <path d="M${pt(hl[0])} C${pt(hl[1])} ${pt(hl[2])} ${pt(hl[3])}" fill="none" stroke="${C.batLight}" stroke-width="4" stroke-linecap="round"/>`;
}

// A fringe of curved, fang-like clumps. Each clump runs from a parting down to a sharp tip and back up to the
// next parting; both edges hang straight down from their partings before swinging over to the tip, so every
// clump bends like a crescent and its tip leans the way the hair sweeps.
const lerp1 = (p: number, q: number, t: number) => p + (q - p) * t;
function fangFringe(vs: P[], tips: P[]) {
  let d = "";
  for (let i = 0; i < tips.length; i++) {
    const a = vs[i], t = tips[i], b = vs[i + 1];
    d += ` C${f1(a[0])} ${f1(a[1] + (t[1] - a[1]) * 0.45)} ${f1(lerp1(a[0], t[0], 0.6))} ${f1(t[1] - (t[1] - a[1]) * 0.2)} ${pt(t)}`;
    d += ` C${f1(lerp1(b[0], t[0], 0.6))} ${f1(t[1] - (t[1] - b[1]) * 0.2)} ${f1(b[0])} ${f1(b[1] + (t[1] - b[1]) * 0.45)} ${pt(b)}`;
  }
  return d;
}
const TEAL_V: P[] = [[401, 204], [413, 196], [445, 194], [470, 184]];
const PURPLE_V: P[] = [[541, 204], [527, 196], [506, 194], [488, 197], [470, 184]];
function frontHair() {
  // Each side is drawn on its own. Both fringes are sharp, curved clumps of uneven length: long at the temple,
  // short over the eyes. Angel side (teal): clumps sweep outward like feather tips, a long strand points down
  // between the eyes, and the side lock tapers to a sharp point curving in. Devil side (purple): jagged,
  // choppier spikes sweep the other way, and the side lock flicks out to a point.
  const tealFringe = fangFringe(TEAL_V, [[392, 252], [426, 232], [463, 250]]);
  const teal = `M470 82 C418 78 372 116 366 190 C360 252 363 306 399 354
    C392 330 393 290 397 252 C397 236 399 222 401 204 ${tealFringe} Q470 150 470 128 Z`;
  const tealLines = `<path d="M440 100 C420 118 410 146 409 176" fill="none" stroke-width="3.5"/>
    <path d="M384 204 C380 246 382 290 394 330" fill="none" stroke-width="3.5"/>
    <path d="M424 150 Q428 176 424 200" fill="none" stroke-width="3"/>`;
  const purpleFringe = fangFringe(PURPLE_V, [[547, 250], [520, 234], [500, 220], [482, 238]]);
  const purple = `M470 82 C524 78 570 118 575 190 C580 246 580 298 569 330
    C565 343 567 353 577 362 C560 360 547 348 542 326 C539 300 539 274 542 250 L541 204 ${purpleFringe} Q470 150 470 128 Z`;
  const purpleLines = `<path d="M500 100 C522 120 532 148 533 176" fill="none" stroke-width="3.5"/>
    <path d="M558 206 C562 246 561 284 553 318" fill="none" stroke-width="3.5"/>
    <path d="M514 148 L518 178" fill="none" stroke-width="3"/>`;
  return `<path d="${teal}" fill="${C.teal}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <g stroke="${C.tealLine}" stroke-linecap="round">${tealLines}</g>
    <g class="ahoge"><path d="M452 86 C444 64 430 54 414 52 C430 62 440 74 446 88 Z" fill="${C.teal}" stroke="${INK}" stroke-width="4"/></g>
    <path d="M396 142 C414 124 440 116 464 116" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round" opacity="0.55"/>
    <path d="${purple}" fill="${C.purple}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <g stroke="${C.purpleLine}" stroke-linecap="round">${purpleLines}</g>
    <path d="M478 116 L492 118 L498 112 L512 121 L520 115 L542 140" fill="none" stroke="#ffffff" stroke-width="6" stroke-linejoin="miter" stroke-linecap="round" opacity="0.5"/>`;
}

function fist(x: number, side: -1 | 1, stripe: string) {
  // A hand gripping the window edge, drawn as one shape: the back of the hand with its knuckle ridge above the
  // edge, then four fingers curled over it toward us, with a scalloped row of fingertips of uneven length.
  // Thin lines part the fingers, the tips are pink, the thumb tucks in on the inner side, and a slim sleeve cuff
  // with a coloured stripe sits behind. side -1 is her right hand (thumb on its right), 1 her left.
  const fw = 13, r = fw / 2;
  const lens = side < 0 ? [11, 16, 17, 14] : [14, 17, 16, 11];
  const bot = lens.map((l) => 384 + l);
  let d = `M${x} 384 C${x} 366 ${x + 8} 360 ${x + 26} 360 C${x + 44} 360 ${x + 52} 366 ${x + 52} 384`;
  for (let i = 3; i >= 0; i--) {
    const cx = x + r + i * fw;
    d += ` L${f1(cx + r)} ${f1(bot[i] - r)} A${r} ${r} 0 0 1 ${f1(cx - r)} ${f1(bot[i] - r)}`;
  }
  d += " Z";
  const parts = [1, 2, 3].map((i) => {
    const px = x + i * fw;
    return `<path d="M${px} ${f1(Math.min(bot[i], bot[i - 1]) - 6)} V379" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  }).join("");
  const tips = lens.map((_, i) => `<ellipse cx="${f1(x + r + i * fw)}" cy="${f1(bot[i] - 8)}" rx="3.4" ry="2.4" fill="${C.blush}" opacity="0.6"/>`).join("");
  const inner = side < 0 ? x + 50 : x + 2;
  return `<rect x="${x - 1}" y="346" width="54" height="24" rx="7" fill="#ffffff" stroke="${INK}" stroke-width="4.5"/>
    <path d="M${x + 2} 357 H${x + 50}" stroke="${stripe}" stroke-width="4.5"/>
    <ellipse cx="${inner}" cy="378" rx="8" ry="11" fill="${C.skin}" stroke="${INK}" stroke-width="4"/>
    <path d="${d}" fill="${C.skin}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <path d="M${x + 7} 377 C${x + 17} 373 ${x + 35} 373 ${x + 45} 377" fill="none" stroke="${C.skinShade}" stroke-width="4" stroke-linecap="round"/>
    ${tips}${parts}`;
}
function peace() {
  // A raised hand making a V on the daemon side, its striped sleeve rising from behind the window.
  return `<path d="M566 430 C566 396 574 370 590 354 L632 362 C632 388 628 412 630 430 Z" fill="#ffffff" stroke="${INK}" stroke-width="${SW}"/>
    <path d="M572 380 C584 370 610 368 630 376" fill="none" stroke="${C.collar}" stroke-width="5"/>
    <path d="M582 322 L570 266 C567 252 586 248 590 262 L600 300 L610 258 C614 244 634 248 630 262 L620 312
      C632 318 634 340 620 352 C606 362 584 358 578 344 C574 336 576 328 582 322 Z" fill="${C.skin}" stroke="${INK}" stroke-width="${SW}"/>
    <path d="M572 262 C574 256 582 254 585 260" fill="none" stroke="${C.blush}" stroke-width="3" stroke-linecap="round"/>
    <path d="M615 258 C618 252 626 252 628 258" fill="none" stroke="${C.blush}" stroke-width="3" stroke-linecap="round"/>
    <path d="M582 324 C594 318 608 318 620 314" fill="none" stroke="${INK}" stroke-width="3.5"/>
    <path d="M584 336 C594 332 604 332 612 336" fill="none" stroke="${INK}" stroke-width="3.5"/>
    <path d="M588 346 C598 350 608 348 616 344" fill="none" stroke="${C.skinShade}" stroke-width="4" stroke-linecap="round"/>`;
}

// Motion, played inside the SVG so it runs through a plain <img>. Every pose: the angel wing beats slowly,
// the bat wing gives a quick double flick now and then, the halo floats and glows, the ahoge sways and the
// sparkles twinkle. Peek: she blinks and glances over at the code. Duck: her eyes run along the lines as she
// reads, snapping back at each line end. Pop: wings and ahoge go fast with excitement and the V sign
// wiggles. With reduced motion she holds still.
const MOTION = `
.wing-a { transform-origin: 372px 318px; animation: wing-a 3.4s ease-in-out infinite; }
.wing-b { transform-origin: 578px 334px; animation: wing-b 5.2s ease-in-out infinite; }
.halo { transform-origin: 434px 48px; animation: halo 4s ease-in-out infinite; }
.halo-glow { animation: glow 4s ease-in-out infinite; }
.ahoge { transform-origin: 449px 88px; animation: ahoge 2.6s ease-in-out infinite; }
.tw { transform-box: fill-box; transform-origin: center; animation: tw 2.1s ease-in-out infinite; }
.blink { transform-box: fill-box; transform-origin: 50% 62%; animation: blink 5.6s infinite; }
.peek .look { animation: glance 9s ease-in-out infinite; }
.duck .look { animation: read 2.4s ease-in-out infinite; }
.duck .blink { animation-duration: 7.3s; }
.pop .wing-a { animation-duration: 0.9s; }
.pop .wing-b { animation: wing-b-fast 0.7s ease-in-out infinite; }
.pop .ahoge { animation-duration: 0.8s; }
.vsign { transform-origin: 600px 430px; animation: vsign 0.9s ease-in-out infinite; }
@keyframes wing-a { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(5deg); } }
@keyframes wing-b { 0%, 62%, 100% { transform: rotate(0deg); } 68% { transform: rotate(-8deg); } 74% { transform: rotate(1deg); } 80% { transform: rotate(-6deg); } 87% { transform: rotate(0deg); } }
@keyframes wing-b-fast { 0%, 100% { transform: rotate(1deg); } 50% { transform: rotate(-7deg); } }
@keyframes halo { 0%, 100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(-4px) rotate(-2deg); } }
@keyframes glow { 0%, 100% { opacity: 0.35; } 50% { opacity: 0.75; } }
@keyframes ahoge { 0%, 100% { transform: rotate(-7deg); } 50% { transform: rotate(9deg); } }
@keyframes tw { 0%, 100% { transform: scale(1) rotate(0deg); opacity: 1; } 50% { transform: scale(0.45) rotate(45deg); opacity: 0.6; } }
@keyframes blink { 0%, 90%, 94%, 100% { transform: scaleY(1); } 92% { transform: scaleY(0.08); } }
@keyframes glance { 0%, 38%, 82%, 100% { transform: translate(0, 0); } 44%, 76% { transform: translate(-4px, 1px); } }
@keyframes read { 0% { transform: translateX(-4px); } 80% { transform: translateX(4px); } 88% { transform: translateX(4px); } 96%, 100% { transform: translateX(-4px); } }
@keyframes vsign { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(5deg); } }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }`;

function svg(pose: "peek" | "duck" | "pop") {
  const dy = pose === "duck" ? 78 : pose === "pop" ? -6 : 0;
  const eyes = pose === "pop"
    ? eye(428, C.irisL, C.irisLDeep, -1, "wink") + eye(512, C.irisR, C.irisRDeep, 1, "open")
    : eye(428, C.irisL, C.irisLDeep, -1, "open", pose === "duck" ? 4 : 0) + eye(512, C.irisR, C.irisRDeep, 1, "open", pose === "duck" ? 4 : 0);
  const tw = (i: number, x: number, y: number, r: number, c: string) => `<g class="tw" style="animation-delay:${-i * 0.7}s">${star(x, y, r, c)}</g>`;
  const sparkles = pose === "pop"
    ? tw(0, 334, 40, 13, "#ffffff") + tw(1, 650, 112, 15, "#ffe9a8") + tw(2, 668, 300, 9, "#ffffff")
    : pose === "peek" ? tw(0, 340, 50, 10, "#ffffff") + tw(2, 544, 20, 7, C.teal) : "";
  const head = `<g transform="translate(0 ${dy})">
      <g class="halo">${halo(0)}</g>${backHair()}${body()}${face()}${blush()}${eyes}${mouth(pose === "pop" ? "open" : pose === "duck" ? "o" : "smile")}${horn()}${frontHair()}
    </g>`;
  // Both wings hinge behind her shoulders, below the hair, and tilt up and out from there; what would
  // hang below the window edge is hidden behind the window.
  const wings = `<g transform="translate(0 ${dy})"><g class="wing-a">${angelWing()}</g><g class="wing-b">${batWing()}</g></g>`;
  const hands = pose === "pop" ? fist(318, -1, C.ribbon) : fist(318, -1, C.ribbon) + fist(570, 1, C.collar);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 420" width="820" height="420" class="${pose}">
  <style>${MOTION}</style>
  <defs>
    <linearGradient id="irisL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f8aa0"/><stop offset="0.55" stop-color="#3fbfd0"/><stop offset="1" stop-color="#8fe3ea"/></linearGradient>
    <linearGradient id="irisR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a32a0"/><stop offset="0.55" stop-color="#9a6ad6"/><stop offset="1" stop-color="#d0b4f4"/></linearGradient>
    <filter id="glow" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="7"/></filter>
    <clipPath id="above"><rect x="0" y="0" width="820" height="${EDGE}"/></clipPath>
    <clipPath id="tealSide"><rect x="0" y="0" width="470" height="520"/></clipPath>
    <clipPath id="purpleSide"><rect x="470" y="0" width="470" height="520"/></clipPath>
  </defs>
  <g stroke-linejoin="round" stroke-linecap="round">
    <g clip-path="url(#above)">${wings}${head}${pose === "pop" ? `<g class="vsign">${peace()}</g>` : ""}<g transform="translate(0 ${dy})">${sparkles}</g></g>
    ${hands}
  </g>
</svg>`;
}

const out = `${import.meta.dir}/../../src/assets/hero`;
for (const p of ["peek", "duck", "pop"] as const) await Bun.write(`${out}/${p}.svg`, svg(p));
