import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { NightSkyScene } from "../src/components/night-sky";

const [palette, animation] = await Promise.all([
  Bun.file(new URL("../src/styles/palette.css", import.meta.url)).text(),
  Bun.file(new URL("../src/styles/night-sky.css", import.meta.url)).text(),
]);

const svg = renderToStaticMarkup(<NightSkyScene />).replace(
  "</svg>",
  `<style><![CDATA[${palette}\n${animation}\n:root { color: var(--sidebar-foreground); }]]></style></svg>`,
);
const filename = `night-sky-${Bun.hash(svg).toString(16)}.svg`;
await Bun.write(join(process.argv[2], filename), svg);
console.log(filename);
