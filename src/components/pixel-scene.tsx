import { MARK_COLORS, pixelRuns } from "@/components/logo";
import { cn } from "@/lib/utils";

// The landing page's pixel pieces: the mascot in her poses, the
// houses services live in, and small clouds. Everything is drawn on a pixel grid with crisp
// edges, and moves in whole pixels. With reduced motion nothing moves.

// --- Mascot --------------------------------------------------------------------------------

// The mascot: a chibi half angel, half daemon girl sitting on a cloud (docs/mascot.md). On the
// viewer's left she's the angel, with turquoise hair and eye, a white feathered wing and a
// turquoise halo slid over to that side like a sideways cap. On the right she's the daemon, with
// purple hair and eye, a purple bat wing and a single horn. She wears a seifuku: white top,
// purple sailor collar, turquoise ribbon, purple pleated skirt, white socks and loafers. No tail.
//
// She's drawn in layers so poses can change them: the wings behind (they flap when she rises),
// the body with its cloud, the eyes (so they can blink, shut or smile) and the halo on top.
// K outline, k eyes and mouth, T halo, C/c and V/v the turquoise and purple hair, S skin,
// B blush, W/w white and its shade, U/u the collar and skirt, R the ribbon, H/h the horn,
// X the bat wing, N the loafers, and L/P the cloud.
const GIRL_COLORS: Record<string, string> = {
  K: "#4a3596",
  k: "#3b2a6b",
  T: "var(--brand-turquoise)",
  C: "#5fe3da",
  c: "#2fb5b3",
  V: "#b48cf2",
  v: "#8a5fe0",
  S: "#ffe9dc",
  B: "#f7a1c4",
  W: "#ffffff",
  w: "#d9d0f5",
  U: "#8b5cf6",
  u: "#6a3fd0",
  R: "#2ee6d6",
  H: "#7d4fd6",
  h: "#a77cf0",
  X: "#8f62e8",
  N: "#7a4a2e",
  L: "#efeaff",
  P: "#c4b5ff",
  A: "#1fb3b0", // angel eye
  M: "#9b5de5", // daemon eye
  Y: "#ffffff", // eye shine
  y: "#f5c542", // hard hat
  D: "#b8860b", // hat brim
};

/** Her body, horn and cloud, 28 by 34, without the wings, eyes or halo. */
const BODY = [
  "..................KK........",
  ".................KhK........",
  "................KHHK........",
  ".........KKKKKKKKHK.........",
  ".......KKCCCCVVVVKK.........",
  "......KCCCCCCVVVVVVK........",
  "......KCCCCCCVVVVVVK........",
  ".....KCCCCCCCVVVVVVVK.......",
  ".....KCcCCCCCVVVVVvVK.......",
  ".....KCCCCSCCVSSVVVVK.......",
  ".....KCCSSSSCVSSSSVVK.......",
  ".....KCCSSSSSSSSSSVVK.......",
  ".....KCCSSSSSSSSSSVVK.......",
  ".....KCcSSSSSSSSSSvVK.......",
  ".....KCCSBSSSSSSBSVVK.......",
  ".....KCcSSSSkkSSSSvVK.......",
  ".....KCCKSSSSSSSSKVVK.......",
  "......KCCKKSSSSKKVVK........",
  "......KCKKUKKKKUKKVK........",
  "........KUWUSSUWUK..........",
  ".......KWKUURRUUKWK.........",
  ".......KWKURRRRUKWK.........",
  ".......KWKWWRRWWKWK.........",
  ".......KSKWRWWRWKSK.........",
  "........KUUUUUUUUK..........",
  ".......KUuUUuUUuUUK.........",
  "......KUuUUuUUuUUuUK........",
  "......KKKKKKKKKKKKKKK.......",
  "...KKKKLKWWKKKWWKLLLLKK.....",
  "..KLLLLLKWWKLKWWKLLLLLPK....",
  ".KLLLPLLKNNKLKNNKLPLLLLLK...",
  ".KPLLLLLKNNNKKNNNKLLLLPPK...",
  "..KPPPPPPKKKPPKKKPPPPPPK....",
  "...KKKKKKKKKKKKKKKKKKKKK....",
];
const BODY_W = 28;
const BODY_H = BODY.length;

