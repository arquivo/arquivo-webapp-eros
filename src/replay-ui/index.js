'use strict';

/**
 * The replay UI: the header, the main and options menus, the versions list and the
 * dialogs shown around an archived page. Any replay page loads it with two files:
 *
 *   <head>
 *     <link rel="stylesheet" href="https://arquivo.pt/replay-ui/replay-ui.css">
 *     <script src="https://arquivo.pt/replay-ui/replay-ui.js"></script>
 *   </head>
 *   <body>
 *     <div id="replay-ui">(a plain header, for when the files can't be loaded)</div>
 *     <iframe id="replay_iframe" src="..."></iframe>
 *     <script>ArquivoReplayUI.init({ container: '#replay-ui', iframe: '#replay_iframe', url, timestamp });</script>
 *   </body>
 *
 * Framed pywb and /wayback (views/pages/replay.ejs, the reference page) both do so;
 * the init options are listed in client.js, and docs/replay-ui.md describes it all.
 *
 * replay-ui.js is client.js with the PT and EN strings (from translations/) and the
 * icons (from Font Awesome Free) it uses; comments and indentation are left out of both
 * files. Both files are built on the first request
 * and kept in memory. They are sent with an ETag and Cache-Control: no-cache, so
 * pages pick up a new deploy of the webapp on their next load.
 */
const fs = require('node:fs');
const path = require('node:path');
const createI18n = require('i18n-node-yaml');

const CLIENT_FILE = path.join(__dirname, 'client.js');
const CSS_FILE = path.join(__dirname, 'replay-ui.css');
const TRANSLATIONS_DIR = path.join(__dirname, '..', '..', 'translations');
const ICONS_DIR = path.join(path.dirname(require.resolve('@fortawesome/fontawesome-free/package.json')), 'svgs', 'solid');

const LANGUAGES = { pt: 'pt_PT', en: 'en_GB' };

// The client's string names and their translation keys.
const STRINGS = {
    menu: 'menu.button',
    switchLanguage: 'menu.switch-language.text',
    copyLink: 'menu.copy-link.text',
    linkCopied: 'header.alert-container.url-copied',
    pages: 'menu.pages.text',
    newSearch: 'menu.pages.new-search.text',
    advancedSearch: 'menu.pages.advanced-search.text',
    images: 'menu.images.text',
    newImageSearch: 'menu.images.new-search.text',
    advancedImageSearch: 'menu.images.advanced-search.text',
    archivePageNow: 'menu.archivepagenow.text',
    about: 'menu.about.text',
    aboutUrl: 'menu.about.url',
    options: 'options.button',
    versions: 'wayback.nav-menu.versions',
    listVersions: 'wayback.options-menu.list-versions',
    searchOnSite: 'wayback.options-menu.search-on-site',
    technicalDetails: 'wayback.options-menu.technical-details',
    screenshot: 'wayback.options-menu.screenshot',
    print: 'wayback.options-menu.print',
    completePage: 'wayback.options-menu.complete-page',
    fullscreen: 'wayback.options-menu.fullscreen',
    oldBrowser: 'wayback.options-menu.replay-with-old-browser',
    ok: 'wayback.popups.buttons.ok',
    cancel: 'wayback.popups.buttons.cancel',
    close: 'wayback.popups.buttons.close',
    gotIt: 'wayback.cookie-notice.close',
    technicalDetailsTitle: 'wayback.popups.technical-details.accessibility',
    screenshotTitle: 'wayback.popups.screenshot.accessibility',
    screenshotConfirm: 'wayback.popups.screenshot.confirmation',
    printTitle: 'wayback.popups.print.accessibility',
    printConfirm: 'wayback.popups.print.confirmation',
    completePageTitle: 'wayback.popups.complete-the-page.accessibility',
    completePageConfirm: 'wayback.popups.complete-the-page.confirmation',
    completePageNotice: 'wayback.popups.complete-the-page.web-access-notice',
    oldBrowserConfirm: 'wayback.popups.replay-with-old-browser.confirmation',
    searchOnSiteTerms: 'wayback.popups.search-on-site.terms',
    searchOnSiteSubdomains: 'wayback.popups.search-on-site.include-subdomains',
    searchOnSiteHint: 'wayback.popups.search-on-site.subdomains-hint',
    cookieNotice: 'wayback.cookie-notice.text',
    cookiePolicy: 'wayback.cookie-notice.link-text',
    cookiePolicyUrl: 'wayback.cookie-notice.link-url',
    preservedBy: 'wayback.title.preserved-by-arquivo',
};
// Filled in by the client: {day} {month} {hours}h{minutes}, {year}
const DATE_FIELDS = ['day', 'month', 'year', 'hours', 'minutes'];
const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];

