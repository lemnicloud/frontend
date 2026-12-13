import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { landingFixture } from "./dev/landing-fixture/plugin.mjs";
import { countryFlags } from "./dev/country-flags.mjs";
import { defaultSiteUrl } from "./site-url";

function resolveSiteUrl(): string {
  const fromEnv = (globalThis as { process?: { env?: { SITE_URL?: string } } }).process?.env?.SITE_URL;
  return String(fromEnv || defaultSiteUrl).replace(/\/+$/, "");
}

function replaceSiteUrl() {
  const origin = resolveSiteUrl();
  return {
    name: "replace-site-url",
    transformIndexHtml(html: string) {
      return html.replaceAll("__SITE_URL__", origin);
    },
  };
}


// The dev server's base is /app/, which is the console. Serve the public page at /.
function rewritePublicRoot(req: { url?: string }) {
  const path = req.url?.split("?")[0];
  if (path === "/" || path === "/index.html") req.url = "/app/landing.html";
  // Vite serves files from public/ under base /app/. Keep root-crawled assets at the site root.
  else if (
    path === "/social-card.png" ||
    path === "/favicon.svg" ||
    path === "/favicon.ico" ||
    path === "/apple-touch-icon.png"
  ) {
    req.url = `/app${path}`;
  }
  // The backend serves the legal pages at the site root, too.
  else if (path === "/privacy" || path === "/tos") req.url = `/app${path}.html`;
}

function landingAtRoot() {
  return {
    name: "landing-at-root",
    configureServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((req, _res, next) => {
        rewritePublicRoot(req);
        next();
      });
    },
    configurePreviewServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((req, _res, next) => {
        rewritePublicRoot(req);
        next();
      });
    },
  };
}

export default defineConfig({
  base: "/app/",
  plugins: [landingAtRoot(), replaceSiteUrl(), landingFixture(), countryFlags(), react(), tailwindcss()],
  resolve: { alias: { "@": "/src" } },
  build: {
    rolldownOptions: {
      // The service icon picker loads arbitrary icons dynamically. Bundle only
      // icons already needed at startup together to avoid tiny preload requests.
      output: {
        codeSplitting: {
          groups: [{ name: "initial-icons", test: /lucide-react\/dist\/esm\/icons\//, tags: ["$initial"] }],
        },
      },
      input: {
        main: "index.html",
        landing: "landing.html",
        notFound: "404.html",
        privacy: "privacy.html",
        tos: "tos.html",
      },
    },
  },
  server: {
    // In development, the backend runs separately. Proxy its API.
    proxy: { "/api": { target: "http://127.0.0.1:8090", ws: true } },
  },
});
