// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class SwatchPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        // The window keeps the settings alive for as long as it is open.
        window._settings = this.getSettings();

        const page = new Adw.PreferencesPage();
        page.add(this._createSourceGroup(window._settings));
        page.add(this._createPlayerGroup(window._settings));
        page.add(this._createTidalGroup(window._settings));
        window.add(page);
    }

    _createSourceGroup(settings) {
        const group = new Adw.PreferencesGroup({
            title: 'Recommendations',
            description: 'Tracks come from the recommendation playlists ListenBrainz creates for a user.',
        });

        const userRow = new Adw.EntryRow({title: 'ListenBrainz user'});
        settings.bind('listenbrainz-user', userRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        group.add(userRow);

        group.add(this._createSpinRow(settings, 'track-count', 'Number of tracks', 1, 50));

        const cacheRow = this._createSpinRow(settings, 'cache-hours', 'Cache lifetime (hours)', 0, 168);
        cacheRow.subtitle = 'Zero fetches every time the menu opens';
        group.add(cacheRow);

        return group;
    }

    _createPlayerGroup(settings) {
        const group = new Adw.PreferencesGroup({
            title: 'Playback',
            description: 'Optional. Without these, a click opens the recording on MusicBrainz. ' +
                'Placeholders: {title}, {artist}, {album}, {recordingMbid}, {artistMbid}, {tidalId}.',
        });

        const busRow = new Adw.EntryRow({title: 'Player D-Bus name (MPRIS)'});
        settings.bind('player-bus-name', busRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        group.add(busRow);

        const templateRow = new Adw.EntryRow({title: 'Track URI template'});
        settings.bind('uri-template', templateRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        group.add(templateRow);

        const hideRow = new Adw.SwitchRow({
            title: 'Hide tracks that need an extra look-up',
            subtitle: 'Show only tracks with a known link for the player. ' +
                'Applies when the template uses {tidalId}.',
        });
        settings.bind('hide-unplayable', hideRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        group.add(hideRow);

        return group;
    }

    _createTidalGroup(settings) {
        const group = new Adw.PreferencesGroup({
            title: 'Tidal',
            description: 'Needed only for templates using {tidalId}. Swatch asks MusicBrainz for a ' +
                'Tidal link first, and searches Tidal with the app below if there is none. ' +
                'The secret is stored unencrypted in your dconf settings.',
        });

        const linkRow = new Adw.ActionRow({
            title: 'Create a Tidal developer app',
            subtitle: 'developer.tidal.com',
            activatable: true,
        });
        linkRow.add_suffix(new Gtk.Image({icon_name: 'adw-external-link-symbolic'}));
        linkRow.connect('activated', () =>
            Gio.AppInfo.launch_default_for_uri('https://developer.tidal.com', null));
        group.add(linkRow);

        const countryRow = new Adw.EntryRow({title: 'Country code (for example GB)'});
        settings.bind('tidal-country', countryRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        group.add(countryRow);

        const idRow = new Adw.EntryRow({title: 'Client ID'});
        settings.bind('tidal-client-id', idRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        group.add(idRow);

        const secretRow = new Adw.PasswordEntryRow({title: 'Client secret'});
        settings.bind('tidal-client-secret', secretRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        group.add(secretRow);

        return group;
    }

    _createSpinRow(settings, key, title, lower, upper) {
        const row = new Adw.SpinRow({
            title,
            adjustment: new Gtk.Adjustment({
                lower,
                upper,
                step_increment: 1,
                page_increment: 5,
            }),
        });
        settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }
}
