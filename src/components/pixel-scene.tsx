import { useEffect, useState } from "react";
import { MARK, MARK_COLORS, pixelRuns } from "@/components/logo";
import { cn } from "@/lib/utils";

// The pixel world on the landing and sign-in pages: the angelcloud mascot (the logo's cloud)
// floats over a row of houses, one per service, each its own jail. It rains a release onto each
// house in turn, and the house lights up. Everything is drawn on a pixel grid with crisp edges,
// and moves in whole pixels. With reduced motion the scene stands still, every house lit.

// --- Mascot --------------------------------------------------------------------------------

// The cloud without its eyes: those are drawn on their own so they can blink, shut or smile.
// The halo is part of the body, so it always moves with it.
const BODY = MARK.map((row, y) => (y === 9 ? row.replace(/K/g, "P") : row));
const HALO_ROWS = 3;
const EYES: Record<"open" | "shut" | "happy", { x: number; y: number; w?: number }[]> = {
  open: [{ x: 7, y: 9 }, { x: 12, y: 9 }],
  shut: [{ x: 6, y: 9, w: 2 }, { x: 12, y: 9, w: 2 }],
  happy: [{ x: 6, y: 9 }, { x: 7, y: 8 }, { x: 8, y: 9 }, { x: 11, y: 9 }, { x: 12, y: 8 }, { x: 13, y: 9 }],
};
export type Eyes = keyof typeof EYES;

const PROP_COLORS: Record<string, string> = {
  ...MARK_COLORS,
  Y: "#f5c542", // hard hat, padlock
  D: "#b8860b", // hat brim
  G: "var(--success)",
  Z: "var(--muted-foreground)",
  W: "var(--card)",
  R: "#e0313f", // devil horns and tail
  r: "#ff8a5c", // horn tips, lit by the fire below
};

/** A small cloud with eyes, 9 by 7: the mascot in miniature. */
const MINI = [
  "...TTT...",
  ".........",
  "...OOO...",
  ".OOPPPOO.",
  "OPPKPKPPO",
  "OPPPPPPPO",
  ".OOOOOOO.",
];

/** Something drawn with the mascot, in mascot pixels. className animates it. */
type Prop = { map: string[]; x: number; y: number; colors?: Record<string, string>; className?: string; delay?: number };

const DROP = ["T", "T"];
// Small devil horns, worn in place of the halo in the landing's underworld.
const HORNS: Prop[] = [
  { map: ["r..", "RR.", ".RR", "..R"], x: 5, y: 1 },
  { map: ["..r", ".RR", "RR.", "R.."], x: 12, y: 1 },
];
const ZED = ["ZZZ", ".Z.", "ZZZ"];
const HAND = [".O.", "OPO", ".O."];

/**
 * What the mascot is doing. Each pose is props around (or in front of) the cloud, and maybe
 * different eyes. scale has no cloud of its own: three small ones instead.
 */
const POSES = {
  plain: { props: [] as Prop[] },
  // Checking out a branch: it holds a git branch.
  branch: { props: [{ map: ["T..T", "T..T", "T.T.", "TT..", "T...", "T..."], x: 20, y: 5 }] },
  // Building: a hard hat over its halo.
  hardhat: { noHalo: true, props: [{ map: ["..YYYY..", ".YYYYYY.", "DDDDDDDD"], x: 6, y: 2 }] },
  // Rolling out: it rains.
  rain: { props: [3, 7, 11, 15].map((x, i) => ({ map: DROP, x, y: 14, className: "pixel-drip", delay: i * 0.18 })) },
  // Environment variables: a padlock.
  lock: { props: [{ map: [".OOO.", "O...O", "OOOOO", "OYYYO", "OYKYO", "OOOOO"], x: 18, y: 7 }] },
  // Scale out: three of it.
  scale: { noBody: true, props: [{ map: MINI, x: 0, y: 5 }, { map: MINI, x: 10, y: 1 }, { map: MINI, x: 20, y: 5 }] },
  // Volumes: it hugs a drive.
  drive: { props: [{ map: ["OOOOOOOOOO", "OLLLLLLLLO", "OLLLLLLGLO", "OOOOOOOOOO"], x: 5, y: 10 }] },
  // Private networks: a string to a house.
  network: { props: [{ map: ["T.T.T"], x: 20, y: 10 }, { map: ["...O...", "..OPO..", ".OPPPO.", "OOOOOOO", ".OTWTO.", ".OOOOO."], x: 25, y: 6 }] },
  // Workers: asleep, working in the background.
  sleep: { eyes: "shut" as Eyes, props: [{ map: ZED, x: 18, y: 2, className: "pixel-zz" }, { map: ZED, x: 21, y: 0, className: "pixel-zz", delay: 0.9 }] },
  // Ready-made apps: it carries a database.
  database: { props: [{ map: [".OOOOOO.", "OLLLLLLO", "OOOOOOOO", "OTTTTTTO", "OOOOOOOO", "OTTTTTTO", ".OOOOOO."], x: 6, y: 11 }] },
  // The underworld: its halo swapped for small devil horns, and a pointed tail.
  devil: {
    noHalo: true,
    props: [...HORNS, { map: ["..rr", "..RR", ".R..", "R..."], x: 20, y: 7 }],
  },
  // Rising back to heaven: halo on, happy, with small wings that flap.
  angel: {
    eyes: "happy" as Eyes,
    props: [
      { map: ["...OO", "..OLO", ".OLLO", "OLLLO", ".OOO."], x: -5, y: 4, className: "pixel-flap" },
      { map: ["OO...", "OLO..", "OLLO.", "OLLLO", ".OOO."], x: 20, y: 4, className: "pixel-flap" },
    ],
  },
  // Waving: a hand that goes up and down.
  wave: { props: [{ map: HAND, x: 19, y: 5, className: "pixel-wave-up" }, { map: HAND, x: 19, y: 8, className: "pixel-wave-down" }] },
} satisfies Record<string, { props: Prop[]; eyes?: Eyes; noHalo?: boolean; noBody?: boolean }>;
export type Pose = keyof typeof POSES;

