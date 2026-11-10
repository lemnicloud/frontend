import { useEffect, useRef, useState } from "react";
import { MascotPixels } from "@/components/pixel-scene";
import { cn } from "@/lib/utils";

// The hero's illustrative deployment, as Heaven and Hell in one picture. A git push leaves a cloud
// in the sky as a glowing packet, drops down a shaft past the horizon (Check out) into the forge,
// where the mascot, in a hard hat and devil horns, hammers it on the anvil (Build). Forged, it
// turns turquoise and rises up a second shaft (Roll out) through the pearly gate, which opens and
// lights the production and dev hosts under the picture (Live). Then it starts again. Drawn on a
// 124 by 84 pixel grid with crisp edges, moving in whole pixels. It runs only while on screen and
// while the tab is visible. With reduced motion it holds the last moment: live, the gate open.

const W = 124;
const H = 84;
const HORIZON = 40;

type Run = { x: number; y: number; w: number; h?: number; fill: string; o?: number };
const rects = (runs: Run[], key: string) => runs.map((r, i) => <rect key={`${key}${i}`} x={r.x} y={r.y} width={r.w} height={r.h ?? 1} fill={r.fill} opacity={r.o} />);

const PUFF: Record<string, string> = { L: "var(--puff-light)", P: "var(--puff)", O: "var(--puff-edge)" };

function map(rows: string[], x0: number, y0: number, colors: Record<string, string>): Run[] {
  const out: Run[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let w = 1;
      while (row[x + w] === c) w++;
      if (colors[c]) out.push({ x: x0 + x, y: y0 + y, w, fill: colors[c] });
      x += w;
    }
  });
  return out;
}

const CLOUD = [
  "......LLLL..............",
  "....LLPPPPLL...LLL......",
  "..LLPPPPPPPPLLLPPPLL....",
  ".LPPPPPPPPPPPPPPPPPPPL..",
  "LPPPPPPPPPPPPPPPPPPPPPL.",
  "PPPPPPPPPPPPPPPPPPPPPPPP",
  ".OOOOOOOOOOOOOOOOOOOOOO.",
];

const FLAME_A = ["...3.....3...", "..323...323..", ".32223.3222..", ".3222232222.3", "1222222222221", "1111111111111"];
const FLAME_B = ["....3...3....", "...323.323...", "..32223222.3.", ".322222222233", "1222222222221", "1111111111111"];
const FLAME: Record<string, string> = { "1": "var(--lava-1)", "2": "var(--lava-2)", "3": "var(--lava-3)" };