/** The halo, tilted down to her angel side. */
const HALO: Prop = { map: ["....TTTTT.", ".TTT....TT", "TT...TTTT.", ".TTTT....."], x: 2, y: 1 };
/** The white feathered wing on her angel side and the bat wing on her daemon side. */
const WINGS: Prop[] = [
  { map: [".....KK.", "...KKWWK", "..KWWWWK", ".KWWwWWK", "KWWWwWWK", "KwWWwWK.", "KWwWWK..", ".KwWK...", "..KK...."], x: 0, y: 15 },
  { map: ["........K", "....K..KK", "K..KXK.KXK", "KKKXXXKXXK", "KXXXXXXXXK", "KXXXXXXXXK", "KXXKXXKXXK", "KXK.KK.KXK", ".K......K."], x: 18, y: 14 },
];

// Her eyes: open (lashes, iris and a shine), shut (a line) or happy (arches).
type Px = { x: number; y: number; w?: number; c?: string };
const EYES_OPEN: Px[] = [
  { x: 9, y: 11, w: 2, c: "k" }, { x: 9, y: 12, c: "A" }, { x: 10, y: 12, c: "Y" }, { x: 9, y: 13, w: 2, c: "A" },
  { x: 15, y: 11, w: 2, c: "k" }, { x: 15, y: 12, c: "M" }, { x: 16, y: 12, c: "Y" }, { x: 15, y: 13, w: 2, c: "M" },
];
const EYES: Record<"open" | "shut" | "happy", Px[]> = {
  open: EYES_OPEN,
  shut: [{ x: 9, y: 13, w: 2 }, { x: 15, y: 13, w: 2 }],
  happy: [{ x: 8, y: 13 }, { x: 9, y: 12, w: 2 }, { x: 11, y: 13 }, { x: 14, y: 13 }, { x: 15, y: 12, w: 2 }, { x: 17, y: 13 }],
};
export type Eyes = keyof typeof EYES;

/** All of her in one map, wings, open eyes and halo too, for poses with more than one of her. */
const WHOLE = (() => {
  const grid = BODY.map((row) => row.split(""));
  const put = (x: number, y: number, c: string) => {
    if (c !== "." && grid[y]?.[x] !== undefined) grid[y][x] = c;
  };
  for (const w of WINGS) w.map.forEach((row, y) => [...row].forEach((c, x) => grid[w.y + y][w.x + x] === "." && put(w.x + x, w.y + y, c)));
  for (const e of EYES_OPEN) for (let i = 0; i < (e.w ?? 1); i++) put(e.x + i, e.y, e.c ?? "k");
  HALO.map.forEach((row, y) => [...row].forEach((c, x) => put(HALO.x + x, HALO.y + y, c)));
  return grid.map((row) => row.join(""));
})();

const PROP_COLORS: Record<string, string> = {
  ...MARK_COLORS,
  Y: "#f5c542", // hard hat, padlock
  D: "#b8860b", // hat brim
  G: "var(--success)",
  Z: "var(--muted-foreground)",
  W: "var(--card)",
  R: "#e0313f", // devil horns
  r: "#ff8a5c", // horn tips, lit by the fire below
};

/** Her in miniature, 9 by 7: just her head, with the halo and horn. */
const MINI = [
  ".TTT...K.",
  "T...TKhK.",
  ".KCCCVVK.",
  "KCCSSVVVK",
  "KCASSSMVK",
  "KCBSSSBVK",
  ".KKKKKKK.",
];

/** Something drawn with the mascot, in mascot pixels. className animates it. */
type Prop = { map: string[]; x: number; y: number; colors?: Record<string, string>; className?: string; delay?: number };

const DROP = ["T", "T"];
// Devil horns, worn in place of the halo in the landing's underworld: a red one on her angel
// side, and her own horn glowing red.
const HORNS: Prop[] = [
  { map: ["KK..", "KrK.", "KRRK", ".KRK"], x: 6, y: 0 },
  { map: ["..KK", ".KrK", "KRRK", "KRK."], x: 16, y: 0 },
];
const ZED = ["ZZZ", ".Z.", "ZZZ"];
const HAND = [".K.", "KSK", ".K."];

