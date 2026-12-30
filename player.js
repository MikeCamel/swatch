// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {chosenService} from './services.js';

Gio._promisify(Gio.DBusConnection.prototype, 'call', 'call_finish');

const MPRIS_PATH = '/org/mpris/MediaPlayer2';
const MPRIS_PLAYER = 'org.mpris.MediaPlayer2.Player';

function openUri(uri) {
    Gio.AppInfo.launch_default_for_uri(uri, null);
}

async function isRunning(busName) {
    const reply = await Gio.DBus.session.call(
        'org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
        'NameHasOwner', new GLib.Variant('(s)', [busName]),
        new GLib.VariantType('(b)'), Gio.DBusCallFlags.NONE, -1, null);
    const [running] = reply.deepUnpack();
    return running;
}

async function playInApp(service, id) {
    const uri = service.appUri(id);
    if (await isRunning(service.busName)) {
        await Gio.DBus.session.call(
            service.busName, MPRIS_PATH, MPRIS_PLAYER, 'OpenUri',
            new GLib.Variant('(s)', [uri]),
            null, Gio.DBusCallFlags.NO_AUTO_START, -1, null);
        return;
    }

    // The apps handle their own links, so opening one starts the app and
    // plays the track.
    try {
        openUri(uri);
    } catch {
        throw new Error(`${service.name} is not running, and no app is set up to open its links. ` +
            'Start it and try again.');
    }
}

// Without a track ID, search the service: in the desktop app when it accepts
// search links, otherwise in the browser.
function searchFor(track, service, useWebPlayer) {
    const query = `${track.artist} ${track.title}`;
    if (service.appSearchUri && !useWebPlayer) {
        try {
            openUri(service.appSearchUri(query));
            return;
        } catch {
            // No app handles the link; fall back to the browser.
        }
    }
    openUri(service.searchUrl(query));
    Main.notify(`Not found on ${service.name}`,
        `Opened a search for "${track.title}" in your browser.`);
}

/**
 * Play a track on the streaming service chosen in the settings.
 *
 * @param {object} track - a track as returned by fetchTracks()
 * @param {Gio.Settings} settings - the extension settings
 * @param {LinkResolver} resolver - finds the track's ID on the service
 */
export async function playTrack(track, settings, resolver) {
    const service = chosenService(settings);

    try {
        if (!service) {
            if (track.recordingMbid)
                openUri(`https://musicbrainz.org/recording/${track.recordingMbid}`);
            Main.notify('No player chosen',
                'Choose one in the Swatch settings. Opened the recording on MusicBrainz instead.');
            return;
        }

        const useWebPlayer = settings.get_boolean('use-web-player');
        const id = await resolver.resolve(track, service, true);
        if (!id) {
            searchFor(track, service, useWebPlayer);
            return;
        }

        if (useWebPlayer)
            openUri(service.webUrl(id));
        else
            await playInApp(service, id);
    } catch (e) {
        if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
            return;
        console.error(`Swatch: could not play "${track.title}": ${e.message}`);
        Main.notify('Swatch could not play the track', e.message);
    }
}

/**
 * Open a track's artist on the streaming service chosen in the settings, or
 * on MusicBrainz when there is no service or no link to the artist.
 *
 * @param {object} track - a track as returned by fetchTracks()
 * @param {Gio.Settings} settings - the extension settings
 * @param {LinkResolver} resolver - finds the artist's ID on the service
 */
export async function openArtist(track, settings, resolver) {
    const musicBrainzUrl = `https://musicbrainz.org/artist/${track.artistMbid}`;
    const service = chosenService(settings);

    try {
        const id = service ? await resolver.resolveArtist(track, service) : null;
        if (!id) {
            openUri(musicBrainzUrl);
            if (service) {
                Main.notify(`${track.artist} not linked to ${service.name}`,
                    'Opened the artist on MusicBrainz instead.');
            }
            return;
        }

        // Opening the link (not MPRIS OpenUri, which is for playing) shows the
        // artist page in the app, starting it if need be.
        if (settings.get_boolean('use-web-player')) {
            openUri(service.artistWebUrl(id));
            return;
        }
        try {
            openUri(service.artistAppUri(id));
        } catch {
            openUri(service.artistWebUrl(id));
        }
    } catch (e) {
        if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
            return;
        console.error(`Swatch: could not open "${track.artist}": ${e.message}`);
        Main.notify('Swatch could not open the artist', e.message);
    }
}
