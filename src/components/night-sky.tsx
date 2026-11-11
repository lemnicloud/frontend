import type { CSSProperties } from "react";

/** A faint star field and a low pixel horizon for the console sidebar. */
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

// Most stars twinkle. Durations (2.5–6s) and delays are unique so the field never syncs.
const STARS: Star[] = [
  { x: 14, y: 22, s: 1, min: 0.25, max: 0.8, dur: "3.4s", delay: "-0.7s" },
  { x: 42, y: 36, s: 1, min: 0.25, max: 0.95, dur: "4.7s", delay: "-2.2s" },
  { x: 88, y: 18, s: 2, min: 0.3, max: 1, dur: "5.5s", delay: "-4.1s", sparkle: true },
  { x: 126, y: 48, s: 1, min: 0.25, max: 0.75, dur: "2.8s", delay: "-1.4s" },
  { x: 28, y: 74, s: 1, min: 0.25, max: 0.9, dur: "5.1s", delay: "-3.3s" },
  { x: 68, y: 92, s: 1, min: 0.25, max: 0.7, dur: "3.9s", delay: "-0.3s" },
  { x: 112, y: 80, s: 1, min: 0.25, max: 1, dur: "4.3s", delay: "-5.0s" },
  { x: 148, y: 110, s: 1, min: 0.25, max: 0.8, dur: "6.0s", delay: "-2.8s" },
  { x: 20, y: 128, s: 2, min: 0.28, max: 0.95, dur: "5.8s", delay: "-1.1s", sparkle: true },
  { x: 96, y: 140, s: 1, min: 0.25, max: 0.7, dur: "3.1s", delay: "-4.6s" },
  { x: 54, y: 162, s: 1, min: 0.25, max: 0.9, dur: "4.9s", delay: "-0.9s" },
  { x: 132, y: 176, s: 1, min: 0.25, max: 0.8, dur: "2.6s", delay: "-3.7s" },
  { x: 8, y: 198, s: 1, min: 0.25, max: 0.7, dur: "5.3s", delay: "-2.0s" },
  { x: 76, y: 210, s: 2, min: 0.25, max: 0.85, dur: "3.6s", delay: "-5.4s" },
  { x: 118, y: 228, s: 1, min: 0.25, max: 0.95, dur: "4.5s", delay: "-1.8s" },
  { x: 36, y: 250, s: 1, min: 0.25, max: 0.75, dur: "2.9s", delay: "-4.2s" },
  { x: 150, y: 268, s: 1, min: 0.25, max: 0.85, dur: "5.7s", delay: "-0.4s" },
  { x: 62, y: 292, s: 1, min: 0.25, max: 0.7, dur: "3.3s", delay: "-2.6s" },
  { x: 100, y: 312, s: 1, min: 0.25, max: 0.9, dur: "4.1s", delay: "-5.2s" },
  { x: 18, y: 336, s: 2, min: 0.28, max: 1, dur: "5.4s", delay: "-3.0s", sparkle: true },
  { x: 84, y: 354, s: 1, min: 0.25, max: 0.8, dur: "2.7s", delay: "-1.6s" },
  { x: 140, y: 372, s: 1, min: 0.25, max: 0.75, dur: "4.6s", delay: "-4.8s" },
  { x: 48, y: 400, s: 1, min: 0.25, max: 0.7, dur: "3.8s", delay: "-0.2s" },
  { x: 108, y: 424, s: 1, min: 0.25, max: 0.9, dur: "5.9s", delay: "-2.4s" },
  { x: 24, y: 448, s: 1, min: 0.25, max: 0.75, dur: "3.0s", delay: "-5.6s" },
  { x: 72, y: 470, s: 1, min: 0.25, max: 0.65, dur: "4.4s", delay: "-1.3s" },
  { x: 128, y: 492, s: 1, min: 0.25, max: 0.85, dur: "2.5s", delay: "-3.5s" },
  { x: 40, y: 520, s: 1, min: 0.25, max: 0.65, dur: "5.2s", delay: "-0.8s" },
  { x: 92, y: 546, s: 1, min: 0.25, max: 0.7, dur: "3.7s", delay: "-4.0s" },
  { x: 52, y: 58, s: 2, min: 0.3, max: 1, dur: "5.0s", delay: "-2.9s", sparkle: true },
  { x: 124, y: 154, s: 2, min: 0.28, max: 0.95, dur: "4.2s", delay: "-0.5s" },
  { x: 30, y: 304, s: 1, min: 0.25, max: 0.9, dur: "3.5s", delay: "-4.9s" },
];

// A low, sparse pixel horizon, sitting at the foot of the 640-tall view box.
const CLOUD_BACK: { x: number; y: number; w: number }[] = [
  { x: 0, y: 604, w: 18 },
  { x: 22, y: 602, w: 10 },
  { x: 36, y: 606, w: 16 },
  { x: 58, y: 604, w: 8 },
  { x: 70, y: 608, w: 22 },
  { x: 96, y: 606, w: 14 },
  { x: 114, y: 602, w: 18 },
  { x: 136, y: 606, w: 24 },
];
const CLOUD_FRONT: { x: number; y: number; w: number }[] = [
  { x: 0, y: 614, w: 28 },
  { x: 24, y: 612, w: 14 },
  { x: 40, y: 616, w: 20 },
  { x: 62, y: 618, w: 30 },
  { x: 94, y: 614, w: 16 },
  { x: 112, y: 618, w: 48 },
  { x: 0, y: 624, w: 160 },
  { x: 0, y: 630, w: 160 },
  { x: 0, y: 636, w: 160 },
];

function starStyle(s: Star): CSSProperties {
  return {
    ["--star-dur" as string]: s.dur,
    ["--star-delay" as string]: s.delay,
    ["--star-min" as string]: String(s.min),
    ["--star-max" as string]: String(s.max),
  };
}

export function NightSky() {
  return (
    <div className="night-sky pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden>
      <svg viewBox="0 0 160 640" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" shapeRendering="crispEdges">
        {STARS.map((s, i) => (
          <g key={`s${i}`}>
            <rect className="night-star" x={s.x} y={s.y} width={s.s} height={s.s} style={starStyle(s)} />
            {s.sparkle && (
              <>
                <rect className="night-plus" x={s.x - 1} y={s.y} width={1} height={s.s} style={starStyle(s)} />
                <rect className="night-plus" x={s.x + s.s} y={s.y} width={1} height={s.s} style={starStyle(s)} />
                <rect className="night-plus" x={s.x} y={s.y - 1} width={s.s} height={1} style={starStyle(s)} />
                <rect className="night-plus" x={s.x} y={s.y + s.s} width={s.s} height={1} style={starStyle(s)} />
              </>
            )}
          </g>
        ))}
        {CLOUD_BACK.map((c, i) => (
          <rect key={`cb${i}`} className="night-cloud-back" x={c.x} y={c.y} width={c.w} height="4" />
        ))}
        {CLOUD_FRONT.map((c, i) => (
          <rect key={`cf${i}`} className="night-cloud-front" x={c.x} y={c.y} width={c.w} height="6" />
        ))}
        {/* A rare, short pixel streak. The 20s cycle keeps it from competing with the page. */}
        <g className="night-shoot">
          <rect x="0" y="0" width="2" height="1" opacity="0.9" />
          <rect x="-3" y="1" width="2" height="1" opacity="0.45" />
          <rect x="-6" y="2" width="1" height="1" opacity="0.2" />
        </g>
      </svg>
    </div>
  );
}
