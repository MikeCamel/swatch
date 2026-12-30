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

Clicking a track then finds its Tidal ID, lazily and only for that track:

1. **MusicBrainz.** The recording's URL relationships are checked for a
   `tidal.com/track/<id>` link. Requests identify Swatch and are spaced at
   least 1.1 seconds apart, as MusicBrainz asks. Release links are ignored,
   because they name an album, not a track.
2. **Tidal search.** If MusicBrainz has no link and you have entered Tidal
   developer credentials, Swatch signs in with the client-credentials flow and
   searches the catalogue for artist and title. It takes the first result whose
   artist matches and whose title matches exactly (ignoring case and
   punctuation), or starts with the wanted title.
3. **Browser.** Otherwise Swatch opens a Tidal search page and notifies you.

Answers, including "not found", are remembered until the extension is disabled.

### Tidal developer app

Only step 2 needs this; step 1 works without it.

1. Sign in at <https://developer.tidal.com> and accept the developer terms.
2. Create an app in the dashboard. Client-credentials search needs no redirect
   URL or user scopes.
3. Copy the client ID and client secret into the Tidal group in the Swatch
   preferences, and set the country code (default `GB`).

### Where the secret is kept

The client secret is stored in GSettings, so it sits unencrypted in your dconf
database, readable by your user account. libsecret would be better practice,
but it could not be tried inside GNOME Shell 51 and the nested devkit session
here, which has no keyring. The risk is limited: the secret only allows
catalogue searches, belongs to an app you create yourself, and can be rotated
in the Tidal dashboard. Do not reuse a secret from an app with wider access.

## Future work

- More scrobble sources beyond ListenBrainz.
- Other music players: Spotify, and local-library players, via MPRIS.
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
