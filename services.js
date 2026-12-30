// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

// The streaming services Swatch can play tracks on. Each entry says how to
// recognise the service's track links on MusicBrainz, and how to open a track
// in the desktop app (over MPRIS, or by its link) or in the web player.
// appSearchUri is optional: a link that opens a search in the desktop app.
// The artist* entries do the same for artist pages, which the artist button
// opens.
export const SERVICES = {
    tidal: {
        name: 'Tidal (SONE)',
        busName: 'org.mpris.MediaPlayer2.io.github.lullabyX.sone',
        linkPattern: /^https?:\/\/(?:www\.|listen\.)?tidal\.com\/(?:browse\/)?track\/(\d+)/,
        appUri: id => `tidal://track/${id}`,
        webUrl: id => `https://tidal.com/browse/track/${id}`,
        searchUrl: query => `https://tidal.com/search?q=${encodeURIComponent(query)}`,
        artistLinkPattern: /^https?:\/\/(?:www\.|listen\.)?tidal\.com\/(?:browse\/)?artist\/(\d+)/,
        artistAppUri: id => `tidal://artist/${id}`,
        artistWebUrl: id => `https://tidal.com/browse/artist/${id}`,
    },
    spotify: {
        name: 'Spotify',
        busName: 'org.mpris.MediaPlayer2.spotify',
        linkPattern: /^https?:\/\/open\.spotify\.com\/track\/([A-Za-z0-9]{22})/,
        appUri: id => `spotify:track:${id}`,
        webUrl: id => `https://open.spotify.com/track/${id}`,
        searchUrl: query => `https://open.spotify.com/search/${encodeURIComponent(query)}`,
        appSearchUri: query => `spotify:search:${encodeURIComponent(query)}`,
        artistLinkPattern: /^https?:\/\/open\.spotify\.com\/artist\/([A-Za-z0-9]{22})/,
        artistAppUri: id => `spotify:artist:${id}`,
        artistWebUrl: id => `https://open.spotify.com/artist/${id}`,
    },
};

/**
 * The service chosen in the settings, or null for none.
 *
 * @param {Gio.Settings} settings - the extension settings
 * @returns {object|null} an entry from SERVICES
 */
export function chosenService(settings) {
    return SERVICES[settings.get_string('service')] ?? null;
}
