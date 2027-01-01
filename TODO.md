# TODO

- **Other players: streaming-service players only** (Mike, 2026-12-30).
  Swatch targets players of external (streaming) sources, not local-file
  players such as Decibels or GNOME Music. Tidal (SONE) and Spotify are in;
  add more by extending `services.js`.

- **Next players** (research 2026-12-30, Flathub installs, total and per day
  over the last 30 days; installs, not active users):
  - Other Tidal clients: High Tide and TIDAL Hi-Fi added 2026-12-30 (neither
    has MPRIS `OpenUri`; Swatch opens `tidal://` links in them). High Tide
    tested 2026-12-31 (works, app open or closed). TIDAL Hi-Fi's Flathub
    `.desktop` file has no `%u`, so Swatch now runs the Flatpak with the link
    directly. Tested 2026-12-31 (works).
    Reported: https://github.com/flathub/com.mastermindzh.tidal-hifi/issues/65;
    drop the `flatpak run` fallback in `player.js` once fixed.
  - Other Spotify clients (checked 2027-01-01; none can play a track from
    Swatch yet):
    - Spot: end-of-life on Flathub (last release Dec 2024); its README points
      to Riff. Skip.
    - Riff (`dev.diegovsky.Riff`, repo Riff-Developers/riff, active): bus name
      `org.mpris.MediaPlayer2.dev.diegovsky.Riff`, but MPRIS `OpenUri` returns
      NotSupported. It registers `spotify:` and opens album, artist, playlist
      and user links, but `AppAction::OpenURI` maps `Link::Track` to None
      ("Failed to open link!"), reported upstream as
      https://github.com/Riff-Developers/riff/issues/318. Add Riff once it
      plays (or at least shows) track links. Riff accepts no AI-generated
      contributions (README and CONTRIBUTING.md), so don't comment on #318 or
      offer a PR from Skein; just wait for a fix.
    - Spotube (v6, Kotlin rewrite, plugin-based): no `spotify:` MimeType, MPRIS
      `OpenUri` ignored, desktop deep links not wired up. Skip.
  - New services: Deezer (`dev.aunetx.deezer`, 130k, registers `deezer://`;
    path format unknown), Apple Music through Cider (261k; `music://`,
    unclear) or YouTube Music (YTMDesktop 189k; web links only, no scheme).
  - Each app is its own entry in `services.js` (sharing the service's link
    patterns), so adding a Spotify client is one entry plus checking its
    `.desktop` id and whether its MPRIS `OpenUri` works.

- **SONE search fallback.** Mike asked SONE (2026-12-30, https://github.com/lullabyX/sone/issues/382) to support
  `tidal://search/<url-encoded query>` links. If it lands, use it when no
  Tidal ID is found, before the browser fallback: it needs no Tidal developer
  credentials, though Mike picks the track from SONE's results himself.

- **Tidal developer app (possible improvement).** ISRC and text-search
  lookups through Tidal's API were built, then removed from settings and code
  (Mike, 2026-12-30). The last version with them is commit 78f8d5d
  (`resolvers/tidal.js`, Tidal group in `prefs.js`). Check the developer terms'
  clause on combining Tidal content with other services before reviving it.

- **"Play available tracks".** SONE's MPRIS OpenUri replaces its queue with one
  track, and it has no MPRIS TrackList or queueing link. Requested from SONE
  (2026-12-30, https://github.com/lullabyX/sone/issues/383): a
  `tidal://tracks/<id>,<id>` link or MPRIS TrackList. Fallback if it doesn't
  land: have Swatch watch MPRIS and send the next track when one ends.

- **Ideas from Mike (2026-12-30), not yet researched.** Notes are first
  thoughts; check each before building.
  - *Other scrobble services* (Last.fm, perhaps Libre.fm or Maloja): add as
    more files in `sources/`. Last.fm's API needs a free API key and has
    `track.getSimilar`/`artist.getSimilar` and top tracks, but (as far as
    known) no personal recommendations endpoint.
  - *Aggregate other feeds* (Tidal mixes, daily discovery, etc.): needs the
    user's own Tidal login (OAuth), so it runs into the same developer-terms
    question as the removed Tidal lookups. Check whether Tidal's current API
    exposes user mixes officially. Spotify withdrew its recommendations
    endpoint for new apps in late 2024.
  - *Input API for AI or the user*: a local file won't do (Mike, 2026-12-30):
    Skein rarely runs on the listening machine, and the list should also be
    reachable from Mike's phone. Candidate: a ListenBrainz playlist as the
    shared store. Skein (or the user) writes to it through the LB API with a
    token, Swatch reads it as a source on any machine, and the phone sees it on
    the LB website. This also covers the shared-lists idea below.
  - *Shared lists with other users*: prefer ListenBrainz playlists
    (collaborators supported) or LB's "recommend to followers" as a source,
    so Swatch needs no server of its own.
  - *Send lists of tracks to a player* (Mike, 2026-12-30), on desktop and
    phone, not one track at a time. To research:
    - Does Spotify allow it? Check whether the Web API still lets a
      development-mode app create or replace a playlist and add to the queue
      (the queue needs Premium), given the 2024-25 limits on new apps.
    - ListenBrainz can export its playlists to Spotify (and possibly other
      services); if that works, an LB playlist reaches the phone's Spotify
      app with no code from us. Check the services and whether it can be
      automated.
    - Tidal: playlist writes need the user's OAuth login, so the same
      developer-terms check as the removed lookups applies. On desktop, SONE
      #383 covers the queueing side.
