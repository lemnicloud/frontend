import { useEffect, useRef, useState } from "react";

// The heaven sky behind the landing hero: a sea of pixel clouds filling the lower part of the
// hero from edge to edge, in four rows from back to front, with a few small wisps and puffs
// drifting high above. Back rows are smaller-pixelled and paler lavender, front rows bigger and
// whiter; the front row melts into the page. On scroll each row moves at its own rate
// (parallax), the front ones fastest.
//
// Every cloud mass in the sea is its own: a seeded walk lays masses of varied width along each
// row, on an uneven baseline, overlapping by varied amounts; each mass gets its own number and
// size of round lobes (bigger toward its middle), and some carry small bumps on top. The walk
// runs across the whole width, so nothing repeats, even 3840px wide, and it is the same on
// every visit. Masses are sampled onto a coarse pixel grid, so edges step like a 16-bit game
// cloud while silhouettes stay round. Matte, close tones, no shine: a body and a gentle
// lavender band along the underside of each lobe. The tones are --cl-* and --sea-* in theme.css, for light
// and dark.
//
// Pixels grow with the screen width (within limits). With reduced motion nothing drifts and
// there is no parallax. Drifting pauses while the sky is off screen or the tab is hidden.

type Lobe = [cx: number, cy: number, r: number];
/** A cloud: its lobes and the flat base they sit on, in local units. */
type Shape = { lobes: Lobe[]; base: number };

// Ten cloud shapes, each its own: wisps, small and medium puffs, and big cumulus.
export const CLOUD_SHAPES: Shape[] = [
  /* 0 wisp */ { lobes: [[10, 14, 6], [22, 10, 9], [36, 12, 7], [48, 15, 5]], base: 18 },
  /* 1 wisp */ { lobes: [[8, 12, 5], [18, 9, 7], [30, 8, 8], [42, 11, 6], [54, 13, 4]], base: 15 },
  /* 2 small puff */ { lobes: [[12, 20, 9], [26, 14, 13], [40, 19, 9]], base: 26 },
  /* 3 medium */ { lobes: [[14, 30, 12], [32, 20, 18], [54, 24, 16], [72, 31, 10]], base: 40 },
  /* 4 medium, taller */ { lobes: [[14, 34, 13], [34, 22, 19], [50, 14, 14], [64, 28, 15], [80, 36, 9]], base: 44 },
  /* 5 big cumulus */ { lobes: [[16, 58, 16], [40, 44, 24], [66, 28, 26], [94, 36, 24], [116, 50, 18], [136, 60, 12], [54, 56, 20], [86, 56, 22]], base: 70 },
  /* 6 big, flat-topped */ { lobes: [[18, 48, 15], [42, 36, 22], [72, 32, 26], [104, 30, 24], [132, 40, 20], [154, 50, 13]], base: 60 },
  /* 7 big, towering */ { lobes: [[20, 70, 18], [44, 56, 24], [60, 30, 22], [78, 18, 18], [96, 36, 24], [118, 58, 22], [138, 70, 14]], base: 82 },
  /* 8 tiny puff */ { lobes: [[8, 12, 6], [18, 8, 9], [28, 12, 6]], base: 16 },
  /* 9 medium, long */ { lobes: [[12, 26, 10], [28, 18, 15], [46, 16, 16], [64, 22, 13], [80, 28, 8]], base: 34 },
];

function bounds(shape: Shape) {
  const left = Math.min(...shape.lobes.map(([x, , r]) => x - r));
  const right = Math.max(...shape.lobes.map(([x, , r]) => x + r));
  const top = Math.min(...shape.lobes.map(([, y, r]) => y - r));
  return { left, top, w: right - left, h: shape.base - top };
}

type Tone = "body" | "shade" | "deep";
const TONE_FILL: Record<Tone, string> = { body: "var(--cl-body)", shade: "var(--cl-shade)", deep: "var(--cl-deep)" };
type Run = { x: number; y: number; w: number; tone: Tone };

const inCircle = (x: number, y: number, [cx, cy, r]: Lobe) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

