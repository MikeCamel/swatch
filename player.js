// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

Gio._promisify(Gio.DBusConnection.prototype, 'call', 'call_finish');

const MPRIS_PATH = '/org/mpris/MediaPlayer2';
const MPRIS_PLAYER = 'org.mpris.MediaPlayer2.Player';

function fillTemplate(template, track) {
    return template.replace(/\{(\w+)\}/g, (placeholder, field) => {
        const value = track[field];
        return value === undefined ? placeholder : encodeURIComponent(value ?? '');
    });
}

function openRecordingPage(track) {
    if (!track.recordingMbid)
        return;
    Gio.AppInfo.launch_default_for_uri(`https://musicbrainz.org/recording/${track.recordingMbid}`, null);
}

function openTidalSearch(track) {
    const query = encodeURIComponent(`${track.artist} ${track.title}`);
    Gio.AppInfo.launch_default_for_uri(`https://tidal.com/search?q=${query}`, null);
}

async function isRunning(busName) {
    const reply = await Gio.DBus.session.call(
        'org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
        'NameHasOwner', new GLib.Variant('(s)', [busName]),
        new GLib.VariantType('(b)'), Gio.DBusCallFlags.NONE, -1, null);
    const [running] = reply.deepUnpack();
    return running;
}

/**
 * Play a track through the configured MPRIS player.
 *
 * @param {object} track - a track as returned by fetchTracks()
 * @param {Gio.Settings} settings - the extension settings
 * @param {TidalResolver} resolver - finds Tidal IDs for templates using {tidalId}
 */
export async function playTrack(track, settings, resolver) {
    const busName = settings.get_string('player-bus-name');
    const template = settings.get_string('uri-template');

    try {
        if (!busName || !template) {
            openRecordingPage(track);
            Main.notify('Playback is not configured',
                'Set a player and URI template in the Swatch settings. Opened the recording on MusicBrainz instead.');
            return;
        }

        const values = {...track};
        if (template.includes('{tidalId}')) {
            values.tidalId = await resolver.resolve(track);
            if (!values.tidalId) {
                openTidalSearch(track);
                Main.notify('Tidal track not found',
                    `Opened a Tidal search for "${track.title}" in your browser.`);
                return;
            }
        }

        const uri = fillTemplate(template, values);
        if (await isRunning(busName)) {
            await Gio.DBus.session.call(
                busName, MPRIS_PATH, MPRIS_PLAYER, 'OpenUri',
                new GLib.Variant('(s)', [uri]),
                null, Gio.DBusCallFlags.NO_AUTO_START, -1, null);
        } else {
            // Players that handle their own URI scheme (SONE does for tidal://)
            // start up and play the track when given the link.
            try {
                Gio.AppInfo.launch_default_for_uri(uri, null);
            } catch {
                throw new Error('The player is not running, and no app is set up to open this link. Start the player and try again.');
            }
        }
    } catch (e) {
        if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
            return;
        console.error(`Swatch: could not play "${track.title}": ${e.message}`);
        Main.notify('Swatch could not play the track', e.message);
    }
}
