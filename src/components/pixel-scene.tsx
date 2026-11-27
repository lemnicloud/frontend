import { pixelRuns } from "@/components/logo";
import { BODY_MID, CLOUD_BOTTOM, MASCOT_COLORS, MASCOT_SPRITES, MINI_HEAD, MINI_PANIC, MINI_SMITH, type MascotLayer } from "@/components/mascot-art";
import { cn } from "@/lib/utils";

// The landing page's pixel pieces: the mascot in her poses, the houses services live in, and
// small clouds. Everything is drawn on a pixel grid with crisp edges, and moves in whole pixels.
// With reduced motion nothing moves.

// --- Mascot --------------------------------------------------------------------------------

// The mascot (docs/mascot.md): a chibi girl, half angel and half daemon, on a cloud. Her poses are
// drawn by dev/mascot/draw.ts into components/mascot-art.ts, so change her there. Each pose is
// layers: what never moves, then the two frames of each animation (a blink, a wave, a flap, a
// hammer), which CSS swaps (px-blink-*, px-toggle-*, px-flap-* in theme.css), then props that move
// on their own (rain, Zs, a twinkle).

export type Pose = keyof typeof MASCOT_SPRITES;

/** A pixel map as one path per color, so a pose is a handful of elements, not hundreds of rects. */
function paths(map: string[], colors: Record<string, string>, x = 0, y = 0) {
  const byFill = new Map<string, string>();
  for (const r of pixelRuns(map, colors)) byFill.set(r.fill, `${byFill.get(r.fill) ?? ""}M${r.x + x} ${r.y + y}h${r.w}v1h-${r.w}z`);
  return [...byFill];
}

const layerPaths = new Map<MascotLayer, [string, string][]>();
function LayerPixels({ layer }: { layer: MascotLayer }) {
  let p = layerPaths.get(layer);
  if (!p) layerPaths.set(layer, (p = paths(layer.rows, MASCOT_COLORS, layer.x, layer.y)));
  return (
    <g className={layer.cls} style={layer.delay ? { animationDelay: `${layer.delay}s` } : undefined}>
      {p.map(([fill, d]) => <path key={fill} d={d} fill={fill} />)}
    </g>
  );
}

/** The mascot as SVG content in mascot pixels, for use inside a larger pixel drawing. She bobs. */
export function MascotPixels({ pose = "plain" }: { pose?: Pose }) {
  return (
    <g className="pixel-bob">
      {MASCOT_SPRITES[pose].layers.map((l, i) => <LayerPixels key={i} layer={l} />)}
    </g>
  );
}

/**
 * The mascot on her own, in a pose. hop makes her jump when an ancestor marked group is hovered,
 * or one marked hop-on-link holds a hovered link. shake makes her shake her head once (change its
 * key to shake again).
 */
export function PixelMascot({ pose = "plain", hop, shake, className, style }: { pose?: Pose; hop?: boolean; shake?: boolean; className?: string; style?: React.CSSProperties }) {
  const { w, h } = MASCOT_SPRITES[pose];
  // A pixel of room above for the bob, and two more for a hop.
  const top = hop ? 3 : 1;
  return (
    <svg viewBox={`0 ${-top} ${w} ${h + top}`} className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
      <g className={cn(hop && "pixel-hop", shake && "pixel-shake")}>
        <MascotPixels pose={pose} />
      </g>
    </svg>
  );
}

/** How many mascot pixels tall PixelMascot draws a pose, so it can be sized in whole pixels. */
export function poseHeight(pose: Pose, hop = false) {
  return MASCOT_SPRITES[pose].h + (hop ? 3 : 1);
}

/**
 * Where to put PixelMascot's top left corner, in mascot pixels, so the bottom middle of her cloud
 * lands on a spot. Poses differ in their props, so this keeps her body still when the pose changes.
 */
export function poseAnchor(pose: Pose, hop = false) {
  const { ox, oy } = MASCOT_SPRITES[pose];
  return { left: -(ox + BODY_MID), top: -(oy + CLOUD_BOTTOM + 1) - (hop ? 3 : 1) };
}

/**
 * Her head on its own, 16 by 13 pixels, for small spots: it reads better there than the whole of
 * her scaled down. panic squeezes her eyes shut, with a wail and a sweat drop; shake shakes her
 * head once.
 */
export function PixelMiniMascot({ panic, shake, className, style }: { panic?: boolean; shake?: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 -1 16 14" className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
      <g className={cn("pixel-bob", shake && "pixel-shake")}>
        {paths(panic ? MINI_PANIC : MINI_HEAD, MASCOT_COLORS).map(([fill, d]) => <path key={fill} d={d} fill={fill} />)}
      </g>
    </svg>
  );
}

/** Her as the forge's smith, 16 by 21: standing, a hard hat on, her horn through it. For the hero's heaven gate. */
export function SmithPixels() {
  return <g className="pixel-bob">{paths(MINI_SMITH, MASCOT_COLORS).map(([fill, d]) => <path key={fill} d={d} fill={fill} />)}</g>;
}

/**
 * A house with her head behind it: up, she peeks over the roof; otherwise she's ducked out of
 * sight. The house is drawn at twice its size here, so she fits behind it.
 */
export function PeekingHouse({ up, className, style }: { up: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 28 33" className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
      <g className="pixel-peek" style={{ transform: up ? "none" : "translateY(18px)" }}>
        {paths(MINI_HEAD, MASCOT_COLORS, 6, 1).map(([fill, d]) => <path key={fill} d={d} fill={fill} />)}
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