/**
 * What the mascot is doing. Each pose is props around (or in front of) her, and maybe different
 * eyes. scale has no body of its own: three small ones instead. flap makes her wings flap.
 */
const POSES = {
  plain: { props: [] as Prop[] },
  // Checking out a branch: she holds up a git branch.
  branch: { props: [{ map: ["T..T", "T..T", "T.T.", "TT..", "T...", "T..."], x: 24, y: 22 }] },
  // Building: a hard hat over her halo (and horn).
  hardhat: { noHalo: true, props: [{ map: ["....YYYYYY....", "..YYYYYYYYYY..", ".YYYYYYYYYYYY.", "DDDDDDDDDDDDDD"], x: 5, y: 0 }] },
  // Rolling out: her cloud rains.
  rain: { props: [4, 9, 14, 19].map((x, i) => ({ map: DROP, x, y: 34, className: "pixel-drip", delay: i * 0.18 })) },
  // Environment variables: a padlock.
  lock: { props: [{ map: [".OOO.", "O...O", "OOOOO", "OYYYO", "OYKYO", "OOOOO"], x: 19, y: 21 }] },
  // Scale out: three of her, the one at the back a little higher.
  scale: { noBody: true, props: [{ map: WHOLE, x: 11, y: 0, colors: GIRL_COLORS }, { map: WHOLE, x: 0, y: 4, colors: GIRL_COLORS }, { map: WHOLE, x: 22, y: 4, colors: GIRL_COLORS }] },
  // Volumes: she hugs a drive.
  drive: { props: [{ map: ["OOOOOOOOOO", "OLLLLLLLLO", "OLLLLLLGLO", "OOOOOOOOOO"], x: 8, y: 23 }] },
  // Private networks: a string to a house.
  network: { props: [{ map: ["T.T.T"], x: 26, y: 26 }, { map: ["...O...", "..OPO..", ".OPPPO.", "OOOOOOO", ".OTWTO.", ".OOOOO."], x: 31, y: 22 }] },
  // Workers: asleep, working in the background.
  sleep: { eyes: "shut" as Eyes, props: [{ map: ZED, x: 21, y: 5, className: "pixel-zz" }, { map: ZED, x: 24, y: 2, className: "pixel-zz", delay: 0.9 }] },
  // Ready-made apps: she carries a database.
  database: { props: [{ map: [".OOOOOO.", "OLLLLLLO", "OOOOOOOO", "OTTTTTTO", "OOOOOOOO", "OTTTTTTO", ".OOOOOO."], x: 9, y: 21 }] },
  // The underworld: her halo swapped for devil horns.
  devil: { noHalo: true, props: [...HORNS] },
  // Rising back to heaven: halo on, happy, wings flapping.
  angel: { eyes: "happy" as Eyes, flap: true, props: [] as Prop[] },
  // Waving: a hand that goes up and down.
  wave: { props: [{ map: HAND, x: 2, y: 14, colors: GIRL_COLORS, className: "pixel-wave-up" }, { map: HAND, x: 3, y: 17, colors: GIRL_COLORS, className: "pixel-wave-down" }] },
} satisfies Record<string, { props: Prop[]; eyes?: Eyes; noHalo?: boolean; noBody?: boolean; flap?: boolean }>;
export type Pose = keyof typeof POSES;
type PoseDef = { props: Prop[]; eyes?: Eyes; noHalo?: boolean; noBody?: boolean; flap?: boolean };

function propSize(p: Prop) {
  return { w: Math.max(...p.map.map((r) => r.length)), h: p.map.length };
}

