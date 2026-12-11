# make: build the console and pack it for FreeBSD tar (no macOS metadata).
# make deploy: upload the archive to HOST over SSH, back up APP/www/console, then replace it.
# HOST and APP have no defaults. Pass them on the command line or set them in local.mk
# (untracked), for example:
#   HOST = deploy@backend.example.com
#   APP  = /srv/apps/angelcloud-backend.service
-include local.mk

SITE_URL ?= https://angelbase.ai.id
URL     ?= $(SITE_URL)/app/
ARCHIVE := angelcloud-console.tgz
TMP     := /tmp/angelcloud-console-deploy

.PHONY: all deploy

ifneq ($(filter deploy,$(MAKECMDGOALS)),)
ifeq ($(strip $(HOST)),)
$(error HOST is not set: run make deploy HOST=<ssh host> APP=<backend app dir>, or set both in local.mk)
endif
ifeq ($(strip $(APP)),)
$(error APP is not set: run make deploy HOST=<ssh host> APP=<backend app dir>, or set both in local.mk)
endif
endif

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
