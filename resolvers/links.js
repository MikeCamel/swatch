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

function firstMatch(links, pattern) {
    for (const link of links) {
        const match = pattern.exec(link);
        if (match)
            return match[1];
    }
    return null;
}

/**
 * Finds a streaming service's track and artist IDs for a recommended track,
 * from the links people add to recordings and artists on MusicBrainz. Each
 * recording's or artist's links are fetched once and kept in memory for the
 * life of the resolver, so switching service needs no new requests. Failed
 * requests are not kept, so the next attempt tries again.
 *
 * Requests go one at a time. Urgent ones (the user clicked something) jump
 * ahead of the background lookups that set the play flags.
 */
export class LinkResolver {
    constructor() {
        this._cancellable = new Gio.Cancellable();
        this._session = new Soup.Session({user_agent: USER_AGENT, timeout: 20});
        this._cache = new Map();
        this._queue = [];
        this._pumping = false;
        this._lastMusicBrainzRequest = -MUSICBRAINZ_INTERVAL_MS;
    }

    destroy() {
        this._cancellable.cancel();
        this._session.abort();
        this._cache.clear();
    }

    /**
     * Look up a track's ID on a streaming service.
     *
     * @param {object} track - a track as returned by fetchTracks()
     * @param {object} service - an entry from SERVICES
     * @param {boolean} [urgent] - jump the queue, because the user is waiting
     * @returns {Promise<string|null>} the ID, or null if none could be found
     */
    async resolve(track, service, urgent = false) {
        const links = await this._links('recording', track.recordingMbid, urgent);
        return firstMatch(links, service.linkPattern);
    }

    /**
     * Look up a track's artist on a streaming service.
     *
     * @param {object} track - a track as returned by fetchTracks()
     * @param {object} service - an entry from SERVICES
     * @returns {Promise<string|null>} the artist ID, or null if none could be found
     */
    async resolveArtist(track, service) {
        const links = await this._links('artist', track.artistMbid, true);
        return firstMatch(links, service.artistLinkPattern);
    }

    _links(entity, mbid, urgent) {
        if (!mbid)
            return Promise.resolve([]);

        const path = `/${entity}/${encodeURIComponent(mbid)}?inc=url-rels&fmt=json`;
        let links = this._cache.get(path);
        if (links) {
            if (urgent)
                this._promote(path);
            return links;
        }

        links = this._fromMusicBrainz(path, urgent).catch(e => {
            if (this._cancellable.is_cancelled())
                throw e;
            console.warn(`Swatch: MusicBrainz lookup failed: ${e.message}`);
            this._cache.delete(path);
            return [];
        });
        this._cache.set(path, links);
        return links;
    }

    async _send(message) {
        const bytes = await this._session.send_and_read_async(
            message, GLib.PRIORITY_DEFAULT, this._cancellable);
        return {
            status: message.status_code,
            body: new TextDecoder().decode(bytes.get_data()),
        };
    }

    // Queues a MusicBrainz request; urgent ones go to the front.
    _musicBrainzGet(path, urgent) {
        return new Promise((resolve, reject) => {
            const job = {path, resolve, reject};
            if (urgent)
                this._queue.unshift(job);
            else
                this._queue.push(job);
            this._pump();
        });
    }

    // Moves a waiting request to the front of the queue.
    _promote(path) {
        const index = this._queue.findIndex(job => job.path === path);
        if (index > 0)
            this._queue.unshift(...this._queue.splice(index, 1));
    }

    // Runs the queued requests one at a time, at least a second apart.
    async _pump() {
        if (this._pumping)
            return;
        this._pumping = true;
        while (this._queue.length > 0) {
            const job = this._queue.shift();
            try {
                const wait = this._lastMusicBrainzRequest + MUSICBRAINZ_INTERVAL_MS - nowMs();
                if (wait > 0) {
                    // eslint-disable-next-line no-await-in-loop
                    await sleep(wait, this._cancellable);
                }
                this._lastMusicBrainzRequest = nowMs();

                const message = Soup.Message.new('GET', `${MUSICBRAINZ_URL}${job.path}`);
                message.request_headers.append('Accept', 'application/json');
                // eslint-disable-next-line no-await-in-loop
                job.resolve(await this._send(message));
            } catch (e) {
                job.reject(e);
            }
        }
        this._pumping = false;
    }

    // Returns the recording's or artist's own URL relationships, which can
    // include links to streaming services. A release's links point at an
    // album, which does not say which track to play, so they are not used.
    async _fromMusicBrainz(path, urgent) {
        let response = await this._musicBrainzGet(path, urgent);
        // MusicBrainz answers 503 when it is busy; one retry after a pause usually works.
        if (response.status === Soup.Status.SERVICE_UNAVAILABLE) {
            await sleep(MUSICBRAINZ_RETRY_MS, this._cancellable);
            response = await this._musicBrainzGet(path, urgent);
        }
        const {status, body} = response;
        if (status === Soup.Status.NOT_FOUND)
            return [];
        if (status !== Soup.Status.OK)
            throw new Error(`MusicBrainz returned HTTP ${status}`);

        return (JSON.parse(body).relations ?? [])
            .map(relation => relation.url?.resource)
            .filter(Boolean);
    }
}
