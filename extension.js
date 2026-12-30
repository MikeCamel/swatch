// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {playTrack} from './player.js';
import {TidalResolver} from './resolvers/tidal.js';
import {fetchTracks} from './sources/listenbrainz.js';

// How long to keep looking for playable tracks before showing what was found.
const PLAYABLE_SEARCH_LIMIT_S = 60;

const Indicator = GObject.registerClass(
class SwatchIndicator extends PanelMenu.Button {
    _init(extension) {
        super._init(0.0, 'Swatch');

        this._extension = extension;
        this._settings = extension.getSettings();
        this._tracks = null;
        this._fetchedAt = 0;
        this._cancellable = null;
        this._showGeneration = 0;
        this._resolver = new TidalResolver(this._settings);

        this.add_child(new St.Icon({
            icon_name: 'audio-x-generic-symbolic',
            style_class: 'system-status-icon',
        }));

        this._trackSection = new PopupMenu.PopupMenuSection();
        this.menu.addMenuItem(this._trackSection);

        // addMenuItem() links the section to the menu; then move it into a
        // scroll view so a long list can't push Refresh and Settings off screen.
        this.menu.box.remove_child(this._trackSection.actor);
        const scrollView = new St.ScrollView({
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            child: this._trackSection.actor,
        });
        this.menu.box.insert_child_at_index(scrollView, 0);
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        const refreshItem = new PopupMenu.PopupMenuItem('Refresh');
        refreshItem.connect('activate', () => this._refresh(true));
        this.menu.addMenuItem(refreshItem);

        const settingsItem = new PopupMenu.PopupMenuItem('Settings');
        settingsItem.connect('activate', () => extension.openPreferences());
        this.menu.addMenuItem(settingsItem);

        this.menu.connectObject('open-state-changed',
            (_menu, open) => {
                if (open)
                    this._refresh(false);
            }, this);

        // These only change which of the fetched tracks are shown.
        for (const key of ['hide-unplayable', 'track-count']) {
            this._settings.connectObject(`changed::${key}`, () => {
                if (this._tracks)
                    this._showTracks(this._tracks);
            }, this);
        }

        // Cached tracks are stale once the user changes.
        this._settings.connectObject('changed::listenbrainz-user', () => {
            this._fetchedAt = 0;
        }, this);

        this._showMessage('Open the menu to load recommendations');
    }

    destroy() {
        this._showGeneration++;
        this._cancellable?.cancel();
        this._cancellable = null;
        this._resolver.destroy();
        this._resolver = null;
        this._settings.disconnectObject(this);
        this._settings = null;
        this._extension = null;
        this._tracks = null;
        super.destroy();
    }

    async _refresh(force) {
        const maxAge = this._settings.get_int('cache-hours') * 3600 * 1000;
        const fresh = this._tracks && Date.now() - this._fetchedAt < maxAge;
        if (!force && (fresh || this._cancellable))
            return;

        this._cancellable?.cancel();
        const cancellable = new Gio.Cancellable();
        this._cancellable = cancellable;
        this._showMessage('Loading…');

        let tracks = null;
        let error = null;
        try {
            tracks = await fetchTracks(this._settings, cancellable);
        } catch (e) {
            error = e;
        }

        // Superseded by a newer request, or the extension was disabled.
        if (cancellable.is_cancelled())
            return;
        this._cancellable = null;

        if (error) {
            console.error(`Swatch: ${error.message}`);
            this._tracks = null;
            this._showMessage(`Could not load recommendations: ${error.message}`);
        } else if (tracks.length === 0) {
            this._tracks = null;
            const user = this._settings.get_string('listenbrainz-user');
            this._showMessage(`ListenBrainz has no recommendations for ${user} yet`);
        } else {
            this._tracks = tracks;
            this._fetchedAt = Date.now();
            this._showTracks(tracks);
        }
    }

    _showMessage(text) {
        this._showGeneration++;
        this._trackSection.removeAll();
        this._trackSection.addMenuItem(new PopupMenu.PopupMenuItem(text, {reactive: false}));
    }

    _showTracks(tracks) {
        this._trackSection.removeAll();
        const count = this._settings.get_int('track-count');
        const template = this._settings.get_string('uri-template');
        const lookingUp = this._settings.get_string('player-bus-name') !== '' &&
            template.includes('{tidalId}');

        if (lookingUp && this._settings.get_boolean('hide-unplayable')) {
            this._showPlayableOnly(tracks, count);
            return;
        }

        const generation = ++this._showGeneration;
        for (const track of tracks.slice(0, count)) {
            const {item, flag} = this._createTrackItem(track);
            this._trackSection.addMenuItem(item);
            if (!lookingUp)
                continue;
            // Flag rows that will play directly. Answers are cached, so clicks are quicker too.
            this._resolver.resolve(track).then(id => {
                // Skip rows replaced by a refresh since the lookup started.
                if (id && generation === this._showGeneration)
                    flag.opacity = 255;
            }).catch(() => {});
        }
    }

    // Works down the playlist until it has found enough tracks with a direct
    // link, adding each row as its link is found.
    async _showPlayableOnly(tracks, count) {
        const generation = ++this._showGeneration;
        const status = new PopupMenu.PopupMenuItem('Checking which tracks will play…', {reactive: false});
        this._trackSection.addMenuItem(status);

        const deadline = GLib.get_monotonic_time() + PLAYABLE_SEARCH_LIMIT_S * 1000000;
        let shown = 0;
        let timedOut = false;
        for (const track of tracks) {
            if (shown >= count)
                break;
            if (GLib.get_monotonic_time() > deadline) {
                timedOut = true;
                break;
            }

            let id;
            try {
                // One at a time, so the search stops as soon as enough are found
                // and MusicBrainz is not asked about the rest of the playlist.
                // eslint-disable-next-line no-await-in-loop
                id = await this._resolver.resolve(track);
            } catch {
                return; // cancelled: the extension was disabled
            }
            if (generation !== this._showGeneration)
                return;

            if (id) {
                const {item, flag} = this._createTrackItem(track);
                flag.opacity = 255;
                this._trackSection.addMenuItem(item, shown);
                shown++;
            }
        }

        // Answers found so far are cached, so a refresh carries on from here.
        if (timedOut)
            status.label.text = `Found ${shown} of ${count} in a minute. Refresh to look further.`;
        else if (shown === 0)
            status.label.text = 'None of these tracks has a direct link';
        else
            status.destroy();
    }

    _createTrackItem(track) {
        const item = new PopupMenu.PopupBaseMenuItem();
        item.connect('activate', () => playTrack(track, this._settings, this._resolver));

        // Transparent until a link is found, so rows stay aligned.
        const flag = new St.Icon({
            icon_name: 'media-playback-start-symbolic',
            style_class: 'popup-menu-icon',
            y_align: Clutter.ActorAlign.CENTER,
            opacity: 0,
        });
        item.add_child(flag);

        const labels = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            style: 'max-width: 24em;',
        });
        labels.add_child(new St.Label({text: track.title}));
        const details = track.album ? `${track.artist} · ${track.album}` : track.artist;
        labels.add_child(new St.Label({text: details, style_class: 'dim-label'}));
        item.add_child(labels);

        if (track.artistMbid) {
            const artistButton = new St.Button({
                style_class: 'icon-button',
                accessible_name: 'Artist on MusicBrainz',
                y_align: Clutter.ActorAlign.CENTER,
                child: new St.Icon({
                    icon_name: 'help-about-symbolic',
                    style_class: 'popup-menu-icon',
                }),
            });
            artistButton.connect('clicked', () => {
                Gio.AppInfo.launch_default_for_uri(
                    `https://musicbrainz.org/artist/${track.artistMbid}`, null);
                this.menu.close();
            });
            item.add_child(artistButton);
        }

        return {item, flag};
    }
});

export default class SwatchExtension extends Extension {
    enable() {
        this._indicator = new Indicator(this);
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
