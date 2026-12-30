// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async', 'send_and_read_finish');

const USER_AGENT = 'Swatch-GNOME-Extension/0.1 (+https://github.com/mikecamel/swatch)';
const MUSICBRAINZ_URL = 'https://musicbrainz.org/ws/2';

// MusicBrainz allows one request per second on average.
const MUSICBRAINZ_INTERVAL_MS = 1100;
const MUSICBRAINZ_RETRY_MS = 2000;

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

/**
 * Finds the Tidal track ID for a recommended track, from the Tidal links that
 * people add to recordings on MusicBrainz. Answers, including "not found", are
 * kept in memory for the life of the resolver; failed requests are not, so
 * the next attempt tries again.
 */
export class TidalResolver {
    constructor() {
        this._cancellable = new Gio.Cancellable();
        this._session = new Soup.Session({user_agent: USER_AGENT, timeout: 20});
        this._cache = new Map();
        this._musicBrainzQueue = Promise.resolve();
        this._lastMusicBrainzRequest = -MUSICBRAINZ_INTERVAL_MS;
    }

    destroy() {
        this._cancellable.cancel();
        this._session.abort();
        this._cache.clear();
    }

    /**
     * Look up the Tidal ID of a track.
     *
     * @param {object} track - a track as returned by fetchTracks()
     * @returns {Promise<string|null>} the ID, or null if none could be found
     */
    resolve(track) {
        if (!track.recordingMbid)
            return Promise.resolve(null);

        let answer = this._cache.get(track.recordingMbid);
        if (!answer) {
            answer = this._fromMusicBrainz(track.recordingMbid).catch(e => {
                if (this._cancellable.is_cancelled())
                    throw e;
                console.warn(`Swatch: Tidal lookup failed: ${e.message}`);
                this._cache.delete(track.recordingMbid);
                return null;
            });
            this._cache.set(track.recordingMbid, answer);
        }
        return answer;
    }

    async _send(message) {
        const bytes = await this._session.send_and_read_async(
            message, GLib.PRIORITY_DEFAULT, this._cancellable);
        return {
            status: message.status_code,
            body: new TextDecoder().decode(bytes.get_data()),
        };
    }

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

    // A recording's own URL relationships can include a Tidal track link. A
    // release's links point at an album, which does not say which track to
    // play, so they are not used.
    async _fromMusicBrainz(mbid) {
        const path = `/recording/${encodeURIComponent(mbid)}?inc=url-rels&fmt=json`;
        let response = await this._musicBrainzGet(path);
        // MusicBrainz answers 503 when it is busy; one retry after a pause usually works.
        if (response.status === Soup.Status.SERVICE_UNAVAILABLE) {
            await sleep(MUSICBRAINZ_RETRY_MS, this._cancellable);
            response = await this._musicBrainzGet(path);
        }
        const {status, body} = response;
        if (status === Soup.Status.NOT_FOUND)
            return null;
        if (status !== Soup.Status.OK)
            throw new Error(`MusicBrainz returned HTTP ${status}`);

        for (const relation of JSON.parse(body).relations ?? []) {
            const match = TIDAL_TRACK_LINK.exec(relation.url?.resource ?? '');
            if (match)
                return match[1];
        }
        return null;
    }
}
