import { useEffect, useRef, useState, type CSSProperties } from "react";
import { PixelHorizon } from "@/components/pixel-horizon";

/** A faint star field for the console sidebar; its cloud sea is pixel-horizon.tsx. */
type Star = {
  x: number;
  y: number;
  s: number;
  min: number;
  max: number;
  dur: string;
  delay: string;
  sparkle?: boolean;
};

type Layer = { id: "far" | "mid" | "near"; stars: Star[] };

// Most stars twinkle. Durations (2.5–6s) and delays are unique so the field never syncs.
// Smaller, dimmer stars sit on the far (slower) layer; brighter ones are nearer.
const LAYERS: Layer[] = [
  {
    id: "far",
    stars: [
      { x: 14, y: 22, s: 1, min: 0.25, max: 0.7, dur: "3.4s", delay: "-0.7s" },
      { x: 126, y: 48, s: 1, min: 0.25, max: 0.75, dur: "2.8s", delay: "-1.4s" },
      { x: 68, y: 92, s: 1, min: 0.25, max: 0.65, dur: "3.9s", delay: "-0.3s" },
      { x: 96, y: 140, s: 1, min: 0.25, max: 0.7, dur: "3.1s", delay: "-4.6s" },
      { x: 8, y: 198, s: 1, min: 0.25, max: 0.65, dur: "5.3s", delay: "-2.0s" },
      { x: 36, y: 250, s: 1, min: 0.25, max: 0.7, dur: "2.9s", delay: "-4.2s" },
      { x: 62, y: 292, s: 1, min: 0.25, max: 0.65, dur: "3.3s", delay: "-2.6s" },
      { x: 140, y: 372, s: 1, min: 0.25, max: 0.7, dur: "4.6s", delay: "-4.8s" },
      { x: 48, y: 400, s: 1, min: 0.25, max: 0.65, dur: "3.8s", delay: "-0.2s" },
      { x: 24, y: 448, s: 1, min: 0.25, max: 0.7, dur: "3.0s", delay: "-5.6s" },
      { x: 72, y: 470, s: 1, min: 0.25, max: 0.6, dur: "4.4s", delay: "-1.3s" },
      { x: 40, y: 520, s: 1, min: 0.25, max: 0.6, dur: "5.2s", delay: "-0.8s" },
      { x: 92, y: 546, s: 1, min: 0.25, max: 0.65, dur: "3.7s", delay: "-4.0s" },
    ],
  },
  {
    id: "mid",
    stars: [
      { x: 42, y: 36, s: 1, min: 0.25, max: 0.9, dur: "4.7s", delay: "-2.2s" },
      { x: 28, y: 74, s: 1, min: 0.25, max: 0.9, dur: "5.1s", delay: "-3.3s" },
      { x: 148, y: 110, s: 1, min: 0.25, max: 0.8, dur: "6.0s", delay: "-2.8s" },
      { x: 54, y: 162, s: 1, min: 0.25, max: 0.9, dur: "4.9s", delay: "-0.9s" },
      { x: 132, y: 176, s: 1, min: 0.25, max: 0.8, dur: "2.6s", delay: "-3.7s" },
      { x: 118, y: 228, s: 1, min: 0.25, max: 0.9, dur: "4.5s", delay: "-1.8s" },
      { x: 150, y: 268, s: 1, min: 0.25, max: 0.85, dur: "5.7s", delay: "-0.4s" },
      { x: 100, y: 312, s: 1, min: 0.25, max: 0.9, dur: "4.1s", delay: "-5.2s" },
      { x: 84, y: 354, s: 1, min: 0.25, max: 0.8, dur: "2.7s", delay: "-1.6s" },
      { x: 108, y: 424, s: 1, min: 0.25, max: 0.9, dur: "5.9s", delay: "-2.4s" },
      { x: 128, y: 492, s: 1, min: 0.25, max: 0.85, dur: "2.5s", delay: "-3.5s" },
      { x: 30, y: 304, s: 1, min: 0.25, max: 0.9, dur: "3.5s", delay: "-4.9s" },
    ],
  },
  {
    id: "near",
    stars: [
      { x: 88, y: 18, s: 2, min: 0.3, max: 1, dur: "5.5s", delay: "-4.1s", sparkle: true },
      { x: 112, y: 80, s: 1, min: 0.25, max: 1, dur: "4.3s", delay: "-5.0s" },
      { x: 20, y: 128, s: 2, min: 0.28, max: 0.95, dur: "5.8s", delay: "-1.1s", sparkle: true },
      { x: 76, y: 210, s: 2, min: 0.25, max: 0.85, dur: "3.6s", delay: "-5.4s" },
      { x: 18, y: 336, s: 2, min: 0.28, max: 1, dur: "5.4s", delay: "-3.0s", sparkle: true },
      { x: 52, y: 58, s: 2, min: 0.3, max: 1, dur: "5.0s", delay: "-2.9s", sparkle: true },
      { x: 124, y: 154, s: 2, min: 0.28, max: 0.95, dur: "4.2s", delay: "-0.5s" },
    ],
  },
];

