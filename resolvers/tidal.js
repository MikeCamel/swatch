// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async', 'send_and_read_finish');

const USER_AGENT = 'Swatch-GNOME-Extension/0.1 (+https://github.com/mikecamel/swatch)';
const MUSICBRAINZ_URL = 'https://musicbrainz.org/ws/2';
const TIDAL_TOKEN_URL = 'https://auth.tidal.com/v1/oauth2/token';
const TIDAL_API_URL = 'https://openapi.tidal.com/v2';

// MusicBrainz allows one request per second on average.
const MUSICBRAINZ_INTERVAL_MS = 1100;
const MUSICBRAINZ_RETRY_MS = 2000;
// Renew the Tidal token a little early so it never expires mid-request.
const TOKEN_MARGIN_MS = 60000;

const TIDAL_TRACK_LINK = /^https?:\/\/(?:www\.|listen\.)?tidal\.com\/(?:browse\/)?track\/(\d+)/;

function nowMs() {
    return GLib.get_monotonic_time() / 1000;
}

function sleep(ms, cancellable) {
    return new Promise((resolve, reject) => {
        const cancelledError = () => new Gio.IOErrorEnum({
            code: Gio.IOErrorEnum.CANCELLED,
            message: 'Operation was cancelled',
        });
        if (cancellable.is_cancelled()) {
            reject(cancelledError());
            return;
        }

        const timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            cancellable.disconnect(handlerId);
            resolve();
            return GLib.SOURCE_REMOVE;
        });
        const handlerId = cancellable.connect(() => {
            GLib.source_remove(timeoutId);
            reject(cancelledError());
        });
    });
}

// Lower-case and reduce to letters and digits, so "Don't Stop" matches "dont stop".
function normalise(text) {
    return text.toLowerCase().normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
}

function artistMatches(wanted, found) {
    const a = normalise(wanted);
    const b = normalise(found);
    return b !== '' && (a.includes(b) || b.includes(a));
}

/**
 * Finds the Tidal track ID for a recommended track.
 *
 * MusicBrainz is asked first, because its links are curated by people. If it
 * has no Tidal link, Tidal's own catalogue search is used, when the user has
 * entered developer credentials. Answers, including "not found", are kept in
 * memory for the life of the resolver.
 */
export class TidalResolver {
    /**
     * @param {Gio.Settings} settings - the extension settings
     */
    constructor(settings) {
        this._settings = settings;
        this._cancellable = new Gio.Cancellable();
        this._session = new Soup.Session({user_agent: USER_AGENT, timeout: 20});
        this._cache = new Map();
        this._musicBrainzQueue = Promise.resolve();
        this._lastMusicBrainzRequest = -MUSICBRAINZ_INTERVAL_MS;
        this._token = null;
        this._tokenExpiry = 0;

        // Credentials or country changed: earlier answers and the token may be wrong.
        this._settingsHandlers = ['tidal-client-id', 'tidal-client-secret', 'tidal-country']
            .map(key => this._settings.connect(`changed::${key}`, () => {
                this._token = null;
                this._cache.clear();
            }));
    }

    destroy() {
        this._cancellable.cancel();
        this._session.abort();
        this._settingsHandlers.forEach(id => this._settings.disconnect(id));
        this._cache.clear();
        this._settings = null;
    }

    /**
     * Look up the Tidal ID of a track.
     *
     * @param {object} track - a track as returned by fetchTracks()
     * @returns {Promise<string|null>} the ID, or null if none could be found
     */
    resolve(track) {
        const key = track.recordingMbid ?? `${track.artist}\n${track.title}`;
        let answer = this._cache.get(key);
        if (!answer) {
            answer = this._lookUp(track).then(({id, final}) => {
                // Do not remember failures, so the next click tries again.
                if (!final)
                    this._cache.delete(key);
                return id;
            });
            this._cache.set(key, answer);
        }
        return answer;
    }

    async _lookUp(track) {
        let isrcs = [];
        const fromMusicBrainz = await this._attempt(async () => {
            const recording = await this._fromMusicBrainz(track);
            isrcs = recording.isrcs;
            return recording.tidalId;
        });
        if (fromMusicBrainz.id)
            return {id: fromMusicBrainz.id, final: true};

        const fromIsrc = await this._attempt(() => this._fromTidalIsrc(isrcs));
        if (fromIsrc.id)
            return {id: fromIsrc.id, final: true};

        const fromSearch = await this._attempt(() => this._fromTidalSearch(track));
        return {
            id: fromSearch.id,
            final: !fromMusicBrainz.failed && !fromIsrc.failed && !fromSearch.failed,
        };
    }

    // Runs one lookup; a failure is logged and treated as "not found".
    async _attempt(lookup) {
        try {
            return {id: await lookup(), failed: false};
        } catch (e) {
            if (this._cancellable.is_cancelled())
                throw e;
            console.warn(`Swatch: Tidal lookup failed: ${e.message}`);
            return {id: null, failed: true};
        }
    }

    async _send(message) {
        const bytes = await this._session.send_and_read_async(
            message, GLib.PRIORITY_DEFAULT, this._cancellable);
        return {
            status: message.status_code,
            body: new TextDecoder().decode(bytes.get_data()),
        };
    }

    // MusicBrainz: the recording's own URL relationships can include a Tidal
    // track link. A release's links point at an album, which does not say
    // which track to play, so they are not used.

