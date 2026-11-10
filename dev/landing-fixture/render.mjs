// Regenerates sizes.html and runtimes.html beside this file from fixture.json, with the
// backend's templates. Needs Go and the backend checkout beside this repository (../backend).
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const backend = resolve(here, "../../../backend");
const tmp = mkdtempSync(join(tmpdir(), "landing-fixture-"));
// The overlay puts render.go inside the backend module, where it may import internal packages.
const target = join(backend, "internal/platform/landingfixture/main.go");
writeFileSync(join(tmp, "overlay.json"), JSON.stringify({ Replace: { [target]: join(here, "render.go") } }));
try {
  execFileSync("go", ["run", "-tags", "landingfixture", "-overlay", join(tmp, "overlay.json"), "./internal/platform/landingfixture", here], { cwd: backend, stdio: "inherit" });
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
