import { useEffect, useMemo, useRef, useState } from "react";
import { PixelMascot, poseHeight, type Pose } from "@/components/pixel-scene";
import { Cloud } from "@/components/heaven-sky";
import { cn } from "@/lib/utils";
import ascendImg from "@/assets/hero/ascend.webp";
import ascendImg2x from "@/assets/hero/ascend@2x.webp";

// Heaven and Hell: the landing page is a descent. The hero is a bright sky, the sky warms into a
// pixel sunset at the horizon (Horizon), and under it lies the FreeBSD underworld, where builds
// are forged: a dark ember gradient with sparks rising through it (Embers) and a lava floor
// (LavaFloor). The closing card rises back up a beam of light (AscendBeam) to a sea of clouds
// (CloudSeaBand, from heaven-sky.tsx). The mascot keeps the reader company down the side (Companion): she waves in
// heaven, takes up Beastie's trident under the horizon, and cheers, wings flapping, on the way back up.
// Everything is pixel art on a whole-pixel grid. With reduced motion nothing moves.

/** A seeded random number generator, so the drawings look the same on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Run = { x: number; y: number; w: number; h?: number; fill: string };

/**
 * Pixel runs as as few paths as keep the paint order: a run joins the last path of its color
 * unless something painted after that path overlaps it. The bands are scaled by fractional
 * amounts, and a crisp-edged rect per run rounds its own width, so neighbouring rects could
 * leave 1px gaps (thin lines of whatever is behind). The pixels of one path, and of paths that
 * share an edge, are covered once and only once, so the bands are solid at any scale.
 */
function runPaths(runs: Run[]) {
  const paths: { fill: string; boxes: Run[]; d: string[] }[] = [];
  const overlaps = (a: Run, b: Run) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + (b.h ?? 1) && b.y < a.y + (a.h ?? 1);
  for (const r of runs) {
    let k = paths.length - 1;
    while (k >= 0 && paths[k].fill !== r.fill) k--;
    const blocked = k < 0 || paths.slice(k + 1).some((p) => p.boxes.some((b) => overlaps(b, r)));
    const path = blocked ? paths[paths.push({ fill: r.fill, boxes: [], d: [] }) - 1] : paths[k];
    path.boxes.push(r);
    path.d.push(`M${r.x} ${r.y}h${r.w}v${r.h ?? 1}h${-r.w}z`);
  }
  return paths.map((p) => ({ fill: p.fill, d: p.d.join("") }));
}
const rects = (paths: ReturnType<typeof runPaths>, key: string) => paths.map((p, i) => <path key={`${key}${i}`} d={p.d} fill={p.fill} />);

// --- Horizon -------------------------------------------------------------------------------

// The drawing is 640 by 64 pixels: banded sunset sky, a striped setting sun between two mountain
// ridges, the horizon line, strata of earth, and the roof of a cave with stalactites hanging down.
//
// The pixel bands (Horizon, LavaFloor) are drawn much wider than they are shown and
// sized by height: the band's height grows with the viewport width up to a cap (8 screen pixels
// per art pixel), and the SVG scales to that height and crops the sides around the centre. So on
// any screen, from a phone to a 5K monitor, the art keeps its proportions and is never squashed
// or cropped from the top. Widths up to 640 art pixels times 8 (5120px) are covered.
const HW = 640;
const HH = 64;
const HORIZON_Y = 30;

