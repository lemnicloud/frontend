/**
 * The angelbase mark: a puffy pixel cloud with a halo. Drawn with crisp edges, so it stays
 * sharp at any size; the halo follows the theme's turquoise. MARK is the map, one character per
 * pixel (T halo, O outline, P cloud, L highlight, K eyes and mouth, B blush). The landing's
 * mascot (components/pixel-scene.tsx) is drawn on its own, and borrows these colors for her props.
 *
 * landing.html carries the same drawing inline, and public/favicon.svg a 16x16 version with
 * only the eyes. Change all three together.
 */
export const MARK = [
  ".......TTTTTT.......",
  "......T......T......",
  ".......TTTTTT.......",
  "....................",
  "........OOOO........",
  "......OOPPPPOO......",
  ".....OPLLPPPPPO.OO..",
  "..OO.OPLPPPPPPPOPPO.",
  ".OPPOPPPPPPPPPPPPPO.",
  "OPPPPPPKPPPPKPPPPPPO",
  "OPPPPBPPPPPPPPBPPPPO",
  "OPPPPPPPPKKPPPPPPPPO",
  ".OOOOOOOOOOOOOOOOOO.",
];

export const MARK_COLORS: Record<string, string> = {
  T: "var(--brand-turquoise)",
  O: "#7a62d6",
  P: "#c4b5ff",
  L: "#efeaff",
  K: "#3b2a6b",
  B: "#f27fae",
};

/** One rect per run of same-colored pixels in a row of a pixel map. */
export function pixelRuns(map: string[], colors: Record<string, string>, top = 0) {
  const runs: { x: number; y: number; w: number; fill: string; key: string }[] = [];
  map.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let w = 1;
      while (row[x + w] === c) w++;
      if (colors[c]) runs.push({ x, y: y + top, w, fill: colors[c], key: `${c}${x},${y + top}` });
      x += w;
    }
  });
  return runs;
}

/** halo={false} draws the cloud alone, without the halo rows (the console login uses it). */
export function Logo({ className = "size-6", halo = true }: { className?: string; halo?: boolean }) {
  const top = halo ? 0 : 4;
  return (
    <svg viewBox={`0 ${top} 20 ${13 - top}`} className={className} shapeRendering="crispEdges" aria-hidden="true">
      {pixelRuns(halo ? MARK : MARK.slice(top), MARK_COLORS, top).map((r) => <rect key={r.key} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />)}
    </svg>
  );
}
