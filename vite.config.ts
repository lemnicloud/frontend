import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The dev server's base is /app/, which is the console. Serve the public page at /.
function landingAtRoot(): Plugin {
  return {
    name: "landing-at-root",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = req.url?.split("?")[0];
        if (path === "/" || path === "/index.html") req.url = "/app/landing.html";
        next();
      });
    },
  };
}

export default defineConfig({
  base: "/app/",
  plugins: [landingAtRoot(), react(), tailwindcss()],
  resolve: { alias: { "@": "/src" } },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        landing: resolve(import.meta.dirname, "landing.html"),
      },
    },
  },
  server: {
    // In development, the backend runs separately. Proxy its API.
    proxy: { "/api": "http://127.0.0.1:8090" },
  },
});