function horizonArt() {
  const rand = seeded(11);
  const out: Run[] = [];
  // Sky bands, thinner toward the horizon.
  const bands: [number, number, string][] = [[0, 9, "--dusk-1"], [9, 16, "--dusk-2"], [16, 21, "--dusk-3"], [21, 25, "--dusk-4"], [25, 28, "--dusk-5"], [28, 30, "--dusk-6"]];
  for (const [y0, y1, c] of bands) out.push({ x: 0, y: y0, w: HW, h: y1 - y0, fill: `var(${c})` });
  // A few dithered pixels where two bands meet, so the steps read as pixel art, not stripes.
  for (const [y0] of bands.slice(1)) {
    for (let x = (y0 * 3) % 4; x < HW; x += 4) out.push({ x, y: y0, w: 1, fill: `var(--dusk-${bands.findIndex((b) => b[0] === y0)})` });
  }
  // The sun, setting: a circle cut by the horizon, its lower half striped.
  const cx = HW / 2;
  const r = 17;
  for (let y = HORIZON_Y - r; y < HORIZON_Y; y++) {
    const dy = HORIZON_Y - y - 0.5;
    const half = Math.floor(Math.sqrt(r * r - dy * dy));
    const t = (y - (HORIZON_Y - r)) / r;
    if (y > HORIZON_Y - 10 && (HORIZON_Y - y) % 3 === 1) continue;
    out.push({ x: cx - half, y, w: half * 2, fill: t < 0.35 ? "var(--sun-1)" : t < 0.7 ? "var(--sun-2)" : "var(--sun-3)" });
  }
  // Thin clouds across the sun.
  // Thin clouds, placed from the centre outward: [offset from the sun, y, width].
  const clouds: [number, number, number][] = [
    [-28, 18, 22], [8, 21, 30], [-90, 11, 26], [66, 13, 24],
    [-150, 15, 20], [128, 9, 28], [-205, 8, 30], [190, 17, 22], [-262, 19, 24], [250, 12, 26], [-300, 10, 18], [292, 20, 20],
  ];
  for (const [dx, y, w] of clouds) {
    const x = cx + dx;
    out.push({ x, y, w, fill: "var(--dusk-cloud)" }, { x: x + Math.round(w / 4), y: y - 1, w: Math.round(w * 0.4), fill: "var(--dusk-cloud)" });
  }
  // Mountain ridges on both sides, leaving the sun clear.
  let h = 4;
  for (let x = 0; x < HW; x++) {
    const nearSun = Math.abs(x - cx) < r + 8;
    const target = nearSun ? 0 : 3 + Math.floor(rand() * 7);
    h += Math.sign(target - h);
    if (h > 0) out.push({ x, y: HORIZON_Y - h, w: 1, h, fill: "var(--ridge)" });
  }
  // Earth: four strata with jagged tops.
  const strata: [number, string][] = [[HORIZON_Y + 1, "--earth-1"], [HORIZON_Y + 5, "--earth-2"], [HORIZON_Y + 9, "--earth-3"], [HORIZON_Y + 13, "--earth-4"]];
  strata.forEach(([top, c], i) => {
    const bottom = i < strata.length - 1 ? strata[i + 1][0] + 2 : HORIZON_Y + 18;
    for (let x = 0; x < HW; x += 2) {
      const y = top + Math.floor(rand() * 2);
      out.push({ x, y, w: 2, h: bottom - y, fill: `var(${c})` });
    }
  });
  // The cave below, and stalactites hanging from its roof, some dripping embers.
  const roof = HORIZON_Y + 18;
  out.push({ x: 0, y: roof, w: HW, h: HH - roof, fill: "var(--cave)" });
  for (let x = 0; x < HW; ) {
    const w = 3 + Math.floor(rand() * 5);
    const len = 2 + Math.floor(rand() * (rand() < 0.3 ? 13 : 6));
    for (let k = 0; k < len; k++) {
      const shrink = Math.floor((k / len) * (w / 2 + 0.5));
      const ww = w - shrink * 2;
      if (ww <= 0) break;
      out.push({ x: x + shrink, y: roof + k, w: ww, fill: k < len / 2 ? "var(--earth-4)" : "var(--earth-5)" });
    }
    if (len > 8 && rand() < 0.7) out.push({ x: x + Math.floor(w / 2), y: roof + len + 1, w: 1, fill: "var(--ember)" });
    x += w + Math.floor(rand() * 9);
  }
  return out;
}

const HORIZON = runPaths(horizonArt());

