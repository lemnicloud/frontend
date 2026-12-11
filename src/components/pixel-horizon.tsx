import { useId } from "react";

// The pixel cloud sea at the foot of the night sky (the console sidebar, the landing rail, the
// OAuth page and, as a repeating background tile, the API reference). It is drawn at a fixed
// size, HORIZON_SCALE screen pixels per art pixel, and repeats sideways, so it never stretches
// however wide the pane is. Two layers of round cumulus tops: a dim, taller one at the back and
// a brighter one in front with a lit rim, each drifting at its own pace (night-sky.css).
// user-docs/src/components/NightSky.jsx keeps a copy of this generator; change both together.

/** Screen pixels per art pixel. */
export const HORIZON_SCALE = 2;
/** The repeating tile, in art pixels. */
export const HORIZON_W = 120;
export const HORIZON_H = 26;

/** A dome: its centre column and radius, in art pixels. */
type Bump = [cx: number, r: number];

const BACK: Bump[] = [
  [8, 11],
  [29, 7],
  [47, 13],
  [69, 9],
  [87, 12],
  [107, 8],
];
const FRONT: Bump[] = [
  [0, 7],
  [15, 5],
  [27, 8],
  [41, 5],
  [54, 7],
  [65, 4],
  [77, 8],
  [92, 6],
  [103, 7],
  [114, 5],
];

/** Each column's height: a base, plus the tallest dome over it. Domes wrap at the tile's edges.
    Distances run from the column's middle to the dome's centre line (between two columns), so
    every dome has a flat two-pixel crown instead of a one-pixel spike. */
function heights(bumps: Bump[], base: number, squash: number) {
  return Array.from({ length: HORIZON_W }, (_, x) => {
    let top = 0;
    for (const [cx, r] of bumps) {
      const dx = Math.abs(x + 0.5 - cx);
      const d = Math.min(dx, HORIZON_W - dx);
      if (d < r) top = Math.max(top, Math.floor(Math.sqrt(r * r - d * d) * squash));
    }
    return base + top;
  });
}

/** Columns of equal height merged into one rectangle each, down to the bottom (or `depth` deep). */
function columns(hs: number[], depth?: number) {
  let d = "";
  for (let x = 0; x < hs.length; ) {
    let end = x + 1;
    while (end < hs.length && hs[end] === hs[x]) end++;
    const w = end - x;
    const v = depth ?? hs[x];
    d += `M${x} ${HORIZON_H - hs[x]}h${w}v${v}h${-w}z`;
    x = end;
  }
  return d;
}

const backHeights = heights(BACK, 5, 1);
const frontHeights = heights(FRONT, 3, 0.9);

/** The tile's three shapes, in art pixels: the back layer, the front layer and the front's lit rim. */
export const HORIZON_PATHS = {
  back: columns(backHeights),
  front: columns(frontHeights),
  rim: columns(frontHeights, 1),
};

const TILE_PX = HORIZON_W * HORIZON_SCALE;
const HEIGHT_PX = HORIZON_H * HORIZON_SCALE;

/** The cloud sea along the bottom of its (positioned) parent, as wide as the parent. */
export function PixelHorizon() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const back = `${id}-horizon-back`;
  const front = `${id}-horizon-front`;
  return (
    <svg
      className="night-horizon pointer-events-none absolute inset-x-0 bottom-0 w-full overflow-hidden"
      height={HEIGHT_PX}
      shapeRendering="crispEdges"
      style={{ ["--horizon-tile" as string]: `${TILE_PX}px` }}
      aria-hidden
    >
      <defs>
        <pattern id={back} width={TILE_PX} height={HEIGHT_PX} patternUnits="userSpaceOnUse">
          <path className="night-cloud-back" d={HORIZON_PATHS.back} transform={`scale(${HORIZON_SCALE})`} />
        </pattern>
        <pattern id={front} width={TILE_PX} height={HEIGHT_PX} patternUnits="userSpaceOnUse">
          <path className="night-cloud-front" d={HORIZON_PATHS.front} transform={`scale(${HORIZON_SCALE})`} />
          <path className="night-cloud-rim" d={HORIZON_PATHS.rim} transform={`scale(${HORIZON_SCALE})`} />
        </pattern>
      </defs>
      {/* Wider than any pane by a tile, so the drift of one tile never shows an edge. */}
      <rect className="night-horizon-back" width={4096 + TILE_PX} height={HEIGHT_PX} fill={`url(#${back})`} />
      <rect className="night-horizon-front" width={4096 + TILE_PX} height={HEIGHT_PX} fill={`url(#${front})`} />
    </svg>
  );
}

/**
 * One tile of the cloud sea as a standalone SVG, for a CSS background that repeats it sideways
 * (the API reference's menu). Each layer is drawn twice side by side and drifts by one tile
 * inside the tile's own frame, so the repeated tiles move together without a seam.
 */
export function HorizonTile() {
  const twice = (d: string, className: string) => (
    <g className={className} transform={`scale(${HORIZON_SCALE})`}>
      <path d={d} />
      <path d={d} transform={`translate(${HORIZON_W} 0)`} />
    </g>
  );
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={TILE_PX}
      height={HEIGHT_PX}
      shapeRendering="crispEdges"
      style={{ ["--horizon-tile" as string]: `${TILE_PX}px` }}
    >
      <g className="night-horizon-back">{twice(HORIZON_PATHS.back, "night-cloud-back")}</g>
      <g className="night-horizon-front">
        {twice(HORIZON_PATHS.front, "night-cloud-front")}
        {twice(HORIZON_PATHS.rim, "night-cloud-rim")}
      </g>
    </svg>
  );
}
