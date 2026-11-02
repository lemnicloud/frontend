/**
 * The angelcloud mark: a pixel cloud with a halo and two small horns, an angel that runs on
 * daemons. A 14x11 grid drawn with crisp edges, so it stays sharp at any size; the halo
 * follows the theme's turquoise. Keep public/favicon.svg and landing.html's copy in step.
 */
export function Logo({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 14 11" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="4" y="0" width="6" height="1" fill="var(--brand-turquoise)" />
      <rect x="3" y="1" width="1" height="1" fill="var(--brand-turquoise)" />
      <rect x="10" y="1" width="1" height="1" fill="var(--brand-turquoise)" />
      <rect x="4" y="2" width="6" height="1" fill="var(--brand-turquoise)" />
      <rect x="4" y="3" width="1" height="2" fill="#e0455a" />
      <rect x="9" y="3" width="1" height="2" fill="#e0455a" />
      <rect x="5" y="4" width="4" height="1" fill="#b9a7ff" />
      <rect x="2" y="5" width="10" height="1" fill="#b9a7ff" />
      <rect x="1" y="6" width="12" height="1" fill="#b9a7ff" />
      <rect x="0" y="7" width="14" height="3" fill="#b9a7ff" />
      <rect x="1" y="10" width="12" height="1" fill="#b9a7ff" />
      <rect x="4" y="7" width="1" height="1" fill="#3b2a6b" />
      <rect x="9" y="7" width="1" height="1" fill="#3b2a6b" />
      <rect x="2" y="8" width="1" height="1" fill="#f27fae" />
      <rect x="11" y="8" width="1" height="1" fill="#f27fae" />
      <rect x="6" y="9" width="2" height="1" fill="#3b2a6b" />
    </svg>
  );
}
