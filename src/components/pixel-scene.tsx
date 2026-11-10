import { MARK, MARK_COLORS, pixelRuns } from "@/components/logo";
import { cn } from "@/lib/utils";

// The landing page's pixel pieces: the angelcloud mascot (the logo's cloud) in its poses, the
// houses services live in, and small clouds. Everything is drawn on a pixel grid with crisp
// edges, and moves in whole pixels. With reduced motion nothing moves.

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