function propSize(p: Prop) {
  return { w: Math.max(...p.map.map((r) => r.length)), h: p.map.length };
}

/** The drawing's bounds in mascot pixels: the cloud (unless the pose has none) and its props. */
function poseBounds(pose: Pose, horns = false) {
  const def = POSES[pose] as { props: Prop[]; noBody?: boolean };
  let [x0, y0, x1, y1] = def.noBody ? [Infinity, Infinity, -Infinity, -Infinity] : [0, 0, 20, 13];
  for (const p of horns && !def.noBody ? [...HORNS, ...def.props] : def.props) {
    const { w, h } = propSize(p);
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x + w);
    y1 = Math.max(y1, p.y + h);
  }
  return { x0, y0, x1, y1 };
}

function Pixels({ map, colors, x = 0, y = 0 }: { map: string[]; colors: Record<string, string>; x?: number; y?: number }) {
  return <>{pixelRuns(map, colors).map((r) => <rect key={r.key} x={r.x + x} y={r.y + y} width={r.w} height="1" fill={r.fill} />)}</>;
}

/**
 * The mascot as SVG content in mascot pixels, for use inside a larger pixel drawing. It bobs and
 * blinks; eyes overrides the pose's eyes ("shut" while a password is typed, "happy" on success).
 */
export function MascotPixels({ pose = "plain", eyes, horns }: { pose?: Pose; eyes?: Eyes; horns?: boolean }) {
  const base = POSES[pose] as { props: Prop[]; eyes?: Eyes; noHalo?: boolean; noBody?: boolean };
  // Horns replace the halo, under anything the pose wears.
  const def = horns && !base.noBody ? { ...base, noHalo: true, props: [...HORNS, ...base.props] } : base;
  const look = eyes ?? def.eyes ?? "open";
  return (
    <g className="pixel-bob">
      {!def.noBody && (
        <>
          <Pixels map={def.noHalo ? BODY.slice(HALO_ROWS) : BODY} colors={MARK_COLORS} y={def.noHalo ? HALO_ROWS : 0} />
          {/* Open eyes blink: the shut ones show for a moment. Other eyes hold still. */}
          {look === "open" ? (
            <>
              <g className="pixel-eyes-open">{EYES.open.map((e) => <rect key={e.x} x={e.x} y={e.y} width="1" height="1" fill={MARK_COLORS.K} />)}</g>
              <g className="pixel-eyes-shut">{EYES.shut.map((e) => <rect key={e.x} x={e.x} y={e.y} width={e.w} height="1" fill={MARK_COLORS.K} />)}</g>
            </>
          ) : (
            EYES[look].map((e) => <rect key={`${e.x},${e.y}`} x={e.x} y={e.y} width={e.w ?? 1} height="1" fill={MARK_COLORS.K} />)
          )}
        </>
      )}
      {def.props.map((p, i) => (
        <g key={i} className={p.className} style={p.delay ? { animationDelay: `${p.delay}s` } : undefined}>
          <Pixels map={p.map} colors={p.colors ?? PROP_COLORS} x={p.x} y={p.y} />
        </g>
      ))}
    </g>
  );
}

/**
 * The mascot on its own, in a pose. hop makes it jump when an ancestor marked group is hovered,
 * or one marked hop-on-link holds a hovered link. shake makes it shake its head once (change its key to shake again).
 */
