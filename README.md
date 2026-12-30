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
- Playback works through MPRIS `OpenUri`. If a player D-Bus name and URI
  template are set in the preferences, Swatch calls `OpenUri` on that player.
  Otherwise it opens the recording on MusicBrainz and shows a notification.
  Only the SONE Tidal client has been tried.
- ListenBrainz gives MusicBrainz IDs, not Tidal IDs, so Swatch looks up the
  Tidal track ID when you click a track (see below).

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
    --extra-source=player.js --extra-source=resolvers --extra-source=sources .
gnome-extensions install --force swatch@mikecamel.github.io.shell-extension.zip
dbus-run-session gnome-shell --devkit --wayland
```

In the nested session, open a terminal and run
`gnome-extensions enable swatch@mikecamel.github.io`. On a real session, log
out and in again after the first install, then enable it the same way.

The nested session has its own D-Bus, so it cannot see a player running on
your normal desktop. To test playback there, start the player (for example
SONE) from a terminal inside the nested session; otherwise Swatch reports that
the player's name "was not provided by any .service files".

Watch the logs with:

```sh
journalctl -f -o cat /usr/bin/gnome-shell
```

## Playing on Tidal with SONE

[SONE](https://github.com/lullabyX/sone) is a Tidal client for Linux that
accepts `tidal://track/<id>` through MPRIS. In the Swatch preferences set:

- Player D-Bus name: `org.mpris.MediaPlayer2.io.github.lullabyX.sone`
- Track URI template: `tidal://track/{tidalId}`

Swatch finds each track's Tidal ID from MusicBrainz: the recording's URL
relationships are checked for a `tidal.com/track/<id>` link. Requests identify
Swatch and are spaced at least 1.1 seconds apart, as MusicBrainz asks. Release
links are ignored, because they name an album, not a track. Tracks with a link
are marked with a play icon; clicking a track without one opens a Tidal search
in your browser. Answers, including "not found", are remembered until the
extension is disabled.

With **Hide tracks that need an extra look-up** switched on, Swatch works down
the recommendation playlist until it has found enough tracks with a link, for
up to two minutes.

If SONE is not running, Swatch opens the `tidal://` link instead, which starts
SONE with that track.

## Future work

- More scrobble sources beyond ListenBrainz.
- Other streaming-service players, starting with Spotify, via MPRIS.
- Tidal catalogue lookups (by ISRC, then by artist and title) through a
  user-registered Tidal developer app, for tracks MusicBrainz has no link for.
  Built and then removed before release; see commit 5ce621e.
- Play all the available tracks in order (needs queueing support in SONE).
- Different suggestion criteria: most recent listens, artists not heard in a
  while, mood through ListenBrainz Radio tags, and new albums.
- Better artist links.

## Development

```sh
npm install
make lint
```

The lint rules come from GNOME's `eslint-config-gnome`.

## Licence

GPL-2.0-or-later. See `LICENSE`.

Note: this project was AI-generated but human-checked
