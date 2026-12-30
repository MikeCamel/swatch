# Swatch

A GNOME Shell top-bar indicator that lists recommended tracks from
[ListenBrainz](https://listenbrainz.org). Click a track to play it; click the
small info button beside it to open the artist on MusicBrainz.

> **Written with substantial AI assistance.** This extension was written by
> Skein, an AI assistant, with Mike Bursell directing and reviewing the work.

## Status

Early, v0.1. Targets GNOME Shell 51 only.

- Recommendations come from the "created for" playlists ListenBrainz generates
  for a user (Weekly Exploration, falling back to Daily Jams). Users without
  such playlists see an explanatory message. No other source exists yet.
- Playback is a stub. If a player D-Bus name and URI template are set in the
  preferences, Swatch calls MPRIS `OpenUri` on that player. Otherwise it opens
  the recording on MusicBrainz and shows a notification.

## Install and test

You need `gnome-extensions` (part of GNOME Shell) and `glib-compile-schemas`.

```sh
make pack        # build swatch@mikecamel.github.io.shell-extension.zip
make install     # pack, then gnome-extensions install --force
make nested      # install, then run a nested GNOME Shell (needs mutter-devkit)
```

Without `make`:

```sh
gnome-extensions pack --force \
    --schema=schemas/org.gnome.shell.extensions.swatch.gschema.xml \
    --extra-source=player.js --extra-source=sources .
gnome-extensions install --force swatch@mikecamel.github.io.shell-extension.zip
dbus-run-session gnome-shell --devkit --wayland
```

In the nested session, open a terminal and run
`gnome-extensions enable swatch@mikecamel.github.io`. On a real session, log
out and in again after the first install, then enable it the same way.

Watch the logs with:

```sh
journalctl -f -o cat /usr/bin/gnome-shell
```

## Development

```sh
npm install
make lint
```

The lint rules come from GNOME's `eslint-config-gnome`.

## Licence

GPL-2.0-or-later. See `LICENSE`.

Note: this project was AI-generated but human-checked
