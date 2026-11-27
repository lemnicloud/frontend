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
// purple sailor collar with a white stripe, turquoise ribbon, purple pleated skirt, white socks
// and loafers. No tail.
//
// She's drawn in layers so poses can change them: the wings behind (they flap when she rises),
// her body with its cloud, her eyes (so they can blink, shut or smile) and the halo on top. Each
// color comes in a few cel shades, under a dark outline.
const GIRL_COLORS: Record<string, string> = {
  "1": "#d9fffb", // turquoise hair, shine
  "2": "#efe2ff", // purple hair, shine
  "3": "#d0fffb", // ribbon, shine
  "4": "#e2ccff", // daemon eye, light
  "5": "#1d8c9c", // halo, edge
  A: "#2cc8d2", // angel eye
  B: "#f7a3bd", // blush
  C: "#7ee8e4", // turquoise hair
  E: "#e6fffc", // halo, shine
  F: "#ffffff", // feathered wing
  H: "#8f5fe0", // horn
  J: "#a984ec", // bat wing, top edge
  K: "#2e1f57", // outline
  L: "#f6f2ff", // cloud
  M: "#a368ec", // daemon eye
  N: "#8a5636", // loafers
  O: "#ffffff", // socks
  P: "#ddd2fb", // cloud, shade
  Q: "#dcd5f0", // socks, shade
  R: "#5fe6e0", // ribbon
  S: "#fff1e8", // skin
  T: "var(--brand-turquoise)", // halo
  U: "#9b6cf0", // collar, cuffs and skirt
  V: "#c09af2", // purple hair
  W: "#ffffff", // shirt
  X: "#8a5ad6", // bat wing
  Y: "#ffffff", // eye shine
  Z: "#a6f7f3", // angel eye, light
  a: "#0f6f86", // angel eye, dark
  c: "#3fc4cf", // turquoise hair, shade
  d: "#258fa8", // turquoise hair, deep shade
  e: "#c3b7e8", // feather tips
  f: "#e1d9f7", // feathers
  h: "#b896f5", // horn, light
  i: "#5f36b0", // horn, dark
  j: "#6a3fbf", // bat wing, bones
  k: "#5b3f99", // inner line
  m: "#e0607a", // mouth
  n: "#5c351f", // loafers, sole
  o: "#b07a52", // loafers, shine
  p: "#bfb0ef", // cloud, deep shade
  q: "#4f2aa0", // daemon eye, dark
  r: "#2aa9bd", // ribbon, shade
  s: "#f5cbbb", // skin, shade
  u: "#7647d1", // pleats and shade
  v: "#9a6fe0", // purple hair, shade
  w: "#e4def6", // shirt, shade
  x: "#7348c4", // purple hair, deep shade
  y: "#f5c542", // hard hat
  D: "#b8860b", // hat brim
};

/** Something drawn with the mascot, in mascot pixels. className animates it. */
type Prop = { map: string[]; x: number; y: number; colors?: Record<string, string>; className?: string; delay?: number };

