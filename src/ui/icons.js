'use strict';

/**
 * The icons of the site header and the replay UI: Font Awesome Free (solid), drawn as
 * inline SVG so that pages don't need the icon font for them. Only the viewBox and the
 * path of each icon are kept; the license is stated where they are published.
 */
const fs = require('node:fs');
const path = require('node:path');

const ICONS_DIR = path.join(path.dirname(require.resolve('@fortawesome/fontawesome-free/package.json')), 'svgs', 'solid');

const LICENSE = 'Icons: Font Awesome Free by @fontawesome - https://fontawesome.com '
    + 'License - https://fontawesome.com/license/free (Icons: CC BY 4.0)';

// Icon names and their Font Awesome files.
const FILES = {
    menu: 'bars',
    options: 'ellipsis',
    close: 'xmark',
    language: 'earth-americas',
    appearance: 'circle-half-stroke',
    copy: 'copy',
    pages: 'pager',
    images: 'images',
    search: 'magnifying-glass',
    advancedSearch: 'magnifying-glass-plus',
    archivePageNow: 'video',
    about: 'circle-info',
    list: 'list',
    table: 'table',
    calendar: 'calendar-days',
    camera: 'camera',
    print: 'print',
    completePage: 'laptop-medical',
    fullscreen: 'maximize',
    download: 'file-arrow-down',
    stop: 'stop',
    grip: 'ellipsis-vertical',
    expand: 'chevron-right',
};

let loaded;
// { name: { viewBox, d } } for every icon.
function data() {
    loaded ??= Object.fromEntries(Object.entries(FILES).map(([name, file]) => {
        const svg = fs.readFileSync(path.join(ICONS_DIR, file + '.svg'), 'utf8');
        return [name, { viewBox: /viewBox="([^"]+)"/.exec(svg)[1], d: /<path\b[^>]*\sd="([^"]+)"/.exec(svg)[1] }];
    }));
    return loaded;
}

// The icon as SVG markup, hidden from assistive technology: the text next to it names it.
function svg(name) {
    const { viewBox, d } = data()[name];
    return `<svg class="aru-icon" viewBox="${viewBox}" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
}

module.exports = { LICENSE, data, svg };
