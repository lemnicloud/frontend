//go:build landingfixture

// Writes the landing's server-rendered blocks from fixture.json with the backend's own
// templates (platform.RenderSizes, platform.RenderRuntimes and platform.RenderDemoForm), so the dev server shows the same
// markup production does. Run it with `bun run landing-fixture`, which compiles it inside the
// backend module through an overlay: the platform package is internal to that module.
package main

import (
	"encoding/json"
	"os"
	"path/filepath"

	"angelcloud/backend/internal/platform"
)

type fixture struct {
	DiskPerMBHour float64          `json:"disk_per_mb_hour"`
	S3PerMBHour   float64          `json:"s3_per_mb_hour"`
	ExportPerMB   float64          `json:"export_per_mb"`
	Models        []platform.Model `json:"models"`
	Demo          *platform.Demo   `json:"demo"`
}

func main() {
	dir := os.Args[1]
	raw, err := os.ReadFile(filepath.Join(dir, "fixture.json"))
	check(err)
	var f fixture
	check(json.Unmarshal(raw, &f))
	sizes, err := platform.RenderSizes(f.Models, f.DiskPerMBHour, f.S3PerMBHour, f.ExportPerMB)
	check(err)
	runtimes, err := platform.RenderRuntimes(f.Models)
	check(err)
	check(os.WriteFile(filepath.Join(dir, "sizes.html"), []byte(sizes+"\n"), 0o644))
	check(os.WriteFile(filepath.Join(dir, "runtimes.html"), []byte(runtimes+"\n"), 0o644))
	if f.Demo != nil {
		demo, err := platform.RenderDemoForm(*f.Demo)
		check(err)
		check(os.WriteFile(filepath.Join(dir, "demo.html"), []byte(demo+"\n"), 0o644))
	}
}

func check(err error) {
	if err != nil {
		panic(err)
	}
}
