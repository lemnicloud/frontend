#!/bin/sh
set -eu

export REDOCLY_TELEMETRY=off
spec=api-reference/openapi.yaml
config=api-reference/redocly.yaml
output=dist/api-reference

bun --bun redocly lint "$spec" --config "$config"
bun --bun redocly bundle "$spec" --config "$config" --output "$output/openapi.json"
bun build api-reference/theme.css --outdir "$output" --minify
night_sky=$(bun api-reference/night-sky.tsx "$output")
printf '\n:root{--api-night-sky:url("/app/api-reference/%s")}\n' "$night_sky" >> "$output/theme.css"
theme_version=$(bun -e 'console.log(Bun.hash(await Bun.file(process.argv[1]).arrayBuffer()).toString(16))' "$output/theme.css")
bun --bun redocly build-docs "$output/openapi.json" --config "$config" --inlineBundle \
  --template api-reference/template.hbs --templateOptions.themeVersion="$theme_version" \
  --openapi.scrollYOffset=56 --output "$output/index.html"