/** Her body, horn and cloud, 46 by 58, without the wings, eyes or halo. */
const BODY = [
  "...................................K..........",
  "..................................KhK.........",
  ".................................KhHK.........",
  ".................KKKKKKKKKKKK...KhHiK.........",
  "...............KKCCCCCCVVVVVVKKKhHHiK.........",
  ".............KKCCCCCCCCVVVVVVVVKhHHiK.........",
  "............KCCCCCCCCCCVVVVVVVVhHHiK..........",
  "...........KCCCCCCCCCCCVVVVVVVVhHHiK..........",
  "..........KCCCCCCCCCCCCVVVVVVVVVVVK...........",
  "..........KCCCCCCC11C1122V22VVVVVVVK..........",
  ".........KCCCC1C111CCC12VVV222V2VVVK..........",
  ".........KC111CCC1CcCCCVVVvV2VVV222VK.........",
  "........K1CC11CCcCCcCCCVVVvVVvVV22VVK.........",
  "........KCCCcCCCcCCcCCCVVVvVVvVVVvVVVK........",
  "........KCCCcCCCcCCcCCCVVVvVVvVVVvVVVK........",
  "........KCCCcCCCcCCcCCCVVVvVVvVVVvVVVK........",
  ".......KCCCCcCCCcsCcCCCVVsvVVvVVVvVVVVK.......",
  "......KCCCCCcCCCsSssCCCssSsVVvVVVvVVVVK.......",
  ".......KCCCCcCssSSSSsssSSSSssvVVVvVVVVK.......",
  "......KCCCCCCCsSSSSSSSSSSSSSsVVVVVVVVVVK......",
  "......KCCCCCCCsSSSSSSSSSSSSSsVVVVVVVVVVK......",
  "......KCCCCCCCsSSSSSSSSSSSSSsVVVVVVVVVVK......",
  "......KcccccccsSSSSSSSSSSSSSsvvvvvvvvvvK......",
  "......KcccccccsSSSSSSSSSSSSSsvvvvvvvvvvK......",
  ".......KccccccsSSSSSSSSSSSSSsvvvvvvvvvK.......",
  ".......KdccdccdsBBSSKmKSSBBsvxvvxvvxvK........",
  "........KcdccdccssSSSKSSSssvxvvxvvxvK.........",
  ".........KddddddddskSSSksxxxxxxxxxxK..........",
  ".........KdddddkkkUUkskUUkkxxxxxxxK...........",
  "..........KdddkWUUUUkskUUUUkkxxxxK............",
  "...........KdkWUUUUkWWWkUUUUUkxxK.............",
  "...........KkkUWUUUkkkkkUUUUWUkkK.............",
  "..........KWwwkkkkkkRrRkkkkUkkwWwK............",
  ".........KWWWwwkR33RRrRR33RkWwwWWwK...........",
  ".........KWWWwkRrRRRRrRRRRrRkwwWWWK...........",
  ".........KwWWwwkRrRRRrRRRrRkWwwWWWK...........",
  ".........KWwWwwWkkRRkkkRRkkWWwwwWWK...........",
  "........KWWWwwwWWkrRkWkRrkWWWwwWwWWK..........",
  "........KWWWWKkkkkrkkkkkrkkkkkKWWwWK..........",
  "........KWWWWkUuUUkUUuUUkUUuUUkWWWWK..........",
  "........KkkkUkUuUUuUUuUUuUUuUUkUkkkKK.........",
  "...KKKKKKSSSkUUuUUuUUuUUuUUuUUukSSSkLKK.......",
  "..KLLLLLkSSSkUUuUUuUUuUUuUUuUUukSSSkLLLKK.....",
  ".KLLLLLLLkSSkUUuUUuUUuUUuUUuUUukSSkLLLLLLK....",
  "KLLLLLLLLLkkuuuuuuuuuuuuuuuuuuuukkLLLLLLLLK...",
  "KLLLLLLLLLLLkkkkkkkkkkkkkkkkkkkkLLLLLLLLLLLK..",
  "KLLLLLLLLLLLLLLkSSSSskkSSSSskLLLLLLLLLLLLLLK..",
  "KLLLLLLLLLLLLLLkSSSSskkSSSSskLLLLLLLLLLLLLLK..",
  "KLLLLLLLLLLLLLLkSSSSskkSSSSskLLLLLLLLLLLLLLK..",
  "KLLLLLLLLLLLLLLkOOOOQkkOOOOQkLLLLLLLLLLLLLLK..",
  ".KLLLLLLLLLLLLLkOOOOQkkOOOOQkLLLLLLLLLLLLLLK..",
  ".KLLLLLLLLLLLLLkOOOOQkkOOOOQkLLLLLLLLLLLLLK...",
  "..KPPPPPPPPPPPPkkkkkkkkkkkkkkPPPPPPPPPPPPK....",
  "...KPPPPPPPPPPkNooNNNkNooNNNkPPPPPPPPPPPK.....",
  "....KKpppppppkNNNNNNNkNNNNNNNkppppppppKK......",
  "......KKKppppkNNNNNNNkNNNNNNNkpppppKKK........",
  ".........KKKKKKnnnnnKKKnnnnnKKKKKKK...........",
  "...............KKKKK...KKKKK..................",
];
const BODY_W = BODY[0].length;
const BODY_H = BODY.length;

/** The white feathered wing on her angel side and the bat wing on her daemon side. */
const WING_L: Prop = { x: 0, y: 25, map: [
    ".........KK....",
    ".......KKFfK...",
    ".....KKfFFFFK..",
    "....KFFFffFFFK.",
    "...KffFFFFffFFK",
    "..KFFFffFFFFffK",
    ".KffFFFFffFFFFK",
    "KFFFffFFFFffFFK",
    "KffFFFffFFFFffK",
    "KeefFFFFffFFFK.",
    "KffFffFFFFffK..",
    "KeeFFFffFFFK...",
    "KfffFFFFffK....",
    "KeeFffFFFK.....",
    "KffFFFffK......",
    ".KeeFFKK.......",
    ".KfffK.........",
    "..KKK..........",
  ] };
