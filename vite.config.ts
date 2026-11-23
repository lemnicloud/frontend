import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { landingFixture } from "./dev/landing-fixture/plugin.mjs";

// The dev server's base is /app/, which is the console. Serve the public page at /.
function rewritePublicRoot(req: { url?: string }) {
  const path = req.url?.split("?")[0];
  if (path === "/" || path === "/index.html") req.url = "/app/landing.html";
  // Vite serves files from public/ under base /app/. Keep the social card at the site root.
  else if (path === "/social-card.png") req.url = "/app/social-card.png";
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
  plugins: [landingAtRoot(), landingFixture(), react(), tailwindcss()],
  resolve: { alias: { "@": "/src" } },
  build: {
    rollupOptions: {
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