export function PixelMascot({ pose = "plain", eyes, horns, hop, shake, className, style }: { pose?: Pose; eyes?: Eyes; horns?: boolean; hop?: boolean; shake?: boolean; className?: string; style?: React.CSSProperties }) {
  const b = poseBounds(pose, horns);
  // A pixel of room above for the bob, and two for a hop.
  const top = b.y0 - (hop ? 3 : 1);
  return (
    <svg viewBox={`${b.x0} ${top} ${b.x1 - b.x0} ${b.y1 - top}`} className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
      <g className={cn(hop && "pixel-hop", shake && "pixel-shake")}>
        <MascotPixels pose={pose} eyes={eyes} horns={horns} />
      </g>
    </svg>
  );
}

/** How many mascot pixels tall PixelMascot draws a pose, so it can be sized in whole pixels. */
export function poseHeight(pose: Pose, hop = false, horns = false) {
  const b = poseBounds(pose, horns);
  return b.y1 - (b.y0 - (hop ? 3 : 1));
}

/** The miniature mascot peeking over a house's roof, then ducking behind it. delay staggers it. */
export function PeekingHouse({ delay = 0, className, style }: { delay?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 14 17" className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
      <g className="pixel-peek" style={{ animationDelay: `${delay}s` }}>
        <Pixels map={MINI} colors={MARK_COLORS} x={2} y={1} />
      </g>
      <HousePixels x={0} y={7} lit />
    </svg>
  );
}

// --- Houses --------------------------------------------------------------------------------

// O outline, R roof, b inside, W window, D door. 14 by 10.
const HOUSE = [
  "......OO......",
  "....OORROO....",
  "..OORRRRRROO..",
  "OOOOOOOOOOOOOO",
  ".ObbbbbbbbbbO.",
  ".ObWWbbbbWWbO.",
  ".ObWWbbbbWWbO.",
  ".ObbbbbDDbbbO.",
  ".ObbbbbDDbbbO.",
  ".OOOOOOOOOOOO.",
];
const HOUSE_W = 14;
const HOUSE_H = HOUSE.length;

const houseColors = (lit: boolean): Record<string, string> => ({
  O: lit ? "#7a62d6" : "color-mix(in oklch, var(--muted-foreground) 45%, transparent)",
  R: lit ? "#c4b5ff" : "var(--muted)",
  b: "var(--card)",
  W: lit ? "var(--brand-turquoise)" : "var(--muted)",
  D: lit ? "#7a62d6" : "var(--muted)",
});

/** A house's pixels at (x, y). The colors fade between dark and lit. */
function HousePixels({ x, y, lit }: { x: number; y: number; lit: boolean }) {
  const colors = houseColors(lit);
  return (
    <g transform={`translate(${x} ${y})`}>
      {pixelRuns(HOUSE, { O: "O", R: "R", b: "b", W: "W", D: "D" }).map((r) => <rect key={r.key} x={r.x} y={r.y} width={r.w} height="1" className="pixel-fade" style={{ fill: colors[r.fill] }} />)}
    </g>
  );
}