/** Samples a cloud shape onto a grid `cols` pixels wide and shades it, as horizontal runs. */
function rasterize(shape: Shape, cols: number) {
  const b = bounds(shape);
  const u = b.w / cols;
  const rows = Math.round(b.h / u);
  const ends = [shape.lobes[0], shape.lobes[shape.lobes.length - 1]];
  const footTop = shape.base - Math.min(ends[0][2], ends[1][2]) * 1.2;
  const at = (i: number, j: number) => [b.left + (i + 0.5) * u, b.top + (j + 0.5) * u] as const;
  const inside = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= cols || j >= rows) return false;
    const [x, y] = at(i, j);
    // The lobes, and a flat foot between the end lobes so the base has no dips.
    return shape.lobes.some((l) => inCircle(x, y, l)) || (y >= footTop && x >= ends[0][0] && x <= ends[1][0]);
  };
  const runs: Run[] = [];
  for (let j = 0; j < rows; j++) {
    let run: Run | null = null;
    for (let i = 0; i <= cols; i++) {
      let tone: Tone | null = null;
      if (i < cols && inside(i, j)) {
        const [x, y] = at(i, j);
        if (!inside(i, j + 1)) tone = "deep";
        // The underside of each lobe, so the shading follows the billows.
        else if (shape.lobes.some(([cx, cy, r]) => inCircle(x, y, [cx + r * 0.1, cy + r * 0.85, r * 0.78]))) tone = "shade";
        else tone = "body";
      }
      if (run && run.tone === tone) run.w++;
      else {
        if (run) runs.push(run);
        run = tone ? { x: i, y: j, w: 1, tone } : null;
      }
    }
  }
  return { cols, rows, runs };
}

const rasterCache = new Map<string, ReturnType<typeof rasterize>>();

/** One pixel-art cloud, `cols` pixels wide, each pixel `px` screen pixels. */
export function Cloud({ shape, cols, px, className, style }: { shape: number; cols: number; px: number; className?: string; style?: React.CSSProperties }) {
  const key = `${shape}:${cols}`;
  let r = rasterCache.get(key);
  if (!r) rasterCache.set(key, (r = rasterize(CLOUD_SHAPES[shape % CLOUD_SHAPES.length], cols)));
  return (
    <svg viewBox={`0 0 ${r.cols} ${r.rows}`} width={r.cols * px} height={r.rows * px} className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
      {r.runs.map((run, i) => <rect key={i} x={run.x} y={run.y} width={run.w} height={1} fill={TONE_FILL[run.tone]} />)}
    </svg>
  );
}

// --- The hero sky ---------------------------------------------------------------------------

type Layer = {
  name: "far" | "mid";
  /** Pixel size in screen pixels at 1440 wide. */
  px: number;
  /** Seconds for one crossing. */
  drift: number;
  /** How far the layer lags the page on scroll: 0 moves with the page, 1 stays put. */
  lag: number;
  /** Each cloud: its shape, width in pixels, and place (x and y in percent; y is its top). */
  clouds: { shape: number; cols: number; x: number; y: number }[];
};

// Small clouds high in the sky, above the sea. The headline, intro and button sit between about
// 30% and 72% down, so the mid puffs pass above them; only the faint far ones cross behind.
const LAYERS: Layer[] = [
  {
    name: "far",
    px: 3,
    drift: 300,
    lag: 0.55,
    clouds: [
      { shape: 0, cols: 20, x: 7, y: 15 },
      { shape: 1, cols: 22, x: 57, y: 8 },
      { shape: 2, cols: 16, x: 31, y: 24 },
      { shape: 8, cols: 12, x: 82, y: 27 },
    ],
  },
  {
    name: "mid",
    px: 5,
    drift: 190,
    lag: 0.35,
    clouds: [
      { shape: 4, cols: 26, x: 42, y: 11 },
      { shape: 9, cols: 28, x: 86, y: 15 },
      { shape: 3, cols: 24, x: 2, y: 19 },
    ],
  },
];

// --- The cloud sea -------------------------------------------------------------------------

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

type SeaRow = {
  seed: number;
  /** Pixel size in screen pixels at 1440 wide. */
  px: number;
  /** Height of the row's baseline above the bottom, and its masses' mean width, in units of u. */
  base: number;
  width: number;
  lag: number;
};

// Back to front. u is the hero's height, capped at three quarters of its width so phones get
// a lower sea.
const SEA: SeaRow[] = [
  { seed: 11, px: 3, base: 0.36, width: 0.17, lag: 0.3 },
  { seed: 23, px: 4, base: 0.26, width: 0.21, lag: 0.22 },
  { seed: 37, px: 5, base: 0.16, width: 0.26, lag: 0.14 },
  { seed: 53, px: 6, base: 0.06, width: 0.32, lag: 0.06 },
];