const WING_R: Prop = { x: 30, y: 24, map: [
    ".............KK.",
    "...........KKJjK",
    ".........KKJjjXK",
    ".......KKJJjXXXK",
    ".....KKJJjjXXXXK",
    "...KKJJXjXXXXXXK",
    "..KJJXXjXXXXXXXK",
    ".KJXXjjXXXXXXXXK",
    "KJXXjjjjjjXXXXXK",
    "KXjjjXXXXXjjjjjK",
    "KjXXXjjjXXXXXXK.",
    "KXjjjXXKjjXXXK..",
    "KXXXXjK.KXjjK...",
    "KXXXKK...KXK....",
    ".KKK......K.....",
  ] };
const WINGS = [WING_L, WING_R];

/** The halo, tilted down to her angel side. */
const HALO: Prop = { x: 3, y: 1, map: [
    "...........555555..",
    "........555EEETTT5.",
    ".......5EEEE5555TT5",
    ".....55EE555....5T5",
    "....5EE55......5TT5",
    "...5EE5.......5TT5.",
    "..5EE5.......5TT5..",
    ".5TE5.......5TT5...",
    "5TT5......55TT5....",
    "5T5....555TT55.....",
    "5TT5555TTTT5.......",
    ".5TTTTTT555........",
    "..555555...........",
  ] };

// Her eyes: open (lashes, iris, shine), shut (resting lines) or happy (arches).
type Px = { x: number; y: number; w?: number; c?: string };
const EYES_OPEN: Px[] = [{ x: 13, y: 17, c: "K" }, { x: 29, y: 17, c: "K" }, { x: 13, y: 18, w: 8, c: "K" }, { x: 22, y: 18, w: 8, c: "K" }, { x: 14, y: 19, c: "K" }, { x: 15, y: 19, w: 5, c: "a" }, { x: 23, y: 19, w: 5, c: "q" }, { x: 28, y: 19, c: "K" }, { x: 15, y: 20, c: "a" }, { x: 16, y: 20, w: 2, c: "Y" }, { x: 18, y: 20, c: "A" }, { x: 19, y: 20, c: "a" }, { x: 23, y: 20, c: "q" }, { x: 24, y: 20, w: 2, c: "Y" }, { x: 26, y: 20, c: "M" }, { x: 27, y: 20, c: "q" }, { x: 15, y: 21, c: "A" }, { x: 16, y: 21, w: 2, c: "Y" }, { x: 18, y: 21, c: "a" }, { x: 19, y: 21, c: "A" }, { x: 23, y: 21, c: "M" }, { x: 24, y: 21, w: 2, c: "Y" }, { x: 26, y: 21, c: "q" }, { x: 27, y: 21, c: "M" }, { x: 15, y: 22, w: 2, c: "A" }, { x: 17, y: 22, w: 2, c: "a" }, { x: 19, y: 22, c: "A" }, { x: 23, y: 22, w: 2, c: "M" }, { x: 25, y: 22, w: 2, c: "q" }, { x: 27, y: 22, c: "M" }, { x: 15, y: 23, w: 2, c: "A" }, { x: 17, y: 23, c: "a" }, { x: 18, y: 23, c: "Z" }, { x: 19, y: 23, c: "A" }, { x: 23, y: 23, w: 2, c: "M" }, { x: 25, y: 23, c: "q" }, { x: 26, y: 23, c: "4" }, { x: 27, y: 23, c: "M" }, { x: 16, y: 24, w: 3, c: "Z" }, { x: 24, y: 24, w: 3, c: "4" }];
const EYES_SHUT: Px[] = [{ x: 14, y: 22, c: "K" }, { x: 19, y: 22, c: "K" }, { x: 22, y: 22, c: "K" }, { x: 27, y: 22, c: "K" }, { x: 15, y: 23, w: 4, c: "K" }, { x: 23, y: 23, w: 4, c: "K" }];
const EYES_HAPPY: Px[] = [{ x: 16, y: 21, w: 2, c: "K" }, { x: 24, y: 21, w: 2, c: "K" }, { x: 15, y: 22, c: "K" }, { x: 18, y: 22, c: "K" }, { x: 23, y: 22, c: "K" }, { x: 26, y: 22, c: "K" }, { x: 14, y: 23, c: "K" }, { x: 19, y: 23, c: "K" }, { x: 22, y: 23, c: "K" }, { x: 27, y: 23, c: "K" }];
const EYES: Record<"open" | "shut" | "happy", Px[]> = { open: EYES_OPEN, shut: EYES_SHUT, happy: EYES_HAPPY };
export type Eyes = keyof typeof EYES;

