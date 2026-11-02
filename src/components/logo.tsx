/**
 * The angelcloud mark: a puffy pixel cloud with a halo. Drawn with crisp edges, so it stays
 * sharp at any size; the halo follows the theme's turquoise. The map, one character per pixel
 * (T halo, O outline, P cloud, L highlight, K eyes and mouth, B blush):
 *
 *   .......TTTTTT.......
 *   ......T......T......
 *   .......TTTTTT.......
 *   ....................
 *   ........OOOO........
 *   ......OOPPPPOO......
 *   .....OPLLPPPPPO.OO..
 *   ..OO.OPLPPPPPPPOPPO.
 *   .OPPOPPPPPPPPPPPPPO.
 *   OPPPPPPKPPPPKPPPPPPO
 *   OPPPPBPPPPPPPPBPPPPO
 *   OPPPPPPPPKKPPPPPPPPO
 *   .OOOOOOOOOOOOOOOOOO.
 *
 * landing.html carries the same drawing inline, and public/favicon.svg a 16x16 version with
 * only the eyes. Change all three together.
 */
export function Logo({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 13" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="7" y="0" width="6" height="1" fill="var(--brand-turquoise)" />
      <rect x="6" y="1" width="1" height="1" fill="var(--brand-turquoise)" />
      <rect x="13" y="1" width="1" height="1" fill="var(--brand-turquoise)" />
      <rect x="7" y="2" width="6" height="1" fill="var(--brand-turquoise)" />
      <rect x="8" y="4" width="4" height="1" fill="#7a62d6" />
      <rect x="6" y="5" width="2" height="1" fill="#7a62d6" />
      <rect x="8" y="5" width="4" height="1" fill="#c4b5ff" />
      <rect x="12" y="5" width="2" height="1" fill="#7a62d6" />
      <rect x="5" y="6" width="1" height="1" fill="#7a62d6" />
      <rect x="6" y="6" width="1" height="1" fill="#c4b5ff" />
      <rect x="7" y="6" width="2" height="1" fill="#efeaff" />
      <rect x="9" y="6" width="5" height="1" fill="#c4b5ff" />
      <rect x="14" y="6" width="1" height="1" fill="#7a62d6" />
      <rect x="16" y="6" width="2" height="1" fill="#7a62d6" />
      <rect x="2" y="7" width="2" height="1" fill="#7a62d6" />
      <rect x="5" y="7" width="1" height="1" fill="#7a62d6" />
      <rect x="6" y="7" width="1" height="1" fill="#c4b5ff" />
      <rect x="7" y="7" width="1" height="1" fill="#efeaff" />
      <rect x="8" y="7" width="7" height="1" fill="#c4b5ff" />
      <rect x="15" y="7" width="1" height="1" fill="#7a62d6" />
      <rect x="16" y="7" width="2" height="1" fill="#c4b5ff" />
      <rect x="18" y="7" width="1" height="1" fill="#7a62d6" />
      <rect x="1" y="8" width="1" height="1" fill="#7a62d6" />
      <rect x="2" y="8" width="2" height="1" fill="#c4b5ff" />
      <rect x="4" y="8" width="1" height="1" fill="#7a62d6" />
      <rect x="5" y="8" width="13" height="1" fill="#c4b5ff" />
      <rect x="18" y="8" width="1" height="1" fill="#7a62d6" />
      <rect x="0" y="9" width="1" height="1" fill="#7a62d6" />
      <rect x="1" y="9" width="6" height="1" fill="#c4b5ff" />
      <rect x="7" y="9" width="1" height="1" fill="#3b2a6b" />
      <rect x="8" y="9" width="4" height="1" fill="#c4b5ff" />
      <rect x="12" y="9" width="1" height="1" fill="#3b2a6b" />
      <rect x="13" y="9" width="6" height="1" fill="#c4b5ff" />
      <rect x="19" y="9" width="1" height="1" fill="#7a62d6" />
      <rect x="0" y="10" width="1" height="1" fill="#7a62d6" />
      <rect x="1" y="10" width="4" height="1" fill="#c4b5ff" />
      <rect x="5" y="10" width="1" height="1" fill="#f27fae" />
      <rect x="6" y="10" width="8" height="1" fill="#c4b5ff" />
      <rect x="14" y="10" width="1" height="1" fill="#f27fae" />
      <rect x="15" y="10" width="4" height="1" fill="#c4b5ff" />
      <rect x="19" y="10" width="1" height="1" fill="#7a62d6" />
      <rect x="0" y="11" width="1" height="1" fill="#7a62d6" />
      <rect x="1" y="11" width="8" height="1" fill="#c4b5ff" />
      <rect x="9" y="11" width="2" height="1" fill="#3b2a6b" />
      <rect x="11" y="11" width="8" height="1" fill="#c4b5ff" />
      <rect x="19" y="11" width="1" height="1" fill="#7a62d6" />
      <rect x="1" y="12" width="18" height="1" fill="#7a62d6" />
    </svg>
  );
}