// The client's icon names and their Font Awesome Free (solid) files.
const ICONS = {
    menu: 'bars',
    options: 'ellipsis',
    close: 'xmark',
    language: 'earth-americas',
    copy: 'copy',
    pages: 'pager',
    images: 'images',
    search: 'magnifying-glass',
    advancedSearch: 'magnifying-glass-plus',
    archivePageNow: 'video',
    about: 'circle-info',
    list: 'list',
    table: 'table',
    camera: 'camera',
    print: 'print',
    completePage: 'laptop-medical',
    fullscreen: 'maximize',
};

const ICONS_LICENSE = 'Icons: Font Awesome Free by @fontawesome - https://fontawesome.com '
    + 'License - https://fontawesome.com/license/free (Icons: CC BY 4.0)';

async function loadStrings() {
    const i18n = createI18n({ translationFolder: TRANSLATIONS_DIR, locales: Object.values(LANGUAGES) });
    await i18n.ready;
    const strings = {};
    for (const [language, locale] of Object.entries(LANGUAGES)) {
        const { t } = i18n.api(locale);
        strings[language] = Object.fromEntries(Object.entries(STRINGS).map(([name, key]) => [name, t(key)]));
        strings[language].months = MONTHS.map((month) => t('common.months.' + month));
        strings[language].date = t('common.date.long', Object.fromEntries(DATE_FIELDS.map((field) => [field, `{${field}}`])));
    }
    return strings;
}

// Only the viewBox and path of each icon: the license is stated once, at the top of the file.
function loadIcons() {
    return Object.fromEntries(Object.entries(ICONS).map(([name, file]) => {
        const svg = fs.readFileSync(path.join(ICONS_DIR, file + '.svg'), 'utf8');
        const viewBox = /viewBox="([^"]+)"/.exec(svg)[1];
        const d = /<path d="([^"]+)"/.exec(svg)[1];
        return [name, { viewBox, d }];
    }));
}

// Drops comment lines, blocks and indentation. Only whole-line comments are dropped,
// so a // or /* inside a string is kept; client.js has no multi-line strings.
function compact(source) {
    let inBlock = false;
    return source.split('\n').map((line) => line.trim()).filter((line) => {
        if (inBlock) {
            inBlock = !line.endsWith('*/');
            return false;
        }
        if (line.startsWith('/*')) {
            inBlock = !line.endsWith('*/');
            return false;
        }
        return line && !line.startsWith('//');
    }).join('\n');
}

// JSON as a script literal: < is escaped so the text never closes a <script> element.
const scriptLiteral = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

// What createReplayUI (client.js) gets.
async function loadData() {
    return { strings: await loadStrings(), icons: loadIcons() };
}

async function build() {
    const data = await loadData();
    const client = compact(fs.readFileSync(CLIENT_FILE, 'utf8'));
    const js = `/*! Arquivo.pt replay UI. ${ICONS_LICENSE} */\n`
        + `(function () {\n${client}\nwindow.ArquivoReplayUI = createReplayUI(${scriptLiteral(data)});\n})();\n`;
    const css = compact(fs.readFileSync(CSS_FILE, 'utf8'));
    return { js, css };
}

let built;
const files = () => {
    built ??= build().catch((err) => {
        built = undefined;
        throw err;
    });
    return built;
};

function send(type, pick) {
    return (req, res, next) => {
        files().then((result) => {
            res.type(type).set('Cache-Control', 'no-cache').send(pick(result));
        }, next);
    };
}

module.exports = {
    loadData,
    build,
    js: send('js', (result) => result.js),
    css: send('css', (result) => result.css),
};