/** All of her in one map, wings, open eyes and halo too, for poses with more than one of her. */
const WHOLE = (() => {
  const grid = BODY.map((row) => row.split(""));
  const put = (x: number, y: number, c: string) => {
    if (c !== "." && grid[y]?.[x] !== undefined) grid[y][x] = c;
  };
  for (const w of WINGS) w.map.forEach((row, y) => [...row].forEach((c, x) => grid[w.y + y]?.[w.x + x] === "." && put(w.x + x, w.y + y, c)));
  for (const e of EYES_OPEN) for (let i = 0; i < (e.w ?? 1); i++) put(e.x + i, e.y, e.c ?? "K");
  HALO.map.forEach((row, y) => [...row].forEach((c, x) => put(HALO.x + x, HALO.y + y, c)));
  return grid.map((row) => row.join(""));
})();

const PROP_COLORS: Record<string, string> = {
  ...MARK_COLORS,
  Y: "#f5c542", // hard hat
  D: "#b8860b", // hat brim
  G: "var(--success)",
  Z: "var(--muted-foreground)",
  W: "var(--card)",
  R: "#e0313f", // devil horns
  r: "#ff8a5c", // horn tips, lit by the fire below
};

/** A prop map at twice the size, so the small props sit right beside her. */
const x2 = (map: string[]) =>
  map.flatMap((row) => {
    const wide = [...row].map((c) => c + c).join("");
    return [wide, wide];
  });

/** Her in miniature, 15 by 13: just her head, with the halo and horn. */
const MINI = [
  "..5555......K..",
  ".5TEET5....KhK.",
  "5T5KKKTT5KKKHK.",
  "55KCC1CCVV2VVK.",
  ".KCCCCCCVVVVVVK",
  "KCCcCCCCVVvVVVK",
  "KCCcsSSCVSSvVVK",
  "KCKKKKSSSKKKKVK",
  "KCCaYaSSSqYqVVK",
  "KCcaaZSSSq4qvVK",
  "KcccBSSKSSBvvvK",
  ".KddKsSSSsKxxK.",
  "..KK.KKKKK.KK..",
];

const DROP = x2(["T", "T"]);
// Devil horns, worn in place of the halo in the landing's underworld: a red one on her angel
// side, and her own horn glowing red.
const HORNS: Prop[] = [
  { map: [".K.....", "KrK....", "KrrK...", "KRRRK..", "KRRRRK.", "KRRRRK.", ".KRRRRK", ".KRRRRK", "..KRRRK"], x: 9, y: 0 },
  { map: [".....K.", "....KrK", "...KrrK", "..KRRRK", ".KRRRRK", ".KRRRRK", "KRRRRK.", "KRRRRK.", "KRRRK.."], x: 30, y: 0 },
];
const ZED = x2(["ZZZ", ".Z.", "ZZZ"]);
const HAND = [".KKK.", "KSSSK", "KSSSK", "KSSsK", ".KKK."];
// A padlock, big and outlined so it reads in front of her wing.
const LOCK = [
  "...KKKKKK...",
  "..KggggggK..",
  ".KgKKKKKKgK.",
  ".KgK....KgK.",
  ".KgK....KgK.",
  "KKKKKKKKKKKK",
  "KyYYYYYYYYDK",
  "KYYYYKKYYYDK",
  "KYYYYKKYYYDK",
  "KYYYYYKYYYDK",
  "KYYYYYYYYYDK",
  "KDDDDDDDDDDK",
  "KKKKKKKKKKKK",
];
const LOCK_COLORS: Record<string, string> = { K: "#2e1f57", g: "#d6d0e6", Y: "#f5c542", y: "#fff1a8", D: "#b8860b" };

/**
 * What the mascot is doing. Each pose is props around (or in front of) her, and maybe different
 * eyes. scale has no body of its own: three of her instead. flap makes her wings flap.
 */
