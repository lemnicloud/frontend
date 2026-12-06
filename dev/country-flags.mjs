// Every country's flat 3:2 flag (country-flag-icons), at /app/assets/flags/<CODE>.svg. The console and
// the landing page's region switch show a region's flag from its country code, so all of them
// ship, not only the regions configured now; a page loads only the flags it shows.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const flagDir = fileURLToPath(new URL("../node_modules/country-flag-icons/3x2/", import.meta.url));
const flagFile = /^[A-Z]{2}\.svg$/;

export function countryFlags() {
  return {
    name: "country-flags",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url?.match(/^\/app\/assets\/flags\/([A-Z]{2}\.svg)$/);
        if (!m) return next();
        try {
          const svg = readFileSync(flagDir + m[1]);
          res.setHeader("Content-Type", "image/svg+xml");
          res.end(svg);
        } catch {
          next();
        }
      });
    },
    generateBundle() {
      for (const file of readdirSync(flagDir)) {
        if (flagFile.test(file)) this.emitFile({ type: "asset", fileName: "assets/flags/" + file, source: readFileSync(flagDir + file) });
      }
    },
  };
}
