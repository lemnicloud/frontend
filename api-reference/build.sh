#!/bin/sh
# Builds the API reference page. The spec is not part of the console: the backend embeds
# it and serves /api/openapi.json, which the page loads with Redoc.
set -eu

output=dist/api-reference
mkdir -p "$output"
bun build api-reference/theme.css --outdir "$output" --minify
# The menu's star field and its cloud sea tile (src/components/night-sky.tsx, pixel-horizon.tsx).
set -- $(bun api-reference/night-sky.tsx "$output")
printf '\n:root{--api-night-sky:url("/app/api-reference/%s");--api-night-horizon:url("/app/api-reference/%s")}\n' "$1" "$2" >> "$output/theme.css"
cp node_modules/redoc/bundles/redoc.standalone.js "$output/redoc.standalone.js"
bun api-reference/render-page.tsx "$output"
