// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {SERVICES} from './services.js';

export default class SwatchPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        // The window keeps the settings alive for as long as it is open.
        window._settings = this.getSettings();

        const page = new Adw.PreferencesPage();
        page.add(this._createSourceGroup(window._settings));
        page.add(this._createPlayerGroup(window._settings));
        page.add(this._createAboutGroup());
        window.add(page);
    }

    // The version, so testers and users reporting problems can say which
    // build they run. `make pack` adds the git commit to version-name.
    _createAboutGroup() {
        const group = new Adw.PreferencesGroup({title: 'About'});
        const version = this.metadata['version-name'] ??
            String(this.metadata.version ?? 'unknown');
        group.add(new Adw.ActionRow({
            title: 'Version',
            subtitle: version,
            subtitle_selectable: true,
        }));
        return group;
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
            description: 'Swatch finds each track on the service through links on MusicBrainz.',
        });

        // The drop-down lists "None" and then the services, in SERVICES order.
        const keys = ['', ...Object.keys(SERVICES)];
        const serviceRow = new Adw.ComboRow({
            title: 'Play on',
            model: Gtk.StringList.new(['None (open MusicBrainz)',
                ...Object.values(SERVICES).map(service => service.name)]),
            selected: Math.max(0, keys.indexOf(settings.get_string('service'))),
        });
        serviceRow.connect('notify::selected', () =>
            settings.set_string('service', keys[serviceRow.selected]));
        group.add(serviceRow);

        const webRow = new Adw.SwitchRow({
            title: 'Use the web player',
            subtitle: 'Open tracks in your browser instead of the desktop app',
        });
        settings.bind('use-web-player', webRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        group.add(webRow);

        const hideRow = new Adw.SwitchRow({
            title: 'Hide tracks that need an extra look-up',
            subtitle: 'Show only tracks with a known link on the chosen service',
        });
        settings.bind('hide-unplayable', hideRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        group.add(hideRow);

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