// The still parts of the picture.
function scenery(): Run[] {
  const out: Run[] = [];
  // Sky, in bands from the top, warming at the horizon.
  const sky: [number, number, string][] = [[0, 12, "var(--heaven-top)"], [12, 22, "color-mix(in oklab, var(--heaven-top), var(--heaven-mid))"], [22, 30, "var(--heaven-mid)"], [30, 35, "var(--dusk-2)"], [35, 38, "var(--dusk-4)"], [38, HORIZON, "var(--dusk-6)"]];
  for (const [a, b, c] of sky) out.push({ x: 0, y: a, w: W, h: b - a, fill: c });
  // Far clouds.
  out.push(...map(["..LLL...", "LLPPPLL.", "PPPPPPPP"], 44, 6, PUFF), ...map(["..LL..", "LLPPLL"], 64, 16, PUFF));
  // The cloud the push leaves from.
  out.push(...map(CLOUD, 5, 7, PUFF));
  // The pearly gate, on a bank of cloud, with a halo over it.
  out.push({ x: 93, y: 0, w: 11, fill: "var(--brand-turquoise)" }, { x: 92, y: 1, w: 1, fill: "var(--brand-turquoise)" }, { x: 104, y: 1, w: 1, fill: "var(--brand-turquoise)" }, { x: 93, y: 2, w: 11, fill: "var(--brand-turquoise)" });
  out.push({ x: 95, y: 5, w: 7, fill: "var(--puff-light)" }, { x: 92, y: 6, w: 13, fill: "var(--puff-light)" }, { x: 89, y: 7, w: 19, fill: "var(--puff-light)" }, { x: 87, y: 8, w: 23, fill: "var(--puff-light)" });
  out.push({ x: 85, y: 9, w: 27, h: 3, fill: "var(--puff)" }, { x: 85, y: 12, w: 27, fill: "var(--puff-edge)" });
  for (const px of [86, 107]) {
    out.push({ x: px, y: 13, w: 4, h: 23, fill: "var(--puff-light)" }, { x: px + 3, y: 13, w: 1, h: 23, fill: "var(--puff)" });
    out.push({ x: px - 2, y: 36, w: 8, h: 2, fill: "var(--puff-edge)" });
  }
  out.push(...map(["..LLLL......LLLL.....LLL..", "LLPPPPLLLLLLPPPPLLLLLPPPLL", "PPPPPPPPPPPPPPPPPPPPPPPPPP"], 85, 37, PUFF));
  // The horizon, and earth under it, with both shafts cut through.
  out.push({ x: 0, y: HORIZON, w: W, fill: "var(--horizon-glow)" });
  out.push({ x: 0, y: HORIZON + 1, w: W, h: 2, fill: "var(--earth-1)" }, { x: 0, y: HORIZON + 3, w: W, h: 2, fill: "var(--earth-2)" }, { x: 0, y: HORIZON + 5, w: W, h: 2, fill: "var(--earth-3)" });
  out.push({ x: 0, y: HORIZON + 7, w: W, h: H - HORIZON - 7, fill: "var(--cave)" });
  for (const [x, len] of [[6, 3], [28, 5], [41, 2], [53, 4], [74, 6], [88, 3], [112, 5]]) {
    for (let k = 0; k < len; k++) out.push({ x: x + Math.floor(k / 2), y: HORIZON + 7 + k, w: Math.max(1, 4 - k), fill: "var(--earth-3)" });
  }
  for (const sx of [16, 98]) out.push({ x: sx - 1, y: HORIZON + 1, w: 5, h: 6, fill: "var(--earth-4)" });
  // The floor of the forge, with lava in its cracks.
  out.push({ x: 0, y: 79, w: W, h: 5, fill: "var(--earth-4)" }, { x: 0, y: 79, w: W, fill: "var(--earth-3)" });
  for (const [x, w] of [[3, 6], [44, 4], [80, 7], [106, 5]]) out.push({ x, y: 81, w, fill: "var(--lava-1)" }, { x: x + 1, y: 81, w: Math.max(1, w - 3), fill: "var(--lava-2)" });
  // The hearth.
  out.push({ x: 24, y: 76, w: 17, h: 3, fill: "var(--earth-2)" }, { x: 24, y: 76, w: 17, fill: "var(--earth-1)" });
  // The anvil.
  const A = "#3d3747";
  const AH = "#8a829a";
  out.push({ x: 49, y: 69, w: 20, fill: AH }, { x: 46, y: 70, w: 23, h: 2, fill: A }, { x: 46, y: 70, w: 3, fill: AH }, { x: 54, y: 72, w: 10, fill: A }, { x: 55, y: 73, w: 8, h: 2, fill: A }, { x: 51, y: 75, w: 16, h: 4, fill: A }, { x: 51, y: 75, w: 16, fill: "#5b5468" });
  return out;
}
const SCENERY = scenery();

// The shafts, as dashes: the way down is purple, the way up turquoise.
const SHAFTS: Run[] = [
  ...Array.from({ length: 18 }, (_, i) => ({ x: 17, y: 15 + i * 3, w: 1, h: 2, fill: "var(--primary)", o: 0.45 })),
  ...Array.from({ length: 13 }, (_, i) => ({ x: 99, y: 31 + i * 3, w: 1, h: 2, fill: "var(--brand-turquoise)", o: 0.55 })),
  ...Array.from({ length: 13 }, (_, i) => ({ x: 20 + i * 3, y: 68, w: 2, h: 1, fill: "var(--ember)", o: 0.4 })),
  ...Array.from({ length: 12 }, (_, i) => ({ x: 64 + i * 3, y: 68, w: 2, h: 1, fill: "var(--brand-turquoise)", o: 0.4 })),
];

type Stage = "Push" | "Check out" | "Build" | "Roll out" | "Live";
const STAGES: Stage[] = ["Push", "Check out", "Build", "Roll out", "Live"];
type Step = { x: number; y: number; move: number; dwell: number; color: string; stage: Stage };
const STEPS: Step[] = [
  { x: 17, y: 13, move: 0, dwell: 1000, color: "var(--primary)", stage: "Push" },
  { x: 17, y: 46, move: 900, dwell: 250, color: "var(--primary)", stage: "Check out" },
  { x: 17, y: 67, move: 600, dwell: 0, color: "var(--primary)", stage: "Check out" },
  { x: 57, y: 67, move: 800, dwell: 0, color: "var(--ember)", stage: "Build" },
  { x: 57, y: 67, move: 0, dwell: 1500, color: "var(--ember-hot)", stage: "Build" },
  { x: 99, y: 67, move: 800, dwell: 0, color: "var(--brand-turquoise)", stage: "Roll out" },
  { x: 99, y: 25, move: 1100, dwell: 0, color: "var(--brand-turquoise)", stage: "Roll out" },
  { x: 99, y: 25, move: 0, dwell: 3800, color: "var(--brand-turquoise)", stage: "Live" },
];
const FORGE = 4;
const LIVE = STEPS.length - 1;

