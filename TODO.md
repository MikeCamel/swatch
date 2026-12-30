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
