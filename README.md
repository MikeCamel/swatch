# Swatch

A GNOME Shell top-bar indicator that lists recommended tracks from
[ListenBrainz](https://listenbrainz.org). Click a track to play it; click the
small info button beside it to open the artist in the same service.

> **Written with substantial AI assistance.** This extension was written by
> Skein, an AI assistant, with Mike Bursell directing and reviewing the work.

## Status

Early, v0.1. Targets GNOME Shell 51 only.

- Recommendations come from the "created for" playlists ListenBrainz generates
  for a user (Weekly Exploration, falling back to Daily Jams). Users without
  such playlists see an explanatory message. No other source exists yet.
- Tracks play on Tidal (through the SONE app) or Spotify, in the desktop app
  or the service's web player. With no service chosen, a click opens the
  recording on MusicBrainz. Both services have been tried, in the app and the
  web player.
- ListenBrainz gives MusicBrainz IDs, not streaming-service IDs, so Swatch
  looks up each track's links on MusicBrainz (see below).

## Install and test

You need `gnome-extensions` (part of GNOME Shell) and `glib-compile-schemas`.

```sh
make pack        # build swatch@mikecamel.github.io.shell-extension.zip
make install     # pack, then gnome-extensions install --force
make nested      # install, then run a nested GNOME Shell (needs mutter-devkit)
```

The version shows under **About** in the preferences. `make pack` adds the
git commit to it (for example `0.2+ee65aac`, with `-dirty` if there are
uncommitted changes), so you can check which build is installed. Please
include it when you report a problem.

Without `make` (the version then shows without the commit):

```sh
gnome-extensions pack --force \
    --schema=schemas/org.gnome.shell.extensions.swatch.gschema.xml \
    --extra-source=player.js --extra-source=resolvers --extra-source=services.js \
    --extra-source=sources .
gnome-extensions install --force swatch@mikecamel.github.io.shell-extension.zip
dbus-run-session gnome-shell --devkit --wayland
```

### Testing on another machine

If you edit Swatch on one machine and test it on another, don't copy the
project folder: most of its files are ESLint's `node_modules/` and git's own
objects. Clone it over SSH once, then pull only the changes, including commits
you haven't pushed:

```sh
# once, on the test machine
git clone dev-machine:path/to/swatch ~/Projects/swatch

# each time
cd ~/Projects/swatch && git pull && make install
```

The test machine needs `git`, `make` and `gnome-extensions`, not Node.js;
`npm` is only for linting. Only committed changes travel this way, so commit
first.

In the nested session, open a terminal and run
`gnome-extensions enable swatch@mikecamel.github.io`. On a real session, log
out and in again after the first install, then enable it the same way.

After each later install on a real session, log out and in again too.
Disabling and enabling the extension is not enough: GNOME Shell keeps the
`metadata.json` and JavaScript modules it loaded at login, so the old
`extension.js` keeps running, and the preferences (a separate process that
does load the new `prefs.js`) show the version as "unknown". A nested session
(`make nested`) starts afresh each time, so it needs no logout.

The nested session has its own D-Bus, so it cannot see a player running on
your normal desktop. To test playback there, start the player (for example
SONE) from a terminal inside the nested session; otherwise Swatch reports that
the player's name "was not provided by any .service files".

Watch the logs with:

```sh
journalctl -f -o cat /usr/bin/gnome-shell
```

## Playing tracks

Choose a service under **Play on** in the preferences:

- **Tidal (SONE).** Plays in [SONE](https://github.com/lullabyX/sone), a Tidal
  client for Linux, through MPRIS `OpenUri` with `tidal://track/<id>` links.
- **Tidal (High Tide).** Plays in
  [High Tide](https://github.com/Nokse22/high-tide) by opening the
  `tidal://track/<id>` link in it (High Tide has no MPRIS `OpenUri`).
- **Tidal (TIDAL Hi-Fi).** Opens the track's page in
  [TIDAL Hi-Fi](https://github.com/Mastermindzh/tidal-hifi), a wrapper for the
  Tidal website, by opening the `tidal://` link in it. You may need to press
  play. The Flathub build's `.desktop` file does not pass links on, so Swatch
  runs `flatpak run com.mastermindzh.tidal-hifi <link>` instead.
- **Spotify.** Plays in the Spotify desktop app through MPRIS `OpenUri` with
  `spotify:track:<id>` links.

If the app is not running, or has no MPRIS `OpenUri`, Swatch opens the link in
the chosen app, which starts it if need be. It picks the app by its `.desktop`
file, not by whichever app is the default for the link type, so the choice
holds with several Tidal apps installed. Switch on **Use the web player** to open the track's
page on tidal.com or open.spotify.com in your browser instead; you may need to
press play there.

Swatch finds each track's ID from MusicBrainz: the recording's URL
relationships are checked for a link to the service's track page. Requests
identify Swatch and are spaced at least 1.1 seconds apart, as MusicBrainz asks.
Release links are ignored, because they name an album, not a track. Tracks
with a link are marked with a play icon. Clicking a track without one opens a
search for it instead: in the Spotify app, or on the service's website when
using the web player or Tidal (SONE has no search link yet; see
[SONE #382](https://github.com/lullabyX/sone/issues/382)). A recording's links
are remembered until the extension is disabled, so changing service needs no
new look-ups.

With **Hide tracks that need an extra look-up** switched on, Swatch works down
the recommendation playlist until it has found enough tracks with a link, for
up to two minutes.

The info button beside each track opens the artist in the chosen service: the
app (`tidal://artist/<id>` or `spotify:artist:<id>`) or, with the web player
switched on, the artist's page on the website. The artist ID comes from the
artist's URL relationships on MusicBrainz. With no service chosen, or no link
for the artist, it opens the artist on MusicBrainz. Clicks jump ahead of the
background look-ups that set the play icons. The Spotify app also starts
playing the artist's songs when it opens an artist link; SONE just shows the
artist page.

## Future work

- More scrobble sources beyond ListenBrainz.
- Other streaming-service players, chosen after research into what GNOME
  users use.
- Tidal catalogue lookups (by ISRC, then by artist and title) through a
  user-registered Tidal developer app, for tracks MusicBrainz has no link for.
  Built and then removed before release; see commit 78f8d5d.
- Play all the available tracks in order (needs queueing support in SONE; see
  [SONE #383](https://github.com/lullabyX/sone/issues/383)).
- Different suggestion criteria: most recent listens, artists not heard in a
  while, mood through ListenBrainz Radio tags, and new albums.
- More feeds to merge: other scrobble services (such as Last.fm) and
  streaming services' own mixes.
- An input that works across machines and the phone (for example a
  ListenBrainz playlist) so the user or another tool can add tracks.
- Sending a whole list of tracks to a player, including on the phone.
- Shared lists with other users, for example ListenBrainz collaborative
  playlists.

## Development

```sh
npm install
make lint
```

The lint rules come from GNOME's `eslint-config-gnome`.

## Licence

GPL-2.0-or-later. See `LICENSE`.

Note: this project was AI-generated but human-checked