// A 2×2 tile of the 160×640 field, so a drift of one tile loops without a jump.
const TILES = [
  { dx: 0, dy: 0 },
  { dx: 160, dy: 0 },
  { dx: 0, dy: 640 },
  { dx: 160, dy: 640 },
];

function starStyle(s: Star): CSSProperties {
  return {
    ["--star-dur" as string]: s.dur,
    ["--star-delay" as string]: s.delay,
    ["--star-min" as string]: String(s.min),
    ["--star-max" as string]: String(s.max),
  };
}

function StarGroup({ star, tx, ty }: { star: Star; tx: number; ty: number }) {
  const x = star.x + tx;
  const y = star.y + ty;
  const style = starStyle(star);
  return (
    <g>
      <rect className="night-star" x={x} y={y} width={star.s} height={star.s} style={style} />
      {star.sparkle && (
        <>
          <rect className="night-plus" x={x - 1} y={y} width={1} height={star.s} style={style} />
          <rect className="night-plus" x={x + star.s} y={y} width={1} height={star.s} style={style} />
          <rect className="night-plus" x={x} y={y - 1} width={star.s} height={1} style={style} />
          <rect className="night-plus" x={x} y={y + star.s} width={star.s} height={1} style={style} />
        </>
      )}
    </g>
  );
}

/** The star field, without the clouds (pixel-horizon.tsx draws those at a fixed size). */
export function NightSkyScene({ shooting = true }: { shooting?: boolean } = {}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 160 640"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 size-full"
      shapeRendering="crispEdges"
    >
      {LAYERS.map((layer) => (
        <g key={layer.id} className={`night-layer night-layer-${layer.id}`}>
          {TILES.map((tile) => (
            <g key={`${tile.dx}-${tile.dy}`}>
              {layer.stars.map((star, i) => (
                <StarGroup key={i} star={star} tx={tile.dx} ty={tile.dy} />
              ))}
            </g>
          ))}
        </g>
      ))}
      {/* A rare, short pixel streak. The 20s cycle keeps it from competing with the page. */}
      {shooting && (
        <g className="night-shoot">
          <rect x="0" y="0" width="2" height="1" opacity="0.9" />
          <rect x="-3" y="1" width="2" height="1" opacity="0.45" />
          <rect x="-6" y="2" width="1" height="1" opacity="0.2" />
        </g>
      )}
    </svg>
  );
}

/** The star field's width at the scale every sidebar shows it (16rem). */
const SKY_TILE_PX = 256;

/**
 * The sidebar's sky: the star field, and the pixel cloud sea along the bottom. A sidebar is
 * one 16rem field. A wider pane (the landing rail on very wide screens) gets more fields side
 * by side, every other one mirrored so the repeat doesn't show and the seams line up, instead
 * of one field blown up. Only the first has the shooting star.
 */
export function NightSky() {
  const ref = useRef<HTMLDivElement>(null);
  const [fields, setFields] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setFields(Math.max(1, Math.ceil(e.contentRect.width / SKY_TILE_PX))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="night-sky pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 flex">
        {Array.from({ length: fields }, (_, i) => (
          <div key={i} className="relative h-full shrink-0" style={{ width: SKY_TILE_PX, transform: i % 2 ? "scaleX(-1)" : undefined }}>
            <NightSkyScene shooting={i === 0} />
          </div>
        ))}
      </div>
      <PixelHorizon />
    </div>
  );
}
