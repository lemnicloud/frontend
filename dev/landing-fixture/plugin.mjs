// In production the backend fills the landing's <!-- angel-sizes --> and <!-- angel-runtimes -->
// markers, and the <!-- angel-demo --> block, from its database. In development the backend's own templates have already rendered
// production's data into this folder (see README.md), and this plugin puts it there, read on each
// request. It also answers the runtime icons' /api/files/ paths. LANDING_FIXTURE=0 turns it off.
import { existsSync, readFileSync } from "node:fs";
import { extname, resolve } from "node:path";

const here = import.meta.dirname;
const icons = resolve(here, "icons");
const types = { ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const read = (name) => readFileSync(resolve(here, name), "utf8").trimEnd();

export function landingFixture() {
  const off = process.env.LANDING_FIXTURE === "0";
  return {
    name: "landing-fixture",
    apply: "serve",
    configureServer(server) {
      if (off) return;
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0] ?? "";
        if (!path.startsWith("/api/files/")) return next();
        // A "/" in the path is "__" in the file name.
        const file = resolve(icons, decodeURIComponent(path.slice("/api/files/".length)).replaceAll("/", "__"));
        if (!file.startsWith(icons + "/") || !existsSync(file)) return next();
        res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
        res.end(readFileSync(file));
      });
    },
    transformIndexHtml(html, ctx) {
      if (off || !ctx.path.endsWith("/landing.html")) return html;
      html = html.replace("<!-- angel-sizes -->", () => read("sizes.html")).replace("<!-- angel-runtimes -->", () => read("runtimes.html"));
      // The demo replaces the illustration between its two markers, as the backend does.
      const demo = /<!-- angel-demo -->[\s\S]*?<!-- \/angel-demo -->/;
      return existsSync(resolve(here, "demo.html")) ? html.replace(demo, () => read("demo.html")) : html;
    },
  };
}
