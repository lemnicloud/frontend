#!/bin/sh
# Builds the API reference page. The spec is not part of the console: the backend embeds
# it and serves /api/openapi.json, which the page loads with Redoc.
set -eu

output=dist/api-reference
mkdir -p "$output"
bun build api-reference/theme.css --outdir "$output" --minify
night_sky=$(bun api-reference/night-sky.tsx "$output")
printf '\n:root{--api-night-sky:url("/app/api-reference/%s")}\n' "$night_sky" >> "$output/theme.css"
cp node_modules/redoc/bundles/redoc.standalone.js "$output/redoc.standalone.js"
hash() { bun -e 'console.log(Bun.hash(await Bun.file(process.argv[1]).arrayBuffer()).toString(16))' "$1"; }
sed -e "s/__THEME_VERSION__/$(hash "$output/theme.css")/" \
  -e "s/__REDOC_VERSION__/$(hash "$output/redoc.standalone.js")/" \
  api-reference/index.html > "$output/index.html"