/** Where the sky meets the underworld, at the bottom of the heaven sections. */
export function Horizon() {
  return (
    <div className="relative h-[clamp(280px,26.667vw,512px)] w-full" aria-hidden="true">
      <svg viewBox={`0 0 ${HW} ${HH}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" shapeRendering="crispEdges">
        {rects(HORIZON, "h")}
        <rect id="horizon-line" x="0" y={HORIZON_Y} width={HW} height="1" fill="var(--horizon-glow)" />
      </svg>
      <div className="horizon-glow absolute inset-x-0 h-1/4" style={{ top: `${(HORIZON_Y / HH) * 100}%` }} />
    </div>
  );
}

// --- Underworld ----------------------------------------------------------------------------

const EMBER_COLORS = ["#ffd27a", "#ffb347", "#ff8a3d", "#ff5a2e", "#e0313f"];

/**
 * Sparks rising through the underworld, drawn on a canvas that sticks to the screen while the
 * underworld scrolls by. Square sparks on a 3px grid. It runs only while on screen and while
 * the tab is visible; with reduced motion it draws one still frame.
 */
export function Embers() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduced = reducedMotion();
    const P = 3;
    const rand = seeded(23);
    type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; phase: number };
    let w = 0;
    let h = 0;
    let sparks: Spark[] = [];
    const spawn = (anywhere: boolean): Spark => ({
      x: rand() * w,
      y: anywhere ? rand() * h : h + rand() * 40,
      vx: (rand() - 0.5) * 0.25,
      vy: 0.35 + rand() * 0.9,
      life: anywhere ? Math.floor(rand() * 200) : 0,
      max: 240 + rand() * 420,
      size: rand() < 0.18 ? P * 2 : P,
      color: EMBER_COLORS[Math.floor(rand() * EMBER_COLORS.length)],
      phase: rand() * Math.PI * 2,
    });
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sparks = Array.from({ length: Math.round(Math.min(110, w / 14)) }, () => spawn(true));
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const s of sparks) {
        const fade = Math.sin((Math.PI * s.life) / s.max);
        // Brighter low down, near the fire.
        ctx.globalAlpha = Math.max(0, fade) * (0.35 + 0.65 * Math.min(1, s.y / h));
        ctx.fillStyle = s.color;
        const x = Math.round((s.x + Math.sin(s.phase + s.life / 34) * 8) / P) * P;
        const y = Math.round(s.y / P) * P;
        ctx.fillRect(x, y, s.size, s.size);
      }
      ctx.globalAlpha = 1;
    };
    const step = () => {
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.x += s.vx;
        s.y -= s.vy;
        s.life++;
        if (s.life > s.max || s.y < -8) sparks[i] = spawn(false);
      }
    };
    let raf = 0;
    let visible = false;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      // About 30 frames a second is plenty for pixel sparks.
      if (t - last < 30) return;
      last = t;
      step();
      draw();
    };
    const sync = () => {
      const run = visible && !document.hidden && !reduced;
      if (run && !raf) raf = requestAnimationFrame(loop);
      if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    resize();
    draw();
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    io.observe(canvas);
    const onResize = () => {
      resize();
      draw();
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return <canvas ref={ref} className="block size-full" aria-hidden="true" />;
}

// The lava floor: 640 by 16 pixels, shown like the horizon (sized by height, sides cropped). A glowing surface line over bands of molten rock, hottest at
// the top, with bright seams, dark crust rafts floating on it, and bubbles.
const LW = 640;
const LH = 16;
function lavaArt() {
  const rand = seeded(5);
  const out: Run[] = [];
  let top = 4;
  for (let x = 0; x < LW; x += 2) {
    top = Math.max(2, Math.min(6, top + Math.round((rand() - 0.5) * 2)));
    out.push({ x, y: top, w: 2, fill: "var(--lava-3)" });
    out.push({ x, y: top + 1, w: 2, h: 2, fill: "var(--lava-2)" });
    out.push({ x, y: top + 3, w: 2, h: 3, fill: "var(--lava-1)" });
    out.push({ x, y: top + 6, w: 2, h: LH - top - 6, fill: "var(--lava-0)" });
  }
  // Bright seams in the molten rock.
  for (let i = 0; i < 30; i++) {
    const x = Math.floor(rand() * LW);
    const y = 8 + Math.floor(rand() * 7);
    out.push({ x, y, w: 2 + Math.floor(rand() * 8), fill: rand() < 0.6 ? "var(--lava-1)" : "var(--lava-2)" });
  }
  // Crust rafts on the surface.
  for (let x = 6; x < LW; x += 18 + Math.floor(rand() * 26)) {
    const w = 4 + Math.floor(rand() * 8);
    out.push({ x, y: 5, w, fill: "var(--lava-crust)" }, { x: x + 1, y: 4, w: w - 2, fill: "var(--lava-crust)" });
  }
  return out;
}
const LAVA = runPaths(lavaArt());
const BUBBLES = Array.from({ length: 18 }, (_, i) => ({ x: 14 + i * 36 + ((i * 7) % 11), delay: (i % 7) * 0.7 }));

/** The bottom of the underworld. Bubbles pop on its surface. */
export function LavaFloor({ className }: { className?: string }) {
  return (
    <div className={cn("relative h-[clamp(80px,6.667vw,128px)] w-full", className)} aria-hidden="true">
      <div className="lava-glow absolute inset-x-0 -top-40 h-48" />
      <svg viewBox={`0 0 ${LW} ${LH}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" shapeRendering="crispEdges">
        {rects(LAVA, "l")}
        {BUBBLES.map((b) => (
          <g key={b.x} className="lava-bubble" style={{ animationDelay: `${b.delay}s`, transformOrigin: `${b.x + 1}px 4px` }}>
            <rect x={b.x} y={2} width={2} height={2} fill="var(--lava-3)" />
            <rect x={b.x - 1} y={1} width={1} height={1} fill="var(--lava-2)" />
            <rect x={b.x + 2} y={0} width={1} height={1} fill="var(--lava-2)" />
          </g>
        ))}
      </svg>
    </div>
  );
}

// --- Ascent --------------------------------------------------------------------------------

// Sparkles rising up the beam: x in percent of its width, delay and duration in seconds.
const MOTES: [number, number, number][] = [[18, 0, 3.4], [42, 1.1, 2.8], [66, 0.5, 3.8], [80, 2.2, 3.1], [30, 2.9, 4.2], [55, 1.7, 3.3], [10, 3.6, 3.9], [90, 0.9, 4.4]];

/** The beam's light as pixel art: an ellipse of square blocks, quantized into four turquoise tones
    (core to rim, with a one-block checker dither where two tones meet), 6px blocks like the motes
    and the bigger pixel clouds. Sized to its parent beam box; crisp, no blur (theme.css, .beam-t1 to
    .beam-t4, light and dark). */
const BEAM_PX = 6;
function PixelBeam() {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 384, h: 330 });
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    const measure = () => setSize({ w: box.clientWidth, h: box.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  const cols = Math.max(1, Math.ceil(size.w / BEAM_PX));
  const rows = Math.max(1, Math.ceil(size.h / BEAM_PX));
  const runs = useMemo(() => {
    // Where the old soft gradient faded out: 76% of a 48% x 62% ellipse centred at 50% 58%.
    const rx = size.w * 0.365;
    const ry = size.h * 0.47;
    const edges = [0.38, 0.64, 0.86, 1]; // tone 4 (core) inside the first, tone 1 (rim) inside the last
    const out: { x: number; y: number; w: number; t: number }[] = [];
    for (let r = 0; r < rows; r++) {
      let start = -1;
      let tone = 0;
      const flush = (end: number) => {
        if (start >= 0) out.push({ x: start, y: r, w: end - start, t: tone });
        start = -1;
      };
      for (let c = 0; c < cols; c++) {
        const dx = ((c + 0.5) * BEAM_PX - size.w / 2) / rx;
        const dy = ((r + 0.5) * BEAM_PX - size.h * 0.58) / ry;
        const d = Math.hypot(dx, dy);
        let band = edges.findIndex((e) => d < e);
        if (band >= 0 && band < edges.length - 1 && edges[band] - d < 0.045 && (c + r) % 2 === 0) band += 1;
        const t = band < 0 ? 0 : 4 - band;
        if (t !== tone || t === 0) {
          flush(c);
          tone = t;
          if (t) start = c;
        }
      }
      flush(cols);
    }
    return out;
  }, [cols, rows, size.w, size.h]);
  return (
    <svg ref={ref} className="absolute left-0 top-0" width={cols * BEAM_PX} height={rows * BEAM_PX} viewBox={`0 0 ${cols} ${rows}`} shapeRendering="crispEdges" aria-hidden="true">
      {runs.map((q) => (
        <rect key={`${q.y}-${q.x}`} x={q.x} y={q.y} width={q.w} height={1} className={`beam-t${q.t}`} />
      ))}
    </svg>
  );
}

/** The closing card's beam of light, with the mascot rising up it on a cloud, waving, halo on and
    wings out (the full-body illustration in src/assets/hero/ascend.webp).
    It rises with the scroll as the beam comes up the screen, and is at the top once the beam is
    in full view. With reduced motion it's there already. */
export function AscendBeam() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // 1 when the beam's bottom is at the screen's bottom, 0 once all of it is a quarter up.
      const left = Math.min(1, Math.max(0, (box.bottom - vh * 0.75) / (vh * 0.25 + box.height * 0.5)));
      el.style.setProperty("--rise", left.toFixed(3));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <div ref={ref} className="relative mx-auto flex h-[clamp(12.5rem,30svh,17.5rem)] w-full max-w-2xl items-end justify-center md:h-[clamp(15.5rem,36svh,21.5rem)]" aria-hidden="true">
      <div className="ascend-beam pointer-events-none absolute -inset-y-[12%] left-1/2 w-72 -translate-x-1/2 sm:w-96">
        <PixelBeam />
        {MOTES.map(([x, delay, dur]) => (
          <span key={x} className="ascend-mote absolute bottom-[18%] size-[6px] bg-brand-turquoise" style={{ left: `${x}%`, animationDelay: `${delay}s`, animationDuration: `${dur}s` }} />
        ))}
      </div>
      <div className="ascend-rise relative z-10 flex justify-center">
        <div className="ascend-float">
          <img src={ascendImg} srcSet={`${ascendImg} 1x, ${ascendImg2x} 2x`} alt="" width={409} height={432} draggable={false} className="ascend-girl h-[clamp(11.5rem,28svh,16.5rem)] w-auto select-none md:h-[clamp(14.5rem,34svh,20rem)]" />
        </div>
      </div>
    </div>
  );
}