    // Runs one MusicBrainz request at a time, at least a second apart.
    _musicBrainzGet(path) {
        const run = this._musicBrainzQueue.then(async () => {
            const wait = this._lastMusicBrainzRequest + MUSICBRAINZ_INTERVAL_MS - nowMs();
            if (wait > 0)
                await sleep(wait, this._cancellable);
            this._lastMusicBrainzRequest = nowMs();

            const message = Soup.Message.new('GET', `${MUSICBRAINZ_URL}${path}`);
            message.request_headers.append('Accept', 'application/json');
            return this._send(message);
        });
        this._musicBrainzQueue = run.catch(() => {});
        return run;
    }

    async _fromMusicBrainz(track) {
        const none = {tidalId: null, isrcs: []};
        if (!track.recordingMbid)
            return none;

        const mbid = encodeURIComponent(track.recordingMbid);
        const path = `/recording/${mbid}?inc=url-rels+isrcs&fmt=json`;
        let response = await this._musicBrainzGet(path);
        // MusicBrainz answers 503 when it is busy; one retry after a pause usually works.
        if (response.status === Soup.Status.SERVICE_UNAVAILABLE) {
            await sleep(MUSICBRAINZ_RETRY_MS, this._cancellable);
            response = await this._musicBrainzGet(path);
        }
        const {status, body} = response;
        if (status === Soup.Status.NOT_FOUND)
            return none;
        if (status !== Soup.Status.OK)
            throw new Error(`MusicBrainz returned HTTP ${status}`);

        const recording = JSON.parse(body);
        let tidalId = null;
        for (const relation of recording.relations ?? []) {
            const match = TIDAL_TRACK_LINK.exec(relation.url?.resource ?? '');
            if (match) {
                tidalId = match[1];
                break;
            }
        }
        return {tidalId, isrcs: recording.isrcs ?? []};
    }

    // Tidal developer API: client-credentials sign-in, then a catalogue search.
    // See https://developer.tidal.com/documentation/api-sdk/api-sdk-authorization

    async _getToken(clientId, clientSecret) {
        if (this._token && nowMs() < this._tokenExpiry)
            return this._token;

        const encoder = new TextEncoder();
        const credentials = GLib.base64_encode(encoder.encode(`${clientId}:${clientSecret}`));
        const message = Soup.Message.new('POST', TIDAL_TOKEN_URL);
        message.request_headers.append('Authorization', `Basic ${credentials}`);
        message.set_request_body_from_bytes('application/x-www-form-urlencoded',
            new GLib.Bytes(encoder.encode('grant_type=client_credentials')));

        const {status, body} = await this._send(message);
        if (status !== Soup.Status.OK)
            throw new Error(`Tidal sign-in returned HTTP ${status}`);

        const reply = JSON.parse(body);
        this._token = reply.access_token;
        this._tokenExpiry = nowMs() + reply.expires_in * 1000 - TOKEN_MARGIN_MS;
        return this._token;
    }

    // Sends a GET to the Tidal API; returns the parsed reply, or null when no
    // client ID and secret are set.
    async _tidalGet(pathAndQuery) {
        const clientId = this._settings.get_string('tidal-client-id').trim();
        const clientSecret = this._settings.get_string('tidal-client-secret').trim();
        if (!clientId || !clientSecret)
            return null;

        const token = await this._getToken(clientId, clientSecret);
        const country = this._settings.get_string('tidal-country').trim().toUpperCase();
        const url = `${TIDAL_API_URL}${pathAndQuery}&countryCode=${encodeURIComponent(country)}`;

        const message = Soup.Message.new('GET', url);
        message.request_headers.append('Accept', 'application/vnd.api+json');
        message.request_headers.append('Authorization', `Bearer ${token}`);

        const {status, body} = await this._send(message);
        if (status === Soup.Status.UNAUTHORIZED)
            this._token = null;
        if (status !== Soup.Status.OK)
            throw new Error(`Tidal API returned HTTP ${status}`);
        return JSON.parse(body);
    }

    // An ISRC identifies one recording, so a match needs no title checks.
    // A recording can have several; the first is enough in practice.
    async _fromTidalIsrc(isrcs) {
        if (isrcs.length === 0)
            return null;
        const document = await this._tidalGet(
            `/tracks?filter%5Bisrc%5D=${encodeURIComponent(isrcs[0])}`);
        return document?.data?.[0]?.id ?? null;
    }

    async _fromTidalSearch(track) {
        const query = encodeURIComponent(`${track.artist} ${track.title}`);
        const document = await this._tidalGet(
            `/searchResults?filter%5Bquery%5D=${query}&include=tracks.artists`);
        return document ? this._pickTrack(document, track) : null;
    }

    // The response is a JSON:API document: the search result lists its tracks
    // in relevance order, and "included" holds the tracks and their artists.
    _pickTrack(document, wanted) {
        const included = new Map((document.included ?? [])
            .map(resource => [`${resource.type}:${resource.id}`, resource]));
        const lookUp = ({type, id}) => included.get(`${type}:${id}`);

        const candidates = (document.data?.[0]?.relationships?.tracks?.data ?? [])
            .map(lookUp)
            .filter(Boolean)
            .map(resource => ({
                id: resource.id,
                title: normalise(resource.attributes?.title ?? ''),
                titleWithVersion: normalise(
                    `${resource.attributes?.title ?? ''} ${resource.attributes?.version ?? ''}`),
                artists: (resource.relationships?.artists?.data ?? [])
                    .map(lookUp)
                    .filter(Boolean)
                    .map(artist => artist.attributes?.name ?? ''),
            }))
            .filter(candidate => candidate.artists.some(name => artistMatches(wanted.artist, name)));

        const title = normalise(wanted.title);
        const exact = candidates.find(c => c.title === title || c.titleWithVersion === title);
        if (exact)
            return exact.id;

        // Tidal often adds a suffix such as "Remastered" to the title.
        const similar = candidates.find(c => title !== '' && c.title.startsWith(title));
        return similar?.id ?? null;
    }
}
