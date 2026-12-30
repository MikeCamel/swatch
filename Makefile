UUID = swatch@mikecamel.github.io
ZIP = $(UUID).shell-extension.zip

.PHONY: lint pack install nested clean

lint:
	npx eslint .

pack:
	gnome-extensions pack --force \
		--schema=schemas/org.gnome.shell.extensions.swatch.gschema.xml \
		--extra-source=player.js \
		--extra-source=resolvers \
		--extra-source=services.js \
		--extra-source=sources \
		.

install: pack
	gnome-extensions install --force $(ZIP)

nested: install
	dbus-run-session gnome-shell --devkit --wayland

clean:
	rm -f $(ZIP) schemas/gschemas.compiled