/** The top of the closing card, where the underworld's red fades into heaven's sky. It shrinks
    (scaleY from the top) as the card comes up the screen, from tall as the card appears to gone
    once it's up under the header, so the card is all heaven. With reduced motion it stays short. */
export function AscendSeam() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const section = el?.parentElement;
    if (!el || !section || reducedMotion()) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 56;
      const left = Math.min(1, Math.max(0, (section.getBoundingClientRect().top - header) / Math.max(1, window.innerHeight * 0.8 - header)));
      el.style.setProperty("--seam", left.toFixed(3));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
  return <div ref={ref} className="ascend-seam pointer-events-none absolute inset-x-0 top-0" aria-hidden="true" />;
}

/** Pillars of light rising from the closing card's cloud sea: solid rectangles in
    turquoise, violet and pink, half-transparent at the base and fading to nothing at the top.
    They sway left and right, each on its own slow path (theme.css). Still with reduced
    motion. Behind the copy, the mascot
    and the beam. They sit in the lower half of the card and fade out below the
    headline, a little shorter still in the text column. */
const PILLARS: { x: string; w: string; h: string; c: "teal" | "violet" | "pink"; d: string; dur: string; sway: string }[] = [
  { x: "2.5%", w: "clamp(20px, 1.4vw, 52px)", h: "42%", c: "violet", d: "-4s", dur: "18s", sway: "clamp(10px, 1vw, 24px)" },
  { x: "7.5%", w: "clamp(28px, 2.2vw, 72px)", h: "52%", c: "teal", d: "-11s", dur: "13.5s", sway: "clamp(22px, 2.4vw, 52px)" },
  { x: "13%", w: "clamp(18px, 1.2vw, 44px)", h: "38%", c: "pink", d: "-2s", dur: "20s", sway: "clamp(14px, 1.5vw, 36px)" },
  { x: "19%", w: "clamp(24px, 1.6vw, 56px)", h: "34%", c: "teal", d: "-8.5s", dur: "9s", sway: "clamp(18px, 2vw, 44px)" },
  { x: "28%", w: "clamp(18px, 1.2vw, 44px)", h: "30%", c: "violet", d: "-15s", dur: "16s", sway: "clamp(12px, 1.3vw, 30px)" },
  { x: "40%", w: "clamp(22px, 1.4vw, 48px)", h: "36%", c: "pink", d: "-1s", dur: "11.5s", sway: "clamp(20px, 2.2vw, 48px)" },
  { x: "48%", w: "clamp(26px, 2vw, 64px)", h: "48%", c: "teal", d: "-7s", dur: "19s", sway: "clamp(16px, 1.8vw, 40px)" },
  { x: "55%", w: "clamp(36px, 2.8vw, 88px)", h: "54%", c: "violet", d: "-12.5s", dur: "8.5s", sway: "clamp(28px, 3vw, 64px)" },
  { x: "62%", w: "clamp(22px, 1.6vw, 56px)", h: "44%", c: "pink", d: "-3.5s", dur: "14s", sway: "clamp(14px, 1.6vw, 38px)" },
  { x: "68%", w: "clamp(28px, 2.2vw, 72px)", h: "53%", c: "teal", d: "-17s", dur: "17s", sway: "clamp(24px, 2.6vw, 56px)" },
  { x: "75%", w: "clamp(18px, 1.2vw, 44px)", h: "40%", c: "violet", d: "-6s", dur: "10.5s", sway: "clamp(12px, 1.4vw, 32px)" },
  { x: "80%", w: "clamp(36px, 2.8vw, 88px)", h: "55%", c: "pink", d: "-9s", dur: "15s", sway: "clamp(26px, 2.8vw, 60px)" },
  { x: "87%", w: "clamp(24px, 1.8vw, 60px)", h: "47%", c: "teal", d: "-0.5s", dur: "12s", sway: "clamp(16px, 1.7vw, 40px)" },
  { x: "92.5%", w: "clamp(18px, 1.2vw, 44px)", h: "35%", c: "violet", d: "-13s", dur: "8s", sway: "clamp(10px, 1.1vw, 26px)" },
  { x: "96.5%", w: "clamp(26px, 2vw, 64px)", h: "45%", c: "pink", d: "-5s", dur: "18.5s", sway: "clamp(14px, 1.5vw, 34px)" },
];

