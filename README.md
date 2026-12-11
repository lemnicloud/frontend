# angelbase console

[![License: BSD-3-Clause](https://img.shields.io/badge/license-BSD--3--Clause-blue.svg)](LICENSE)

The web console and public landing page for [angelbase](https://angelbase.ai.id), a fly.io/Heroku-style platform that runs every service in its own FreeBSD jail.

The console is a client-rendered React single-page app served under `/app`. It talks to the angelbase API on the same origin: there is no server-side rendering, no service worker and no separate frontend server in production. The same build also produces the public landing page, the legal pages, a not-found page and the API reference page.

## How it fits into angelbase

angelbase is split across several public repositories in the [lemnicloud](https://github.com/lemnicloud) organization:

| Repository | Role |
|---|---|
| [backend](https://github.com/lemnicloud/backend) | Control plane: API, data model, OpenAPI spec, `abcli` CLI, MCP server. Serves this repository's build. |
| **frontend** | This repository: web console, landing page, legal pages, API reference page |
| [runner](https://github.com/lemnicloud/runner) | Per-host agent that runs services in FreeBSD jails |
| [runtimes](https://github.com/lemnicloud/runtimes) | Runtime and application catalog |
| [kproxy](https://github.com/lemnicloud/kproxy) | Edge proxy for service traffic (HTTP/1.1, HTTP/2, HTTP/3) |
| [kproxy-logs-ingest](https://github.com/lemnicloud/kproxy-logs-ingest) | Ships kproxy access logs to VictoriaLogs |
| [cli](https://github.com/lemnicloud/cli) | Command-line client |
| [user-docs](https://github.com/lemnicloud/user-docs) | End-user documentation, published at [angelbase.ai.id/docs](https://angelbase.ai.id/docs/) |

The backend serves the built files: `/app/*` from `index.html` (with a fallback for client routes), `/` from `landing.html`, `/privacy` and `/tos`, the API reference at `/api/`, and the site icons at the root.

## Features

- **Services:** create services from a Git repository, a single source file edited in the browser, or a ready-made application; deploy, choose branches, and change the runtime.
- **Service page:** overview and latest activity, deployments, environment variables, ports and routes, custom domains, deploy webhooks, application actions, live monitoring, an in-browser shell, and scale settings (tier and cell count).
- **Storage:** volumes with a file browser, snapshots, S3 access and backups to Google Drive; Git repositories connected to the namespace.
- **Scheduled jobs, networks and secrets:** cron-style jobs, private networks, and Git HTTPS, Git SSH and S3 credentials.
- **Namespaces:** members, settings, integrations (GitHub, Google Drive), and an activity log.
- **Account:** profile, credits, API keys, and connected apps authorized through OAuth, including MCP clients.
- **Public pages:** landing page with a live tier table and optional deploy demo, privacy policy, terms of service, and a Redoc-based API reference.

Feature availability depends on how the platform operator has configured the backend.

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19, shadcn/ui, Radix primitives, Tailwind CSS v4 |
| Routing | TanStack Router |
| Data | TanStack Query, PocketBase JavaScript SDK |
| Editors | CodeMirror 6 (source editor and diffs), xterm.js (service shell) |
| API reference | Redoc |
| Build | Vite 8, TypeScript 7 |
| Tests | Bun's built-in test runner |
| Package manager | Bun 1.4.4 |

## Requirements

- [Bun](https://bun.sh/) 1.4.4 (pinned in `packageManager`; dependencies are locked in `bun.lock`).
- A running [backend](https://github.com/lemnicloud/backend) for anything beyond static pages.
- Python 3 for `make`, which packs the build into a tarball.
- Go and a sibling `../backend` checkout only to regenerate the landing fixture.
- `ssh`, `scp` and `curl` only for `make deploy`.

## Develop locally

Start the backend first; by default it listens on `127.0.0.1:8090`. Then:

```sh
bun install --frozen-lockfile
bun run dev
```

Open `http://localhost:5173/app/`. The Vite dev server:

- serves the console with base `/app/`;
- proxies `/api` (including WebSockets) to `http://127.0.0.1:8090`;
- serves the landing page at `/`, the legal pages at `/privacy` and `/tos`, and the site icons at the root, as the backend does in production;
- fills the landing page's live regions from a local fixture (see [Landing page](#landing-page)).

The console calls the API on its own origin and reads all runtime configuration, such as the sign-in captcha key, from the backend. There are no `VITE_*` variables to set.

To run the console against the hosted angelbase service instead of a local backend, use the preview config. It proxies `/api` to `https://angelbase.ai.id`; change its target to use your own deployment.

```sh
bun --bun vite --config vite.preview.config.ts
```

### Configuration

| Variable | Default | Used for |
|---|---|---|
| `SITE_URL` | `https://angelbase.ai.id` (`site-url.ts`) | Canonical links, Open Graph metadata and JSON-LD in the HTML pages, and the post-deploy check |
| `LANDING_FIXTURE` | on | Set to `0` to leave the landing page's live regions empty in the dev server |

### Tests

```sh
bun test
bun run typecheck
```

Tests in `tests/` and `src/**/*.test.ts` render components and exercise routing, forms, operations, traffic and backup logic. They do not need a backend.

## Build

```sh
bun run build
```

This type-checks the project, builds the SPA, landing, legal and not-found pages into `dist/`, and then runs `api-reference/build.sh` to build the API reference page into `dist/api-reference/`. The reference page loads `/api/openapi.json` from the backend at runtime.

Set `SITE_URL` to build for your own domain:

```sh
SITE_URL=https://console.example.com bun run build
```

`make` runs a locked install and the build, then packs `dist/` into `angelcloud-console.tgz` with Python's `tarfile` in GNU format, because archives made by macOS `tar` carry metadata that FreeBSD `tar` rejects.

Serve `dist/` by passing it to the backend with `--consoleDir`. Any static server can host the SPA if it falls back to `index.html` for `/app/*`, but the landing page's live regions and the services domain shown in the console are filled in by the backend.

## Project layout

| Path | Contents |
|---|---|
| `src/main.tsx` | Router, providers and the authenticated console shell |
| `src/pages/` | Route screens |
| `src/components/` | Shared UI, service controls, operation forms, backup providers |
| `src/components/ui/` | shadcn/ui components; add more with `bunx --bun shadcn@latest add <name>` |
| `src/hooks/`, `src/lib/` | Realtime subscriptions, API helpers, PocketBase client, formatting, routes and cron utilities |
| `src/styles/` | Theme tokens and global styles |
| `index.html`, `landing.html`, `privacy.html`, `tos.html`, `404.html` | HTML entry points |
| `public/` | Icons and social card served at the site root |
| `api-reference/` | API reference page builder |
| `dev/` | Landing fixture, country flag plugin, and scripts for the hero and mascot art |
| `tests/` | Component and logic tests |
| `site-url.ts` | Default public origin |

## Landing page

`landing.html` is served at `/`. On each request the backend fills its marked regions from live platform data, so tier and price changes appear without rebuilding the frontend:

- `<!-- angel-sizes -->`: the tier table and storage prices.
- `<!-- angel-runtimes -->`: the runtime cards.
- `<!-- angel-demo -->` ... `<!-- /angel-demo -->`: an optional live deploy demo; without one, the static illustration stays.
- `<!-- angel-domain -->`: the services domain in sample hostnames.

Keep the page self-contained; the backend does not run a bundler on it. In development, the `landing-fixture` Vite plugin fills the same regions from `dev/landing-fixture/`. See [its README](dev/landing-fixture/README.md) to regenerate the fixture.

## Deployment

A console deployment replaces static files only. The backend does not restart; users get the new console on their next page load.

`make deploy` builds the archive, copies it to a FreeBSD host over SSH, backs up the current `APP/www/console` to `APP/data/backup-<timestamp>/console.previous.tgz`, swaps in the new files with `sudo`, and finally checks that `SITE_URL/app/` serves the new build. `HOST` (an SSH destination) and `APP` (the backend's application directory) are required:

```sh
make deploy HOST=deploy@backend.example.com APP=/srv/apps/angelcloud-backend.service
```

To avoid typing them each time, put them in an untracked `local.mk`, which the Makefile includes when present:

```make
HOST = deploy@backend.example.com
APP  = /srv/apps/angelcloud-backend.service
```

The build reads `SITE_URL` from the environment, and the Makefile does not export its own value. For a different origin, set it in the environment so the build and the post-deploy check agree:

```sh
SITE_URL=https://console.example.com make deploy
```

To deploy by hand, build, copy the contents of `dist/` into the backend's console directory, and point the backend at it with `--consoleDir`.

## Contributing

Issues and pull requests are welcome. Before sending a change:

- Run `bun run typecheck`, `bun test` and `bun run build`.
- Keep the console client-rendered; do not add server-side rendering or a service worker.
- Use the existing shadcn/ui components and theme tokens rather than a second component system.
- Do not commit API keys, namespace data, or screenshots containing customer information.

## Security

Please report vulnerabilities privately. See [SECURITY.md](SECURITY.md).

## License

BSD-3-Clause. See [LICENSE](LICENSE).
