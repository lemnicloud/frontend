// The sky behind the landing hero and the login page: three cloud banks rising from the bottom, clouds drifting across, and a
// few sparkles. Colors mix the primary into the page background, so
// it fits light and dark. Drawn on a 1440 by 800 canvas, anchored to the bottom and cropped at the
// sides. With reduced motion nothing moves.

const W = 1440;
const H = 800;

/** A seeded random number generator, so the banks look the same on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** A cloud bank: half-ellipse bumps along a baseline, from past the left edge to past the right. */
function bank(seed: number, base: number, width: [number, number], height: [number, number]) {
  const rand = seeded(seed);
  let x = -80;
  let d = `M ${x} ${H} L ${x} ${base}`;
  while (x < W + 80) {
    const w = width[0] + rand() * (width[1] - width[0]);
    const h = height[0] + rand() * (height[1] - height[0]);
    const y = base + (rand() - 0.5) * 24;
    d += ` A ${w / 2} ${h} 0 0 1 ${x + w} ${y}`;
    x += w;
  }
  return `${d} L ${x} ${H} Z`;
}

const banks = [
  { d: bank(7, 520, [160, 280], [70, 130]), fill: "url(#sky-back)", className: "sky-sway", delay: 0 },
  { d: bank(19, 620, [130, 220], [55, 100]), fill: "url(#sky-mid)", className: "sky-sway", delay: -11 },
  { d: bank(31, 710, [110, 180], [40, 75]), fill: "var(--background)", className: undefined, delay: 0 },
];

const CLOUD = "M 10 80 a 26 26 0 0 1 14 -46 a 36 36 0 0 1 62 -16 a 42 42 0 0 1 72 18 a 24 24 0 0 1 32 44 Z";

// Drifting clouds: x and y on the canvas, scale, seconds per crossing, and opacity.
const drifting = [
  { x: 120, y: 90, s: 0.9, t: 140, o: 0.7 },
  { x: 560, y: 210, s: 0.55, t: 110, o: 0.55 },
  { x: 900, y: 60, s: 0.7, t: 170, o: 0.6 },
  { x: 1260, y: 300, s: 0.45, t: 95, o: 0.45 },
];

// Sparkles as x, y, size, delay in seconds.
const sparkles: [number, number, number, number][] = [
  [260, 160, 7, 0], [470, 70, 5, 1.6], [760, 140, 6, 0.8], [1010, 250, 5, 2.4], [1350, 110, 7, 1.2], [640, 330, 4, 3.1],
];
const SPARKLE = "M 0 -1 L 0.22 -0.22 L 1 0 L 0.22 0.22 L 0 1 L -0.22 0.22 L -1 0 L -0.22 -0.22 Z";

// oklab, not oklch: the background's hue is 0, and an oklch mix would swing the purple toward pink.
const mix = (pct: number) => `color-mix(in oklab, var(--primary) ${pct}%, var(--background))`;

export function CloudSky() {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <linearGradient id="sky-air" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: mix(0), stopOpacity: 0 }} />
          <stop offset="1" style={{ stopColor: mix(10) }} />
        </linearGradient>
        <linearGradient id="sky-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: mix(16) }} />
          <stop offset="0.5" style={{ stopColor: mix(9) }} />
        </linearGradient>
        <linearGradient id="sky-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: mix(9) }} />
          <stop offset="0.5" style={{ stopColor: mix(4) }} />
        </linearGradient>
        <linearGradient id="sky-puff" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: mix(4) }} />
          <stop offset="1" style={{ stopColor: mix(18) }} />
        </linearGradient>
        <path id="sky-cloud" d={CLOUD} />
      </defs>

      <rect width={W} height={H} fill="url(#sky-air)" />

      {sparkles.map(([x, y, r, delay]) => (
        <path key={`${x},${y}`} d={SPARKLE} transform={`translate(${x} ${y}) scale(${r})`} className="sky-twinkle" style={{ fill: "var(--brand-turquoise)", animationDelay: `${delay}s` }} />
      ))}

      {drifting.map((c) => (
        <g key={c.x} className="sky-drift" style={{ ["--x" as string]: `${c.x}px`, animationDuration: `${c.t}s`, animationDelay: `${-c.t * (c.x / W)}s` }}>
          <use href="#sky-cloud" transform={`translate(${c.x} ${c.y}) scale(${c.s})`} fill="url(#sky-puff)" opacity={c.o} />
        </g>
      ))}

      {banks.map((b, i) => (
        <path key={i} d={b.d} fill={b.fill} className={b.className} style={b.delay ? { animationDelay: `${b.delay}s` } : undefined} />
      ))}
    </svg>
  );
}

/** One cloud with the mark's halo bobbing over it, to peek over the top edge of the hero card. */
export function AngelCloud({ className }: { className?: string }) {
  // Room above the halo for its stroke and for the bob, which would otherwise clip the ring.
  return (
    <svg viewBox="0 -36 200 116" preserveAspectRatio="xMidYMax meet" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="angel-puff" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: mix(10) }} />
          <stop offset="1" style={{ stopColor: mix(30) }} />
        </linearGradient>
      </defs>
      <path d={CLOUD} fill="url(#angel-puff)" />
      <g className="sky-bob">
        <ellipse cx="96" cy="-10" rx="40" ry="8" fill="none" strokeWidth="5" style={{ stroke: "var(--brand-turquoise)" }} />
      </g>
    </svg>
  );
}
