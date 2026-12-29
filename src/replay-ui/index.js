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
 * replay-ui.js is src/ui/theme.js, src/ui/header.js and client.js, with the site header
 * (views/partials/site-header.ejs) rendered in PT and EN, and the strings (from
 * translations/) and icons the client uses. replay-ui.css is src/ui/tokens.css (the
 * theme tokens), src/ui/header.css and replay-ui.css. See src/ui/index.js for how they
 * are built and served.
 */
const path = require('node:path');
const ejs = require('ejs');
const createI18n = require('i18n-node-yaml');
const ui = require('../ui');
const icons = require('../ui/icons');
const { THEME_IDS } = require('../ui/theme');

const CLIENT_FILE = path.join(__dirname, 'client.js');
const CSS_FILE = path.join(__dirname, 'replay-ui.css');
const TRANSLATIONS_DIR = path.join(__dirname, '..', '..', 'translations');
const VIEWS_DIR = path.join(__dirname, '..', '..', 'views');
const HEADER_VIEW = path.join(VIEWS_DIR, 'partials', 'site-header.ejs');

const LANGUAGES = { pt: 'pt_PT', en: 'en_GB' };

// The client's string names and their translation keys.
const STRINGS = {
    versions: 'wayback.nav-menu.versions',
    versionsResize: 'wayback.nav-menu.resize',
    versionsResizeHint: 'wayback.nav-menu.resize-hint',
    versionsShow: 'wayback.nav-menu.show',
    listVersions: 'wayback.options-menu.list-versions',
    searchOnSite: 'wayback.options-menu.search-on-site',
    technicalDetails: 'wayback.options-menu.technical-details',
    screenshot: 'wayback.options-menu.screenshot',
    print: 'wayback.options-menu.print',
    completePage: 'wayback.options-menu.complete-page',
    fullscreen: 'wayback.options-menu.fullscreen',
    oldBrowser: 'wayback.options-menu.replay-with-old-browser',
    pages: 'menu.pages.text',
    images: 'menu.images.text',
    ok: 'wayback.popups.buttons.ok',
    cancel: 'wayback.popups.buttons.cancel',
    close: 'menu.close',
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

// What createReplayUI (client.js) gets: the strings, icons and header of each language.
async function loadData() {
    const i18n = createI18n({ translationFolder: TRANSLATIONS_DIR, locales: Object.values(LANGUAGES) });
    await i18n.ready;
    const strings = {};
    const headers = {};
    for (const [language, locale] of Object.entries(LANGUAGES)) {
        const { t } = i18n.api(locale);
        strings[language] = Object.fromEntries(Object.entries(STRINGS).map(([name, key]) => [name, t(key)]));
        strings[language].months = MONTHS.map((month) => t('common.months.' + month));
        strings[language].date = t('common.date.long', Object.fromEntries(DATE_FIELDS.map((field) => [field, `{${field}}`])));
        headers[language] = await ejs.renderFile(HEADER_VIEW,
            { t, getLanguage: () => language, icon: icons.svg, themeIds: THEME_IDS, optionsMenu: true, capture: true },
            { views: [VIEWS_DIR] });
    }
    return { strings, icons: icons.data(), headers };
}

async function build() {
    const data = await loadData();
    const js = ui.banner('replay UI')
        + `(function () {\n${[ui.THEME_JS, ui.HEADER_JS, CLIENT_FILE].map((file) => ui.compact(ui.read(file))).join('\n')}\n`
        + `window.ArquivoReplayUI = createReplayUI(${ui.scriptLiteral(data)}, initHeader, createThemeManager);\n})();\n`;
    const css = ui.compact([ui.TOKENS_CSS, ui.HEADER_CSS, CSS_FILE].map(ui.read).join('\n'));
    return { js, css };
}

module.exports = {
    loadData,
    build,
    ...ui.serve(build),
};
