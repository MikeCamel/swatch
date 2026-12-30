# TODO

- **Smaller transfer to the test machine.** Copying the project folder with
  `scp -r` sends about 4,000 files, but only 14 are tracked by git. Most are
  `node_modules/` (ESLint, about 1,900), `.git/` (about 1,200) and
  `.openclaw/` (assistant working files, about 1,100). Options: transfer only
  the packed extension zip (`make pack`), `git clone`/`git pull` from
  honkhonk, or `rsync` with excludes. Pick one and document it in the README
  in place of the `scp -r` step.

- **Artist button opens the artist in the player's own service.** It opens the
  MusicBrainz artist page at the moment. With SONE, `tidal://artist/<id>`
  opens the artist view (SONE's link handler supports `artist`). The Tidal
  artist ID can come from MusicBrainz artist url-rels, or from Tidal search as
  the fallback, just as track IDs do. Keep MusicBrainz as the fallback, and
  make the target follow the configured player when other players are added.

- **Other players: streaming-service players only** (Mike, 2026-12-30).
  Swatch targets players of external (streaming) sources, not local-file
  players such as Decibels or GNOME Music.
  - Spotify first: MPRIS name `org.mpris.MediaPlayer2.spotify`, links of the
    form `spotify:track:<id>`. MusicBrainz url-rels often carry
    open.spotify.com links, so the existing resolver pattern should carry over.
    Check that OpenUri still works and what Spotify's current Web API terms
    allow for search.
  - Pick the player from a list of what's installed or running, instead of
    typing a D-Bus name.

- **Research: which streaming music players GNOME desktop users actually use**
  (Flathub install counts, distro popularity data, forum surveys), to choose
  the next players after SONE and Spotify. Later.

- **SONE search fallback.** Mike asked SONE (2026-12-30, https://github.com/lullabyX/sone/issues/382) to support
  `tidal://search/<url-encoded query>` links. If it lands, use it when no
  Tidal ID is found, before the browser fallback: it needs no Tidal developer
  credentials, though Mike picks the track from SONE's results himself.

- **Tidal developer app (possible improvement).** ISRC and text-search
  lookups through Tidal's API were built, then removed from settings and code
  (Mike, 2026-12-30). The last version with them is commit 5ce621e
  (`resolvers/tidal.js`, Tidal group in `prefs.js`). Check the developer terms'
  clause on combining Tidal content with other services before reviving it.

- **"Play available tracks".** SONE's MPRIS OpenUri replaces its queue with one
  track, and it has no MPRIS TrackList or queueing link. Requested from SONE
  (2026-12-30, https://github.com/lullabyX/sone/issues/383): a
  `tidal://tracks/<id>,<id>` link or MPRIS TrackList. Fallback if it doesn't
  land: have Swatch watch MPRIS and send the next track when one ends.
