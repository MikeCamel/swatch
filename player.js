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

/**
 * Play a track. Placeholder until a real player integration exists.
 *
 * @param {object} track - a track as returned by fetchTracks()
 * @param {Gio.Settings} settings - the extension settings
 */
export async function playTrack(track, settings) {
    const busName = settings.get_string('player-bus-name');
    const template = settings.get_string('uri-template');

    try {
        if (!busName || !template) {
            openRecordingPage(track);
            Main.notify('Playback is not configured',
                'Set a player and URI template in the Swatch settings. Opened the recording on MusicBrainz instead.');
            return;
        }

        await Gio.DBus.session.call(
            busName, MPRIS_PATH, MPRIS_PLAYER, 'OpenUri',
            new GLib.Variant('(s)', [fillTemplate(template, track)]),
            null, Gio.DBusCallFlags.NONE, -1, null);
    } catch (e) {
        console.error(`Swatch: could not play "${track.title}": ${e.message}`);
        Main.notify('Swatch could not play the track', e.message);
    }
}
