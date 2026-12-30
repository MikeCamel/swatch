// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright 2026 Mike Bursell
//
// Based on GNOME Shell's own eslint.config.js (tools/eslint.config.js, 51.2).

import {defineConfig} from '@eslint/config-helpers';
import gnome from 'eslint-config-gnome';

export default defineConfig([
    gnome.configs.recommended,
    {
        ignores: ['node_modules'],
    }, {
        rules: {
            camelcase: ['error', {properties: 'never'}],
            'consistent-return': 'error',
            'eqeqeq': ['error', 'smart'],
            'key-spacing': ['error', {
                mode: 'minimum',
                beforeColon: false,
                afterColon: true,
            }],
            'prefer-arrow-callback': 'error',
            'prefer-const': ['error', {destructuring: 'all'}],
        },
    },
]);