export function AscendPillars() {
  return (
    <div className="ascend-pillars pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {PILLARS.map((p) => (
        <span
          key={p.x}
          className={`pillar pillar-${p.c}`}
          style={{ left: p.x, width: p.w, height: p.h, animationDelay: p.d, animationDuration: p.dur, ["--sway" as string]: p.sway }}
        />
      ))}
    </div>
  );
}


// --- Heaven --------------------------------------------------------------------------------

/** Pixel cumulus clouds floating in the margins of the heaven sections (components/heaven-sky.tsx). */
export function SkyPuffs({ items }: { items: { x: string; y: string; s: number; kind?: 0 | 1; delay?: number }[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {items.map((c, i) => (
        <Cloud key={i} shape={c.kind === 1 ? 8 : [9, 4, 3][i % 3]} cols={c.kind === 1 ? 18 : 26} px={c.s} className="sky-puff absolute" style={{ left: c.x, top: c.y, animationDelay: `${c.delay ?? 0}s` }} />
      ))}
    </div>
  );
}

// --- Companion -----------------------------------------------------------------------------

export type Realm = "heaven" | "hell" | "ascend";
/** Whether CSS moves her down the gauge itself, from the scroll position (theme.css, .companion-ride). */
const rideInCss = typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()");
const REALM_POSE: Record<Realm, Pose> = { heaven: "wave", hell: "trident", ascend: "angel" };
const REALM_LABEL: Record<Realm, string> = { heaven: "Heaven", hell: "Underworld", ascend: "Ascending" };

/** The realm at a height on the screen: under the horizon is the underworld, from the closing card down it rises again. */
function realmAt(y: number): Realm {
  const horizon = document.getElementById("horizon-line")?.getBoundingClientRect().top ?? Infinity;
  const ascend = document.getElementById("ascend")?.getBoundingClientRect().top ?? Infinity;
  if (y >= ascend) return "ascend";
  if (y >= horizon) return "hell";
  return "heaven";
}

/** Whether a height on the screen is over the underworld: from the horizon down to the closing card, which is heaven again.
    The underworld ends a little early (40px), so the header is heaven's again as the card comes up under it. */
function darkAt(y: number) {
  const horizon = document.getElementById("horizon-line")?.getBoundingClientRect().top ?? Infinity;
  const end = (document.getElementById("ascend")?.getBoundingClientRect().top ?? -Infinity) - 40;
  return y >= horizon && y < end;
}

/**
 * The mascot down the side of the page. On a wide screen it rides a depth gauge in the right
 * margin, its place on the gauge the reader's place on the page, with ticks where the horizon
 * and the closing card are. On a smaller one it waits in the corner. She waves in heaven, takes up
 * a trident when she passes the horizon, and cheers on the way back up. The sticky header turns to the
 * underworld's colors while it is over the underworld.
 */
export function Companion() {
  const rail = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ p: number; realm: Realm; ticks: [number, number]; away: boolean }>({ p: 0, realm: "heaven", ticks: [0.5, 0.9], away: false });
  useEffect(() => {
    let frame = 0;
    const header = document.querySelector("header.sticky");
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      const box = rail.current?.getBoundingClientRect();
      const onRail = !!box && box.height > 0;
      const y = onRail ? box.top + p * box.height : window.innerHeight - 48;
      const realm = realmAt(y);
      // Where on the gauge the mascot crosses an element's top: solve top - scrollY = railTop + (scrollY / max) * railHeight.
      const tick = (id: string) => {
        const el = document.getElementById(id);
        if (!el || !box || !onRail || max <= 0) return 0;
        const abs = el.getBoundingClientRect().top + window.scrollY;
        return Math.min(1, Math.max(0, (abs - box.top) / (max + box.height)));
      };
      const ticks: [number, number] = [tick("horizon-line"), tick("ascend")];
      header?.classList.toggle("hell-vars", darkAt(28));
      // In the corner, it steps aside for the footer's links.
      const away = !onRail && (document.querySelector("footer")?.getBoundingClientRect().top ?? Infinity) < window.innerHeight;
      // When CSS moves her, her place needn't render: only the realm and the ticks do.
      const at = rideInCss ? 0 : p;
      setState((s) => (s.p === at && s.realm === realm && s.away === away && s.ticks[0] === ticks[0] && s.ticks[1] === ticks[1] ? s : { p: at, realm, ticks, away }));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    // The sections below the hero render a moment later and move the ticks.
    const late = window.setTimeout(update, 600);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.clearTimeout(late);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
  const { p, realm, ticks, away } = state;
  const pose = REALM_POSE[realm];
  const mascot = (scale: number) => (
    <div key={realm} className="companion-swap relative">
      <PixelMascot pose={pose} className="w-auto drop-shadow-[0_0_10px_var(--companion-glow)]" style={{ height: poseHeight(pose) * scale }} />
    </div>
  );
  return (
    <div className="companion pointer-events-none" data-realm={realm} aria-hidden="true">
      {/* The gauge, in the right margin of a wide screen. */}
      <div className="fixed inset-y-[16vh] right-6 z-30 hidden w-24 min-[1400px]:block">
        <div ref={rail} className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2">
          <div className="companion-rail absolute inset-0" style={{ ["--t1" as string]: `${ticks[0] * 100}%`, ["--t2" as string]: `${ticks[1] * 100}%` }} />
          {ticks.map((t, i) => <span key={i} className="absolute left-1/2 size-[5px] -translate-x-1/2 -translate-y-1/2 bg-current opacity-70" style={{ top: `${t * 100}%`, color: i ? "var(--brand-turquoise)" : "#ff8a3d" }} />)}
          <span className="absolute -top-5 left-1/2 -translate-x-1/2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Sky</span>
          <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Core</span>
        </div>
        <div className="companion-ride absolute left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ top: `${p * 100}%` }}>
          {mascot(1)}
          <span className="companion-label mt-1.5 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest">{REALM_LABEL[realm]}</span>
        </div>
      </div>
      {/* In the corner on a smaller screen. */}
      <div className={cn("fixed right-3 bottom-3 z-30 hidden transition-opacity duration-300 sm:max-[1399px]:block", away && "opacity-0")}>{mascot(1)}</div>
    </div>
  );
}
