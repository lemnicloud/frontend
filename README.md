# angelcloud frontend

The console: a client-rendered SPA served under `/app`, built with React, TanStack Router and Query, shadcn/ui (square corners) and Tailwind CSS v4. Not server-rendered, not a PWA.

Design docs live in the `docs` repository (`frontend.md`).

## Develop

```sh
npm install
npm run dev        # proxies /api to a backend on 127.0.0.1:8090
npx vite --config vite.preview.config.ts  # previews against the live console API
npm run build      # type-checks, then writes dist/
```

Add shadcn components with `npx shadcn@latest add <name>`; they land in `src/components/ui`.
