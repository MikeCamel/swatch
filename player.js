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

// Some Flatpak builds drop the link argument (%u) from the .desktop file's
// Exec line, although the app itself accepts links on its command line (for
// example TIDAL Hi-Fi on Flathub). For those, run the Flatpak with the link
// directly.
function flatpakLauncher(appInfo) {
    const flatpakId = appInfo.get_string('X-Flatpak');
    if (!flatpakId)
        return null;
    return Gio.AppInfo.create_from_commandline(
        `flatpak run ${GLib.shell_quote(flatpakId)} %u`,
        appInfo.get_name(), Gio.AppInfoCreateFlags.SUPPORTS_URIS);
}

// The installed app to open the service's links with: the default handler for
// the link type if it is the chosen app, otherwise the first of the app's
// .desktop files that is installed and accepts links, otherwise a Flatpak
// whose .desktop file drops links.
function findApp(app, uri) {
    const scheme = GLib.uri_peek_scheme(uri);
    const handler = scheme ? Gio.AppInfo.get_default_for_uri_scheme(scheme) : null;
    if (handler && app.desktopIds.includes(handler.get_id()) && handler.supports_uris())
        return handler;

    const installed = app.desktopIds
        .map(desktopId => Gio.DesktopAppInfo.new(desktopId))
        .filter(appInfo => appInfo);
    return installed.find(appInfo => appInfo.supports_uris()) ??
        installed.map(flatpakLauncher).find(launcher => launcher) ??
        null;
}

// Opens a link in the chosen app, starting it if need be. The apps pass links
// on to a copy that is already running.
function openInApp(app, uri) {
    const appInfo = findApp(app, uri);
    if (!appInfo)
        throw new Error(`Swatch could not find ${app.name}. Check that it is installed.`);
    appInfo.launch_uris([uri], null);
}

async function playInApp(service, id) {
    const uri = service.appUri(id);
    const {app} = service;
    if (app.busName && await isRunning(app.busName)) {
        await Gio.DBus.session.call(
            app.busName, MPRIS_PATH, MPRIS_PLAYER, 'OpenUri',
            new GLib.Variant('(s)', [uri]),
            null, Gio.DBusCallFlags.NO_AUTO_START, -1, null);
        return;
    }

    // The apps handle their own links, so opening one starts the app (if need
    // be) and plays the track.
    openInApp(app, uri);
}

// Without a track ID, search the service: in the desktop app when it accepts
// search links, otherwise in the browser.
function searchFor(track, service, useWebPlayer) {
    const query = `${track.artist} ${track.title}`;
    if (service.appSearchUri && !useWebPlayer) {
        try {
            openInApp(service.app, service.appSearchUri(query));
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
        openInApp(service.app, service.artistAppUri(id));
    } catch (e) {
        if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
            return;
        console.error(`Swatch: could not open "${track.artist}": ${e.message}`);
        Main.notify('Swatch could not open the artist', e.message);
    }
}