const POSES = {
  plain: { props: [] as Prop[] },
  // Checking out a branch: she holds up a git branch.
  branch: { props: [{ map: x2(["T..T", "T..T", "T.T.", "TT..", "T...", "T..."]), x: 38, y: 38 }] },
  // Building: a hard hat over her halo (and horn).
  hardhat: { noHalo: true, props: [{ map: x2(["....YYYYYY....", "..YYYYYYYYYY..", ".YYYYYYYYYYYY.", "DDDDDDDDDDDDDD"]), x: 8, y: 0 }] },
  // Rolling out: her cloud rains.
  rain: { props: [8, 16, 24, 32].map((x, i) => ({ map: DROP, x, y: 58, className: "pixel-drip", delay: i * 0.18 })) },
  // Environment variables: a padlock.
  lock: { props: [{ map: LOCK, x: 31, y: 33, colors: LOCK_COLORS }] },
  // Scale out: three of her, the one at the back a little higher.
  scale: { noBody: true, props: [{ map: WHOLE, x: 18, y: 0, colors: GIRL_COLORS }, { map: WHOLE, x: 0, y: 6, colors: GIRL_COLORS }, { map: WHOLE, x: 36, y: 6, colors: GIRL_COLORS }] },
  // Volumes: she hugs a drive.
  drive: { props: [{ map: x2(["OOOOOOOOOO", "OLLLLLLLLO", "OLLLLLLGLO", "OOOOOOOOOO"]), x: 12, y: 38 }] },
  // Private networks: a string to a house.
  network: { props: [{ map: x2(["T.T.T"]), x: 44, y: 46 }, { map: x2(["...O...", "..OPO..", ".OPPPO.", "OOOOOOO", ".OTWTO.", ".OOOOO."]), x: 55, y: 38 }] },
  // Workers: asleep, working in the background.
  sleep: { eyes: "shut" as Eyes, props: [{ map: ZED, x: 36, y: 11, className: "pixel-zz" }, { map: ZED, x: 40, y: 3, className: "pixel-zz", delay: 0.9 }] },
  // Ready-made apps: she carries a database.
  database: { props: [{ map: x2([".OOOOOO.", "OLLLLLLO", "OOOOOOOO", "OTTTTTTO", "OOOOOOOO", "OTTTTTTO", ".OOOOOO."]), x: 14, y: 32 }] },
  // The underworld: her halo swapped for devil horns.
  devil: { noHalo: true, props: [...HORNS] },
  // Rising back to heaven: halo on, happy, wings flapping.
  angel: { eyes: "happy" as Eyes, flap: true, props: [] as Prop[] },
  // Waving: a hand that goes up and down.
  wave: { props: [{ map: HAND, x: 2, y: 19, colors: GIRL_COLORS, className: "pixel-wave-up" }, { map: HAND, x: 3, y: 24, colors: GIRL_COLORS, className: "pixel-wave-down" }] },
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
  return <>{px.map((e) => <rect key={`${e.x},${e.y}`} x={e.x} y={e.y} width={e.w ?? 1} height="1" fill={GIRL_COLORS[e.c ?? "K"]} />)}</>;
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
  { x: 2, y: 1, c: "r" }, { x: 2, y: 2, c: "R" },
  { x: 12, y: 1, c: "r" }, { x: 12, y: 2, c: "R" },
];

/**
 * Her miniature on its own, 15 by 13 pixels, for small spots: it reads better there than the whole
 * of her scaled down. horns swaps the halo for devil horns; shake shakes her head once.
 */
export function PixelMiniMascot({ horns, shake, className, style }: { horns?: boolean; shake?: boolean; className?: string; style?: React.CSSProperties }) {
  const map = horns ? MINI.map((row, y) => (y < 3 ? row.replace(/[TE5h]/g, ".") : row)) : MINI;
  return (
    <svg viewBox="0 -1 15 14" className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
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

/**
 * The miniature mascot peeking over a house's roof, then ducking behind it. delay staggers it.
 * The house is drawn at twice its size here, so she fits behind it.
 */
export function PeekingHouse({ delay = 0, className, style }: { delay?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 28 33" className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
      <g className="pixel-peek" style={{ animationDelay: `${delay}s` }}>
        <Pixels map={MINI} colors={GIRL_COLORS} x={6} y={1} />
      </g>
      <g transform="translate(0 13) scale(2)">
        <HousePixels x={0} y={0} lit />
      </g>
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
