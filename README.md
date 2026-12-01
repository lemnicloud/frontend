# angelcloud frontend

The console: a client-rendered SPA served under `/app`, built with React, TanStack Router and Query, shadcn/ui (square corners) and Tailwind CSS v4. Not server-rendered, not a PWA.

Design docs live in the `docs` repository (`frontend.md`).

## Develop

Install Bun 1.4.4 or newer. Dependencies are pinned in `bun.lock`.

```sh
bun install --frozen-lockfile
bun run dev        # proxies /api to a backend on 127.0.0.1:8090
bun --bun vite --config vite.preview.config.ts  # previews against the live console API
bun run build      # type-checks, then writes dist/
```

Add shadcn components with `bunx --bun shadcn@latest add <name>`; they land in `src/components/ui`.

The API reference spec lives in the backend at `api/openapi.yaml`, and the
backend serves it at `/api/openapi.json`. `bun run build:api-reference` builds
the page in `dist/api-reference/`, which loads that URL with Redoc. Start the
backend with `--consoleDir` pointing to this frontend's `dist/` to serve `/api`
locally.
