UUID = swatch@mikecamel.github.io
ZIP = $(UUID).shell-extension.zip
BUILD = build

# The files that go into the extension.
SOURCES = extension.js prefs.js player.js services.js metadata.json LICENSE
DIRS = resolvers sources
SCHEMA = schemas/org.gnome.shell.extensions.swatch.gschema.xml

# version-name from metadata.json, plus the git commit when built from a git
# checkout (e.g. 0.2+ee65aac, or 0.2+ee65aac-dirty with uncommitted changes).
VERSION_NAME := $(shell sed -n 's/.*"version-name": *"\([^"]*\)".*/\1/p' metadata.json)
COMMIT := $(shell git describe --always --dirty --exclude '*' 2>/dev/null)
BUILD_VERSION := $(VERSION_NAME)$(if $(COMMIT),+$(COMMIT))

.PHONY: lint pack install nested clean

lint:
	npx eslint .

# Packs a copy in $(BUILD)/ so the commit can be stamped into metadata.json
# without changing the tracked file.
pack:
	rm -rf $(BUILD)
	mkdir -p $(BUILD)/schemas
	cp -r $(SOURCES) $(DIRS) $(BUILD)/
	cp $(SCHEMA) $(BUILD)/schemas/
	sed -i 's/"version-name": *"[^"]*"/"version-name": "$(BUILD_VERSION)"/' $(BUILD)/metadata.json
	cd $(BUILD) && gnome-extensions pack --force --out-dir=$(CURDIR) \
		--schema=$(SCHEMA) \
		--extra-source=player.js \
		--extra-source=resolvers \
		--extra-source=services.js \
		--extra-source=sources \
		--extra-source=LICENSE \
		.
	@echo "Packed $(ZIP), version $(BUILD_VERSION)"

install: pack
	gnome-extensions install --force $(ZIP)

nested: install
	dbus-run-session gnome-shell --devkit --wayland

clean:
	rm -rf $(BUILD) $(ZIP) schemas/gschemas.compiled
