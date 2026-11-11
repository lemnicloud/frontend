/** A faint star field and a low pixel horizon for the console sidebar. */
const STARS: { x: number; y: number; s: number; o: number }[] = [
  { x: 14, y: 22, s: 1, o: 0.28 },
  { x: 42, y: 36, s: 1, o: 0.4 },
  { x: 88, y: 18, s: 2, o: 0.32 },
  { x: 126, y: 48, s: 1, o: 0.22 },
  { x: 28, y: 74, s: 1, o: 0.35 },
  { x: 68, y: 92, s: 1, o: 0.2 },
  { x: 112, y: 80, s: 1, o: 0.45 },
  { x: 148, y: 110, s: 1, o: 0.25 },
  { x: 20, y: 128, s: 2, o: 0.3 },
  { x: 96, y: 140, s: 1, o: 0.18 },
  { x: 54, y: 162, s: 1, o: 0.38 },
  { x: 132, y: 176, s: 1, o: 0.26 },
  { x: 8, y: 198, s: 1, o: 0.2 },
  { x: 76, y: 210, s: 2, o: 0.22 },
  { x: 118, y: 228, s: 1, o: 0.4 },
  { x: 36, y: 250, s: 1, o: 0.24 },
  { x: 150, y: 268, s: 1, o: 0.3 },
  { x: 62, y: 292, s: 1, o: 0.18 },
  { x: 100, y: 312, s: 1, o: 0.34 },
  { x: 18, y: 336, s: 2, o: 0.2 },
  { x: 84, y: 354, s: 1, o: 0.28 },
  { x: 140, y: 372, s: 1, o: 0.22 },
  { x: 48, y: 400, s: 1, o: 0.16 },
  { x: 108, y: 424, s: 1, o: 0.3 },
  { x: 24, y: 448, s: 1, o: 0.2 },
  { x: 72, y: 470, s: 1, o: 0.14 },
  { x: 128, y: 492, s: 1, o: 0.22 },
  { x: 40, y: 520, s: 1, o: 0.12 },
  { x: 92, y: 546, s: 1, o: 0.16 },
];

const TWINKLES: { x: number; y: number; s: number; delay: string; dur: string }[] = [
  { x: 52, y: 58, s: 2, delay: "0s", dur: "5.6s" },
  { x: 124, y: 154, s: 2, delay: "-2.2s", dur: "7.2s" },
  { x: 30, y: 304, s: 1, delay: "-4.1s", dur: "6.4s" },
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

export function NightSky() {
  return (
    <div className="night-sky pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden>
      <svg viewBox="0 0 160 640" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" shapeRendering="crispEdges">
        {STARS.map((s, i) => (
          <rect key={`s${i}`} className="night-star" x={s.x} y={s.y} width={s.s} height={s.s} opacity={s.o} />
        ))}
        {TWINKLES.map((s, i) => (
          <rect key={`t${i}`} className="night-twinkle" x={s.x} y={s.y} width={s.s} height={s.s} style={{ animationDelay: s.delay, animationDuration: s.dur }} />
        ))}
        {CLOUD_BACK.map((c, i) => (
          <rect key={`cb${i}`} className="night-cloud-back" x={c.x} y={c.y} width={c.w} height="4" />
        ))}
        {CLOUD_FRONT.map((c, i) => (
          <rect key={`cf${i}`} className="night-cloud-front" x={c.x} y={c.y} width={c.w} height="6" />
        ))}
      </svg>
    </div>
  );
}
