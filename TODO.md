# TODO

- **Smaller transfer to the test machine.** Copying the project folder with
  `scp -r` sends about 4,000 files, but only 14 are tracked by git. Most are
  `node_modules/` (ESLint, about 1,900), `.git/` (about 1,200) and
  `.openclaw/` (assistant working files, about 1,100). Options: transfer only
  the packed extension zip (`make pack`), `git clone`/`git pull` from
  honkhonk, or `rsync` with excludes. Pick one and document it in the README
  in place of the `scp -r` step.

- **Other players: streaming-service players only** (Mike, 2026-12-30).
  Swatch targets players of external (streaming) sources, not local-file
  players such as Decibels or GNOME Music. Tidal (SONE) and Spotify are in;
  add more by extending `services.js`.

- **Next players** (research 2026-12-30, Flathub installs, total and per day
  over the last 30 days; installs, not active users):
  - Other Tidal clients: High Tide and TIDAL Hi-Fi added 2026-12-30 (neither
    has MPRIS `OpenUri`; Swatch opens `tidal://` links in them). To test.
  - Other Spotify clients: Spot, Riff (~104/day, growing) and Spotube register
    `spotify:`. Check bus names and `OpenUri`.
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
