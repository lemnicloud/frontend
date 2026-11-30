# make: build the console and pack it for FreeBSD tar (no macOS metadata).
# make deploy: back up and replace the backend's www/console. Steps: docs/deploy.md.
HOST    ?= edge.lemniskett.moe
APP     ?= /data/srv/apps/angelcloud-backend.service
SITE_URL ?= https://angelbase.ai.id
URL     ?= $(SITE_URL)/app/
ARCHIVE := angelcloud-console.tgz
TMP     := /tmp/angelcloud-console-deploy

.PHONY: all deploy

all: node_modules
	bun run build
	python3 -c 'import os, tarfile; t = tarfile.open("$(ARCHIVE)", "w:gz", format=tarfile.GNU_FORMAT); [t.add(os.path.join(d, f), arcname=os.path.relpath(os.path.join(d, f), "dist")) for d, _, fs in sorted(os.walk("dist")) for f in sorted(fs)]; t.close()'

node_modules: package.json bun.lock
	bun install --frozen-lockfile
	touch node_modules

deploy: all
	ssh $(HOST) 'rm -rf $(TMP) && mkdir -m 0700 $(TMP)'
	scp -q $(ARCHIVE) $(HOST):$(TMP)/
	printf '%s\n' "$$REMOTE" | ssh $(HOST) 'sudo sh -s'
	test "$$(curl -fsS $(URL) | grep -o 'assets/main-[^"]*\.js')" = "$$(cd dist && ls assets/main-*.js)" && echo "console live: $$(cd dist && ls assets/main-*.js)"

define REMOTE
set -eu
A=$(APP)
K=$$A/data/backup-$$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p -m 0700 "$$K"
tar -czf "$$K/console.previous.tgz" -C "$$A/www/console" .
echo "backup: $$K"
N=$$A/www/console.new
rm -rf "$$N" "$$A/www/console.old"
mkdir -m 0755 "$$N"
tar -xzf $(TMP)/$(ARCHIVE) -C "$$N"
chown -R root:wheel "$$N"
mv "$$A/www/console" "$$A/www/console.old"
mv "$$N" "$$A/www/console"
rm -rf "$$A/www/console.old" $(TMP)
endef
export REMOTE
