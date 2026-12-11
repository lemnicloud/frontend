import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { NightSkyScene } from "../src/components/night-sky";
import { HorizonTile } from "../src/components/pixel-horizon";

// Renders the menu's star field and one tile of its cloud sea as standalone SVG files, each with
// the palette and the night-sky styles inside, and prints their names: star field, then clouds.

const [palette, animation] = await Promise.all([
  Bun.file(new URL("../src/styles/palette.css", import.meta.url)).text(),
  Bun.file(new URL("../src/styles/night-sky.css", import.meta.url)).text(),
]);

async function write(name: string, markup: string) {
  const svg = markup.replace(
    "</svg>",
    `<style><![CDATA[${palette}\n${animation}\n:root { color: var(--sidebar-foreground); }]]></style></svg>`,
  );
  const filename = `${name}-${Bun.hash(svg).toString(16)}.svg`;
  await Bun.write(join(process.argv[2], filename), svg);
  return filename;
}

const sky = await write("night-sky", renderToStaticMarkup(<NightSkyScene />));
const horizon = await write("night-horizon", renderToStaticMarkup(<HorizonTile />));
console.log(`${sky} ${horizon}`);
