# angelcloud console

The web console and public landing page for **angelcloud**, a self-hosted PaaS that runs every service in its own FreeBSD jail.

The console is a client-rendered single-page app served under `/app`. It talks to the [backend](../backend) API directly: there is no server rendering, no PWA service worker, and no separate frontend server in production. The public landing page and legal pages are static HTML served from the same build.

## Stack

| Layer | Choice |
|---|---|
| UI | React 19, shadcn/ui components, Radix primitives, Tailwind CSS v4 |
| Routing | TanStack Router |
| Data | TanStack Query, PocketBase JS SDK |
| Editor | CodeMirror 6 (single-file service source) and xterm.js (service shell) |
| Build | Vite 8, TypeScript 7 |
| Package manager | Bun 1.4.4 |

Design and interaction notes live in [`frontend.md`](../docs/frontend.md) in the `docs` repository.

## Requirements

- [Bun](https://bun.sh/) 1.4.4 or newer. Dependencies are locked in `bun.lock`.
- Node.js is not required for development, but the build output is ordinary static files.

## Develop

Start the backend first (it serves `/api` and the WebSocket endpoints), then:

```sh
bun install --frozen-lockfile
bun run dev
```

Open `http://localhost:5173/app/`. Vite serves with base `/app/`, proxies `/api` (including WebSockets) to `http://127.0.0.1:8090`, and rewrites `/` to the landing page. The backend must be running for login and all data.

To preview against a live console instead of a local backend, use the preview config:

```sh
bun --bun vite --config vite.preview.config.ts
```

That config points at the maintainers' hosted API. Edit its proxy target if you want to preview against your own deployment.

## Build

```sh
bun run build
```

This runs three steps:

1. `tsc` type-checks the project (`bun run typecheck` alone for types only).
2. Vite writes the SPA, landing page, legal pages and assets to `dist/`.
3. `api-reference/build.sh` builds the API reference page in `dist/api-reference/`. It loads `/api/openapi.json`, which the backend serves from its embedded OpenAPI spec.

Serve `dist/` through the backend with `--consoleDir`, or from any static server that falls back to `index.html` for `/app/*` routes. In production, the backend serves `/app`, `/`, `/privacy`, `/tos`, the API reference at `/api/`, and the site icons.

`SITE_URL` controls canonical links, Open Graph metadata, JSON-LD and the deploy check. Set it at build time for your own domain:

```sh
SITE_URL=https://console.example.com bun run build
```

## Tests

```sh
bun test
bun run typecheck
```

The tests in `tests/` render components and exercise route, form, service-selector, traffic, backup and operation logic with Bun's built-in test runner. They do not require a backend.

## Layout

| Path | Contents |
|---|---|
| `src/main.tsx` | Router, providers and the authenticated console shell |
| `src/pages/` | Route screens: overview, services, storage, networks, secrets, activity, account, OAuth consent |
| `src/components/` | Shared UI, service controls, operation forms, backup providers |
| `src/components/ui/` | shadcn/ui components; add with `bunx --bun shadcn@latest add <name>` |
| `src/lib/` | API helpers, PocketBase client, formatting, route and cron utilities |
| `src/styles/` | Theme tokens and global styles |
| `api-reference/` | Redoc-based API reference builder |
| `dev/` | Fixtures and harnesses for the landing page, hero art and Monaco |
| `tests/` | Bun component and logic tests |
| `landing.html`, `privacy.html`, `tos.html`, `404.html` | Static pages in the Vite build |
| `public/` | Crawler-facing icons and social card |

## Landing page

`landing.html` is served at `/`. The backend reads it on each request and fills two marked regions:

- `<!-- angel-sizes -->` — the tier table, built from public tier groups, with a region switch when several regions have tiers.
- `<!-- angel-demo -->` — an optional live deploy demo; when empty, the static illustration remains.

It also fills the sample hostname and runtime cards from live platform data. This means pricing and tier changes appear without rebuilding the frontend. Keep the HTML self-contained and dependency-free; the backend does not run a bundler on it.

## Deploy

```sh
make          # build and pack dist/ into angelcloud-console.tgz
make deploy   # build, upload, back up, and replace the backend's www/console
```

The Makefile's `HOST` and `APP` defaults describe the maintainers' development deployment. Pass your own:

```sh
make deploy HOST=your-host.example.com APP=/srv/apps/angelcloud-backend.service
```

A console deployment replaces static files only; the backend does not restart and the console changes on the next page load. To build a different site origin with the Makefile, pass `SITE_URL` in the environment (`SITE_URL=https://console.example.com make deploy HOST=...`), because the Makefile does not export it. Because macOS `tar` adds extended attributes that FreeBSD `tar` rejects, the Makefile packs with Python's `tarfile` in GNU format.

For the manual steps and the backup layout, see [`deploy.md`](../docs/deploy.md).

## Related repositories

| Repository | Role |
|---|---|
| `backend` | API, collections, OpenAPI spec and static serving |
| `runner` | Host agent that runs cells and builds |
| `kproxy` | HTTP/1.1, HTTP/2 and HTTP/3 edge |
| `cli` | Standalone API client |
| `runtimes` | Runtime catalog |
| `user-docs` | End-user documentation site |
| `docs` | Design documents |

## Contributing

- Keep the console client-rendered; do not introduce server-side rendering or a service worker.
- Use the existing shadcn/ui components and theme tokens rather than adding a second component system.
- Run `bun run typecheck`, `bun test` and `bun run build` before sending a change.
- Never commit real API keys, namespace data, or production screenshots containing customer information.

## License

BSD-3-Clause. See [LICENSE](LICENSE).
