// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async', 'send_and_read_finish');

const API_URL = 'https://api.listenbrainz.org/1';
const USER_AGENT = 'Swatch-GNOME-Extension/0.1 (+https://github.com/mikecamel/swatch)';

// Playlists that ListenBrainz generates for a user, in order of preference.
const PLAYLIST_KINDS = ['weekly-exploration', 'daily-jams'];
const JSPF_PLAYLIST = 'https://musicbrainz.org/doc/jspf#playlist';
const JSPF_TRACK = 'https://musicbrainz.org/doc/jspf#track';

async function getJson(session, path, cancellable) {
    const message = Soup.Message.new('GET', `${API_URL}${path}`);
    const bytes = await session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
    const body = new TextDecoder().decode(bytes.get_data());

    if (message.status_code !== Soup.Status.OK) {
        let reason = `HTTP ${message.status_code}`;
        try {
            reason = JSON.parse(body).error ?? reason;
        } catch {
            // Not JSON; keep the status code.
        }
        throw new Error(reason);
    }
    return JSON.parse(body);
}

function lastPathSegment(url) {
    return url.split('/').pop();
}

function findPlaylistId(playlists) {
    for (const kind of PLAYLIST_KINDS) {
        const match = playlists.find(({playlist}) => {
            const meta = playlist.extension?.[JSPF_PLAYLIST]?.additional_metadata;
            return meta?.algorithm_metadata?.source_patch === kind;
        });
        if (match)
            return lastPathSegment(match.playlist.identifier);
    }
    return null;
}

function toTrack(jspfTrack) {
    const meta = jspfTrack.extension?.[JSPF_TRACK]?.additional_metadata;
    const recording = jspfTrack.identifier?.[0];

    return {
        title: jspfTrack.title,
        artist: jspfTrack.creator,
        album: jspfTrack.album ?? '',
        artistMbid: meta?.artists?.[0]?.artist_mbid ?? null,
        recordingMbid: recording ? lastPathSegment(recording) : null,
    };
}

/**
 * Fetch the user's recommended tracks from ListenBrainz.
 *
 * @param {Gio.Settings} settings - the extension settings
 * @param {Gio.Cancellable} cancellable - cancels the request
 * @returns {Promise<object[]>} tracks, empty if ListenBrainz has none for the user
 */
export async function fetchTracks(settings, cancellable) {
    const user = encodeURIComponent(settings.get_string('listenbrainz-user'));
    const count = settings.get_int('track-count');
    const session = new Soup.Session({user_agent: USER_AGENT});

    try {
        const created = await getJson(session, `/user/${user}/playlists/createdfor`, cancellable);
        const playlistId = findPlaylistId(created.playlists);
        if (!playlistId)
            return [];

        const {playlist} = await getJson(session, `/playlist/${playlistId}`, cancellable);
        return playlist.track.slice(0, count).map(toTrack);
    } finally {
        session.abort();
    }
}