/** The drawing's bounds in mascot pixels: her (unless the pose has no body) and its props. */
function poseBounds(pose: Pose, horns = false) {
  const def = POSES[pose] as PoseDef;
  let [x0, y0, x1, y1] = def.noBody ? [Infinity, Infinity, -Infinity, -Infinity] : [0, 0, BODY_W, BODY_H];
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

function EyePixels({ px }: { px: Px[] }) {
  return <>{px.map((e) => <rect key={`${e.x},${e.y}`} x={e.x} y={e.y} width={e.w ?? 1} height="1" fill={GIRL_COLORS[e.c ?? "k"]} />)}</>;
}

/**
 * The mascot as SVG content in mascot pixels, for use inside a larger pixel drawing. She bobs and
 * blinks; eyes overrides the pose's eyes ("shut" while a password is typed, "happy" on success).
 */
export function MascotPixels({ pose = "plain", eyes, horns }: { pose?: Pose; eyes?: Eyes; horns?: boolean }) {
  const base = POSES[pose] as PoseDef;
  // Horns replace the halo, under anything the pose wears.
  const def = horns && !base.noBody ? { ...base, noHalo: true, props: [...HORNS, ...base.props] } : base;
  const look = eyes ?? def.eyes ?? "open";
  return (
    <g className="pixel-bob">
      {!def.noBody && (
        <>
          {WINGS.map((w, i) => (
            <g key={i} className={cn(def.flap && "pixel-flap")}>
              <Pixels map={w.map} colors={GIRL_COLORS} x={w.x} y={w.y} />
            </g>
          ))}
          <Pixels map={BODY} colors={GIRL_COLORS} />
          {/* Open eyes blink: the shut ones show for a moment. Other eyes hold still. */}
          {look === "open" ? (
            <>
              <g className="pixel-eyes-open"><EyePixels px={EYES.open} /></g>
              <g className="pixel-eyes-shut"><EyePixels px={EYES.shut} /></g>
            </>
          ) : (
            <EyePixels px={EYES[look]} />
          )}
          {!def.noHalo && <Pixels map={HALO.map} colors={GIRL_COLORS} x={HALO.x} y={HALO.y} />}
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
 * The mascot on her own, in a pose. hop makes her jump when an ancestor marked group is hovered,
 * or one marked hop-on-link holds a hovered link. shake makes her shake her head once (change its key to shake again).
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

// Devil horns for the miniature: a red one on her angel side, and her own glowing red.
const MINI_HORNS = [
  { x: 1, y: 0, c: "r" }, { x: 1, y: 1, c: "R" },
  { x: 7, y: 0, c: "r" }, { x: 6, y: 1, c: "R" },
];

/**
 * Her miniature on its own, 9 by 7 pixels, for small spots: it reads better there than the whole
 * of her scaled down. horns swaps the halo for devil horns; shake shakes her head once.
 */
export function PixelMiniMascot({ horns, shake, className, style }: { horns?: boolean; shake?: boolean; className?: string; style?: React.CSSProperties }) {
  const map = horns ? MINI.map((row, y) => (y < 2 ? row.replace(/[Th]/g, ".") : row)) : MINI;
  return (
    <svg viewBox="0 -1 9 8" className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
      <g className={cn("pixel-bob", shake && "pixel-shake")}>
        <Pixels map={map} colors={GIRL_COLORS} />
        {horns && MINI_HORNS.map((p) => <rect key={`${p.x},${p.y}`} x={p.x} y={p.y} width="1" height="1" fill={PROP_COLORS[p.c]} />)}
      </g>
    </svg>
  );
}

/** Her as the forge's smith, 10 by 14: hard hat on, standing. For the hero's heaven gate. */
const SMITH = [
  "..yyyyy...",
  ".yyyyyyy..",
  "DDDDDDDDD.",
  ".KCCCVVK..",
  "KCCSSVVVK.",
  "KCASSSMVK.",
  "KCBSSSBVK.",
  ".KKUSSUKK.",
  "KSWRRRRWSK",
  "KWWWRRWWWK",
  ".KUUUUUUK.",
  ".KUuUuUuK.",
  "..KWK.KWK.",
  "..KNK.KNK.",
];
export function SmithPixels() {
  return (
    <g className="pixel-bob">
      <Pixels map={SMITH} colors={GIRL_COLORS} />
    </g>
  );
}

/** The miniature mascot peeking over a house's roof, then ducking behind it. delay staggers it. */
export function PeekingHouse({ delay = 0, className, style }: { delay?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 14 17" className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
      <g className="pixel-peek" style={{ animationDelay: `${delay}s` }}>
        <Pixels map={MINI} colors={GIRL_COLORS} x={2} y={1} />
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
