// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

// The streaming services Swatch can play tracks on, one entry per desktop app.
// Each entry says how to recognise the service's track and artist links on
// MusicBrainz, how to build links for the app and the web player, and which
// app to send them to:
//
// - app.desktopIds: the app's .desktop files, tried in order. Swatch opens
//   links with that app rather than whichever app is the default for the
//   link type, so the choice still holds with several apps installed.
// - app.busName: set only for apps whose MPRIS OpenUri plays a track. Swatch
//   uses it when the app is running; otherwise it opens the link.
//
// appSearchUri is optional: a link that opens a search in the desktop app.

const TIDAL = {
    linkPattern: /^https?:\/\/(?:www\.|listen\.)?tidal\.com\/(?:browse\/)?track\/(\d+)/,
    appUri: id => `tidal://track/${id}`,
    webUrl: id => `https://tidal.com/browse/track/${id}`,
    searchUrl: query => `https://tidal.com/search?q=${encodeURIComponent(query)}`,
    artistLinkPattern: /^https?:\/\/(?:www\.|listen\.)?tidal\.com\/(?:browse\/)?artist\/(\d+)/,
    artistAppUri: id => `tidal://artist/${id}`,
    artistWebUrl: id => `https://tidal.com/browse/artist/${id}`,
};

const SPOTIFY = {
    linkPattern: /^https?:\/\/open\.spotify\.com\/track\/([A-Za-z0-9]{22})/,
    appUri: id => `spotify:track:${id}`,
    webUrl: id => `https://open.spotify.com/track/${id}`,
    searchUrl: query => `https://open.spotify.com/search/${encodeURIComponent(query)}`,
    appSearchUri: query => `spotify:search:${encodeURIComponent(query)}`,
    artistLinkPattern: /^https?:\/\/open\.spotify\.com\/artist\/([A-Za-z0-9]{22})/,
    artistAppUri: id => `spotify:artist:${id}`,
    artistWebUrl: id => `https://open.spotify.com/artist/${id}`,
};

export const SERVICES = {
    // The key is "tidal", not "tidal-sone", so earlier settings still work.
    tidal: {
        ...TIDAL,
        name: 'Tidal (SONE)',
        app: {
            name: 'SONE',
            desktopIds: ['sone-handler.desktop', 'io.github.lullabyX.sone.desktop'],
            busName: 'org.mpris.MediaPlayer2.io.github.lullabyX.sone',
        },
    },
    // High Tide has no MPRIS OpenUri, but plays tidal:// track links, and a
    // link opened while it is running goes to the running app.
    'tidal-high-tide': {
        ...TIDAL,
        name: 'Tidal (High Tide)',
        app: {
            name: 'High Tide',
            desktopIds: ['io.github.nokse22.high-tide.desktop'],
        },
    },
    // TIDAL Hi-Fi wraps the Tidal website. It has no MPRIS OpenUri; a tidal://
    // link loads that page on tidal.com in the app.
    'tidal-hifi': {
        ...TIDAL,
        name: 'Tidal (TIDAL Hi-Fi)',
        app: {
            name: 'TIDAL Hi-Fi',
            desktopIds: ['com.mastermindzh.tidal-hifi.desktop', 'tidal-hifi.desktop'],
        },
    },
    spotify: {
        ...SPOTIFY,
        name: 'Spotify',
        app: {
            name: 'Spotify',
            desktopIds: ['com.spotify.Client.desktop', 'spotify.desktop', 'spotify-client.desktop'],
            busName: 'org.mpris.MediaPlayer2.spotify',
        },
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