/** One house on its own, lit: a service in its own jail. */
export function PixelHouse({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${HOUSE_W} ${HOUSE_H}`} className={className} shapeRendering="crispEdges" aria-hidden="true">
      <HousePixels x={0} y={0} lit />
    </svg>
  );
}

// --- Sky -----------------------------------------------------------------------------------

const PUFF = ["..PPP....", ".PPPPPPP.", "PPPPPPPPP"];

/** A small cloud, for section labels. */
export function PixelPuff({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 9 3" className={className} shapeRendering="crispEdges" aria-hidden="true">
      {pixelRuns(PUFF, { P: "currentColor" }).map((r) => <rect key={r.key} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />)}
    </svg>
  );
}

// Stars as [x, y, delay in s], in scene pixels.
const STARS: [number, number, number][] = [
  [6, 5, 0], [19, 12, 1.4], [33, 3, 0.7], [47, 9, 2.1], [61, 2, 1.1], [74, 11, 0.3], [88, 4, 1.8], [102, 8, 0.9], [116, 3, 2.4], [128, 12, 1.6],
];

// --- Scene ---------------------------------------------------------------------------------

const GAP = 9;
const H = 62;
const GROUND = 57;
const MASCOT_Y = 13;
const ROOF = GROUND - HOUSE_H;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return reduced;
}

/**
 * The scene: the mascot rains a release onto each house in turn, and each lights up, then they
 * all go dark and it starts again. cells name the houses, shown under them. caption, if given,
 * leads the status line under the scene, such as a sample hostname. eyes sets the mascot's eyes,
 * and each new shake number makes it shake its head.
 */
export function PixelScene({ cells, caption, eyes, shake, className }: { cells: string[]; caption?: string; eyes?: Eyes; shake?: number; className?: string }) {
  const n = cells.length;
  const W = n * HOUSE_W + (n + 1) * GAP;
  const houseX = (i: number) => GAP + i * (HOUSE_W + GAP);
  const reduced = usePrefersReducedMotion();
  const [at, setAt] = useState(0);
  const [lit, setLit] = useState(0);
  const [rain, setRain] = useState<{ i: number; k: number } | null>(null);

  useEffect(() => {
    if (reduced) {
      setAt(Math.floor((n - 1) / 2));
      setLit(n);
      setRain(null);
      return;
    }
    let stopped = false;
    const timers: number[] = [];
    const wait = (ms: number) => new Promise<void>((done) => timers.push(window.setTimeout(done, ms)));
    void (async () => {
      let k = 0;
      while (!stopped) {
        for (let i = 0; i < n && !stopped; i++) {
          setAt(i);
          await wait(750);
          if (stopped) return;
          setRain({ i, k: k++ });
          await wait(700);
          if (stopped) return;
          setLit(i + 1);
          await wait(300);
        }
        await wait(2800);
        if (stopped) return;
        setRain(null);
        setLit(0);
        await wait(700);
      }
    })();
    return () => {
      stopped = true;
      timers.forEach(clearTimeout);
    };
  }, [n, reduced]);

  const mascotX = houseX(at) + HOUSE_W / 2 - 10;
  const status = lit === n ? `all ${n} cells ready` : lit === 0 ? "deploying…" : `${lit} of ${n} cells ready`;

  return (
    <figure className={cn("min-w-0", className)}>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" shapeRendering="crispEdges" role="img" aria-label={`The angelcloud mascot deploying to ${n} services, each in its own house`}>
          <g className="text-primary/40 dark:text-foreground/50">
            {STARS.filter(([x]) => x < W).map(([x, y, d]) => <rect key={`${x},${y}`} x={x} y={y} width="1" height="1" fill="currentColor" className="pixel-twinkle" style={{ animationDelay: `${d}s` }} />)}
          </g>
          {[0, 1].map((c) => (
            <g key={c} className="pixel-drift" style={{ animationDelay: `${-c * 22}s`, ["--drift" as string]: `${W + 12}px` }}>
              <g transform={`translate(-10 ${c ? 10 : 4})`} opacity={0.45}>
                {pixelRuns(PUFF, { P: "#c4b5ff" }).map((r) => <rect key={r.key} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />)}
              </g>
            </g>
          ))}
          <rect x="0" y={GROUND} width={W} height="1" style={{ fill: "var(--border)" }} />
          {Array.from({ length: Math.floor(W / 4) }, (_, i) => <rect key={i} x={i * 4 + 1} y={GROUND + 2} width="2" height="1" style={{ fill: "var(--border)" }} />)}
          {cells.map((name, i) => <HousePixels key={name} x={houseX(i)} y={ROOF} lit={i < lit} />)}
          {rain && (
            <g key={rain.k}>
              {[-3, 0, 3].map((dx, j) => (
                <rect key={dx} x={houseX(rain.i) + HOUSE_W / 2 - 0.5 + dx} y={MASCOT_Y + 14} width="1" height="2" fill={j === 1 ? "var(--brand-turquoise)" : "#c4b5ff"} className="pixel-rain" style={{ animationDelay: `${j * 120}ms`, ["--fall" as string]: `${ROOF - MASCOT_Y - 17}px` }} />
              ))}
            </g>
          )}
          {cells.map((name, i) => i < lit && <g key={`${name}-spark`} className="pixel-pop" style={{ transformOrigin: `${houseX(i) + HOUSE_W / 2}px ${ROOF - 3}px` }}><rect x={houseX(i) + HOUSE_W / 2 - 0.5} y={ROOF - 4} width="1" height="1" style={{ fill: "var(--success)" }} /></g>)}
          <g className="pixel-glide" style={{ transform: `translate(${mascotX}px, ${MASCOT_Y}px)` }}>
            {/* A new shake number shakes its head once more. */}
            <g key={shake} className={shake ? "pixel-shake" : undefined}>
              <MascotPixels eyes={eyes} />
            </g>
          </g>
        </svg>
        <div className="relative h-5" aria-hidden>
          {cells.map((name, i) => (
            <span key={name} className={cn("absolute top-1 -translate-x-1/2 font-mono text-[11px] transition-colors", i < lit ? "text-foreground" : "text-muted-foreground/70")} style={{ left: `${((houseX(i) + HOUSE_W / 2) / W) * 100}%` }}>{name}</span>
          ))}
        </div>
      </div>
      <figcaption className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t pt-3 font-mono text-xs text-muted-foreground">
        {caption && <span className="min-w-0 truncate">{caption}</span>}
        <span className="inline-flex items-center gap-2" aria-live="off"><span className={cn("size-1.5", lit === n ? "bg-success" : "bg-primary live")} aria-hidden />{status}</span>
      </figcaption>
    </figure>
  );
}