/** Lays out one row's masses as lobes, in screen pixels. */
function seaLobes(row: SeaRow, w: number, h: number, u: number): Lobe[] {
  const rand = seeded(row.seed);
  const lobes: Lobe[] = [];
  const floor = h - row.base * u;
  const mean = row.width * u;
  let x = -mean * (0.3 + rand() * 0.4);
  while (x < w + mean * 0.2) {
    // A mass: narrow or wide, on a baseline that wanders a little.
    const mw = mean * (0.5 + rand() * 1.15);
    const foot = floor + (rand() - 0.5) * 0.04 * u;
    const n = Math.max(2, Math.round(mw / (mean * 0.3)) + Math.floor(rand() * 3) - 1);
    let biggest: Lobe | null = null;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      // Big enough that neighbouring lobes always touch, so the silhouette never breaks.
      const r = (mw / n) * (0.75 + rand() * 0.4) * (0.85 + 0.55 * Math.sin(Math.PI * t));
      const cx = x + mw * t + (rand() - 0.5) * (mw / n) * 0.35;
      const cy = foot - r * (0.1 + rand() * 0.4);
      const lobe: Lobe = [cx, cy, r];
      lobes.push(lobe);
      if (!biggest || r > biggest[2]) biggest = lobe;
    }
    // Small bumps on top of some masses.
    if (biggest && rand() < 0.55) {
      const k = 1 + Math.floor(rand() * 2);
      for (let j = 0; j < k; j++) {
        const a = -Math.PI / 2 + (rand() - 0.5) * 1.6;
        const [bx, by, br] = biggest;
        // Set well into the lobe, so the bump grows out of it rather than floating off it.
        lobes.push([bx + Math.cos(a) * br * 0.7, by + Math.sin(a) * br * 0.7, br * (0.32 + rand() * 0.16)]);
      }
    }
    // Overlap the next mass by a varied amount (always some, so there are no gaps).
    x += mw * (0.5 + rand() * 0.35);
  }
  return lobes;
}

/**
 * One row of the sea as pixel runs: a solid band across the full width from the row's ground
 * line to the bottom of the hero, with the lobes billowing up out of it, so the row is one
 * unbroken silhouette. Shade is a band along the undersides that overhang open sky in the
 * notches between puffs; the front row has none, so it fills solidly to the bottom.
 */
function seaRow(row: SeaRow, front: boolean, w: number, h: number, u: number, scale: number) {
  const px = Math.max(2, Math.round(row.px * scale));
  const lobes = seaLobes(row, w, h, u);
  const ground = h - row.base * u - 0.05 * u;
  const cols = Math.ceil(w / px);
  const top = Math.max(0, Math.floor(Math.min(...lobes.map(([, cy, r]) => cy - r)) / px));
  const rows = Math.ceil(h / px);
  // The lobes over each column, so each cell checks only its neighbours.
  const byCol: Lobe[][] = Array.from({ length: cols }, () => []);
  for (const l of lobes) {
    const [cx, , r] = l;
    for (let i = Math.max(0, Math.floor((cx - r) / px)); i <= Math.min(cols - 1, Math.floor((cx + r) / px)); i++) byCol[i].push(l);
  }
  const runs: { x: number; y: number; w: number; tone: "b" | "s" }[] = [];
  for (let j = top; j < rows; j++) {
    const y = (j + 0.5) * px;
    let run: (typeof runs)[number] | null = null;
    for (let i = 0; i <= cols; i++) {
      let tone: "b" | "s" | null = null;
      if (i < cols) {
        const x = (i + 0.5) * px;
        const here = byCol[i];
        if (y >= ground || here.some((l) => inCircle(x, y, l))) {
          // Shade only the true undersides: the lower edge of the silhouette where it overhangs
          // open sky in the notches between puffs. Edges buried inside other puffs stay plain,
          // so there are no stray arcs or specks.
          const below = y + 2.5 * px;
          const seam = !front && below < ground && here.some((l) => y > l[1] && inCircle(x, y, l)) && !here.some((l) => inCircle(x, below, l));
          tone = seam ? "s" : "b";
        }
      }
      if (run && run.tone === tone) run.w++;
      else {
        if (run) runs.push(run);
        run = tone ? { x: i, y: j, w: 1, tone } : null;
      }
    }
  }
  return { px, cols, rows, runs };
}

