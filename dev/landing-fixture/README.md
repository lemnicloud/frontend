# Landing fixture

Production fills two markers in `landing.html` on each request: `<!-- angel-sizes -->` (tier
cards and the volume block, `platform.RenderSizes`) and `<!-- angel-runtimes -->`
(`platform.RenderRuntimes`), from the public tier groups and the storage prices in the backend's
database (see `serveLanding` in `backend/main.go`). The Vite dev server has no backend, so its
`landing-fixture` plugin (vite.config.ts) puts `sizes.html` and `runtimes.html` there instead.

- `fixture.json`: production's tier groups, runtimes and storage rates, copied from the public
  landing page.
- `icons/`: copies of production's runtime icons. The plugin answers their `/api/files/...` paths
  from here (a `/` in the path is `__` in the file name), so the markup keeps production's URLs.
- `sizes.html`, `runtimes.html`, `demo.html`: generated from it by the backend's own templates. Don't edit them.
  `demo.html` is the landing demo form (`platform.RenderDemoForm`, from `fixture.json`'s `demo`); the
  plugin puts it between `<!-- angel-demo -->` and `<!-- /angel-demo -->`, in place of the illustration.
  `sizes.html` is the sizes table from the backend's `pricing-table` branch; production keeps
  sending the older tier cards until that is deployed, and theme.css still styles those.
- `bun run landing-fixture` regenerates them (Go, and `../backend` checked out).
- `LANDING_FIXTURE=0 bun run dev` leaves the markers empty, as before.