const SPARKS: [number, number, number][] = [[-4, -5, 0], [3, -6, 0.1], [6, -3, 0.2], [-6, -2, 0.15], [1, -7, 0.25], [-2, -4, 0.05]];

export function HeavenGate({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [reduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [at, setAt] = useState(reduced ? LIVE : 0);
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (reduced) return;
    const el = ref.current;
    if (!el) return;
    let visible = false;
    const sync = () => setActive(visible && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [reduced]);
  useEffect(() => {
    if (!active) return;
    const s = STEPS[at];
    const t = window.setTimeout(() => setAt((at + 1) % STEPS.length), s.move + s.dwell);
    return () => window.clearTimeout(t);
  }, [active, at]);
  const step = STEPS[at];
  const live = at === LIVE;
  const forging = at === FORGE;
  // The hosts under the picture light up when the release is live.
  useEffect(() => {
    document.getElementById("hero-hosts")?.classList.toggle("gate-live", live);
  }, [live]);
  const stage = STAGES.indexOf(step.stage);
  return (
    <div ref={ref} className={cn("min-w-0", className)}>
      <div className="flex min-w-0 items-center justify-between gap-3 pb-3 font-mono text-xs">
        <span className="min-w-0 truncate"><span className="text-muted-foreground">$ </span>git push origin main</span>
        <span className="shrink-0 border border-primary/25 bg-primary/5 px-1.5 py-0.5 text-primary">a1f3c9e</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="gate-scene block w-full" shapeRendering="crispEdges" role="img" aria-label={`A git push falling from the sky into the forge, being built, and rising through the gate to go live. Now: ${step.stage}.`}>
        <defs>
          <radialGradient id="gate-forge-glow" cx="0.45" cy="0.85" r="0.55">
            <stop offset="0" stopColor="var(--ember)" stopOpacity={forging ? 0.55 : 0.3} />
            <stop offset="1" stopColor="var(--ember)" stopOpacity="0" />
          </radialGradient>
        </defs>
        {rects(SCENERY, "s")}
        <rect x="0" y={HORIZON + 7} width={W} height={H - HORIZON - 7} fill="url(#gate-forge-glow)" className="gate-glow" />
        <g className="pixel-wave-up">{rects(map(FLAME_A, 26, 70, FLAME), "fa")}</g>
        <g className="pixel-wave-down">{rects(map(FLAME_B, 26, 70, FLAME), "fb")}</g>
        {rects(SHAFTS, "d")}
        {/* The gate: barred until the release arrives, then open and glowing. */}
        {live ? <rect x="90" y="13" width="17" height="23" fill="var(--brand-turquoise)" opacity="0.35" className="gate-open" /> : [91, 94, 97, 100, 103].map((x) => <rect key={x} x={x} y="13" width="1" height="23" fill="var(--puff-edge)" />)}
        {/* The smith: the mascot in a hard hat and horns, with its hammer. */}
        <g transform="translate(66 60)">
          <MascotPixels pose="hardhat" horns />
        </g>
        <g className={cn(forging && "gate-hammer")}>
          <rect x="60" y="60" width="5" height="3" fill="#8a829a" />
          <rect x="60" y="60" width="5" height="1" fill="#b8b0c8" />
          <rect x="64" y="63" width="1" height="1" fill="#b8860b" />
          <rect x="65" y="64" width="1" height="1" fill="#b8860b" />
          <rect x="66" y="65" width="1" height="1" fill="#b8860b" />
        </g>
        {forging && SPARKS.map(([dx, dy, d], i) => <rect key={i} x="57" y="66" width="1" height="1" fill={i % 2 ? "var(--lava-3)" : "var(--ember)"} className="gate-spark" style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px`, animationDelay: `${d}s` }} />)}
        {/* The release, moving in whole pixels. */}
        <g
          className="gate-packet"
          style={{ transform: `translate(${step.x}px, ${step.y}px)`, transition: at === 0 ? "none" : `transform ${step.move}ms steps(${Math.max(1, Math.round(step.move / 60))}, end)` }}
          opacity={live ? 0 : 1}
        >
          <rect x="-2" y="-2" width="5" height="5" fill={step.color} opacity="0.3" />
          <rect x="-1" y="-1" width="3" height="3" fill={step.color} />
          <rect x="-1" y="-1" width="1" height="1" fill="#fff" opacity="0.8" />
        </g>
      </svg>
      <ol className="mt-3 flex flex-wrap gap-x-1 gap-y-1 text-[11px]" aria-hidden="true">
        {STAGES.map((s, i) => (
          <li key={s} className={cn("gate-stage flex items-center gap-1.5 border px-1.5 py-0.5", i < stage && "text-foreground", i === stage && "gate-stage-now", i > stage && "text-muted-foreground", s === "Build" && "gate-stage-build")}>
            <span className={cn("size-1.5", i <= stage ? "bg-current" : "bg-muted-foreground/40")} />
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}
