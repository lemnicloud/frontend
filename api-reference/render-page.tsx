import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { Logo } from "../src/components/logo";

const output = process.argv[2];
const [template, theme, redoc] = await Promise.all([
  Bun.file(new URL("./index.html", import.meta.url)).text(),
  Bun.file(join(output, "theme.css")).arrayBuffer(),
  Bun.file(join(output, "redoc.standalone.js")).arrayBuffer(),
]);

const html = template
  .replace("__BRAND_LOGO__", () => renderToStaticMarkup(<Logo className="api-brand__logo" />))
  .replace("__THEME_VERSION__", Bun.hash(theme).toString(16))
  .replace("__REDOC_VERSION__", Bun.hash(redoc).toString(16));
await Bun.write(join(output, "index.html"), html);