function CloudSea({ width, height, scale, still }: { width: number; height: number; scale: number; still?: boolean }) {
  const [rows, setRows] = useState<ReturnType<typeof seaRow>[]>([]);
  useEffect(() => {
    if (!width || !height) return;
    const u = Math.min(height, width * 0.75);
    setRows(SEA.map((r, k) => seaRow(r, k === SEA.length - 1, width, height, u, scale)));
  }, [width, height, scale]);
  return (
    <>
      {rows.map((r, k) => (
        <div key={k} className={`${still ? "" : "sky-layer "}sea-${k} absolute inset-0`} style={still ? undefined : { ["--lag" as string]: SEA[k].lag }}>
          <svg viewBox={`0 0 ${r.cols} ${r.rows}`} width={r.cols * r.px} height={r.rows * r.px} className="absolute top-0 left-0" shapeRendering="crispEdges">
            {r.runs.map((run, i) => <rect key={i} x={run.x} y={run.y} width={run.w} height={1} fill={run.tone === "b" ? "var(--sea-b)" : "var(--sea-s)"} />)}
          </svg>
        </div>
      ))}
    </>
  );
}

/**
 * The same sea, its rows still (no parallax), as a band of its own: the bottom of the landing's
 * closing card, where the sky ends in clouds and the front row runs into the footer. Each row is
 * drawn at whole screen pixels, so it is solid at any width.
 */
export function CloudSeaBand({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = Math.min(2.2, Math.max(0.5, (size.w || 1440) / 1440));
  return (
    <div ref={ref} className={`pointer-events-none overflow-hidden ${className ?? ""}`} aria-hidden="true">
      <CloudSea width={size.w} height={size.h} scale={scale} still />
    </div>
  );
}

// A few sparkles by day and stars by night: x%, y%, size in px, delay.
const SPARKLES: [number, number, number, number][] = [
  [17, 14, 6, 0], [31, 6, 4, 1.6], [53, 9, 6, 0.8], [69, 22, 4, 2.4], [92, 8, 6, 1.2], [8, 34, 4, 2],
];
const STARS: [number, number, number, number][] = [
  [3, 5, 3, 0.3], [12, 22, 3, 1.9], [24, 12, 3, 0.9], [38, 3, 3, 2.7], [47, 18, 3, 1.3], [59, 4, 3, 3.3], [63, 31, 3, 0.6],
  [74, 13, 3, 2.2], [86, 4, 3, 1.1], [97, 19, 3, 2.9], [28, 33, 3, 1.5], [91, 36, 3, 0.2],
];

function Sparkle({ x, y, s, delay, className }: { x: number; y: number; s: number; delay: number; className: string }) {
  return (
    <svg viewBox="0 0 3 3" width={s * 1.5} height={s * 1.5} className={`absolute ${className}`} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delay}s` }} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="1" y="0" width="1" height="3" />
      <rect x="0" y="1" width="3" height="1" />
    </svg>
  );
}

export function HeavenSky() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const width = size.w || 1440;
  const scale = Math.min(2.2, Math.max(0.5, width / 1440));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Pixels grow with the width: smaller on phones, larger on big screens.
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    let visible = true;
    let raf = 0;
    const paint = () => {
      raf = 0;
      el.style.setProperty("--sy", String(Math.round(window.scrollY)));
    };
    const onScroll = () => {
      if (visible && !raf) raf = requestAnimationFrame(paint);
    };
    const sync = () => {
      const run = visible && document.visibilityState === "visible";
      el.toggleAttribute("data-paused", !run);
      if (run) onScroll();
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    if (!reduce) window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      io.disconnect();
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <div ref={ref} className="heaven-clouds absolute inset-0 overflow-hidden" aria-hidden="true">
      {SPARKLES.map(([x, y, s, d]) => <Sparkle key={`s${x}`} x={x} y={y} s={s} delay={d} className="sky-sparkle" />)}
      {STARS.map(([x, y, s, d]) => <Sparkle key={`t${x}`} x={x} y={y} s={s} delay={d} className="sky-star" />)}

      {LAYERS.map((layer) => {
        const px = Math.max(2, Math.round(layer.px * scale));
        return (
          <div key={layer.name} className={`sky-layer sky-${layer.name} absolute inset-0`} style={{ ["--lag" as string]: layer.lag }}>
            {layer.clouds.map((c) => (
              <div
                key={c.shape}
                className="sky-lane absolute inset-x-0"
                style={{
                  top: `${c.y}%`,
                  ["--x" as string]: `${c.x}%`,
                  ["--cw" as string]: `${c.cols * px}px`,
                  animationDuration: `${layer.drift}s`,
                  // Start each cloud at its place: the share of the crossing it has already made.
                  animationDelay: `${-layer.drift * ((c.x + 12) / 112)}s`,
                }}
              >
                <Cloud shape={c.shape} cols={c.cols} px={px} className="block" />
              </div>
            ))}
          </div>
        );
      })}

      <CloudSea width={size.w} height={size.h} scale={scale} />
    </div>
  );
}
