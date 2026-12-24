'use strict';

/**
 * The theme tokens and the site header's script and stylesheet, for the webapp pages:
 *
 *   /ui/tokens.css  src/ui/tokens.css, the theme tokens (docs/themes.md)
 *   /ui/header.css  src/ui/header.css
 *   /ui/header.js   src/ui/theme.js and src/ui/header.js, run on each .aru-site
 *                   element (the header rendered by views/partials/site-header.ejs),
 *                   with a theme manager for its Aparência entry
 *
 * The replay UI (src/replay-ui) bundles the same files into replay-ui.js and
 * replay-ui.css. Files are built on the first request and kept in memory, without
 * comments or indentation. They are sent with an ETag and Cache-Control: no-cache, so
 * pages pick up a new deploy of the webapp on their next load.
 *
 * themeScript() is the early theme script that every webapp page inlines in <head>
 * (views/templates/theme-script.ejs): src/ui/theme.js, run with startTheme(window).
 * replayThemeScript() is the one of the reference replay page (views/pages/replay.ejs),
 * run with startReplayTheme(window).
 */
const fs = require('node:fs');
const path = require('node:path');
const icons = require('./icons');

const HEADER_JS = path.join(__dirname, 'header.js');
const HEADER_CSS = path.join(__dirname, 'header.css');
const TOKENS_CSS = path.join(__dirname, 'tokens.css');
const THEME_JS = path.join(__dirname, 'theme.js');

const read = (file) => fs.readFileSync(file, 'utf8');

// Drops comment lines, blocks and indentation. Only whole-line comments are dropped,
// so a // or /* inside a string is kept; the scripts have no multi-line strings.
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

// The first line of each script.
const banner = (name) => `/*! Arquivo.pt ${name}. ${icons.LICENSE} */\n`;

/**
 * Serves the { js, css } that build() resolves to, building them on the first request.
 * Returns { js, css } request handlers.
 */
function serve(build) {
    let built;
    const files = () => {
        built ??= build().catch((err) => {
            built = undefined;
            throw err;
        });
        return built;
    };
    const send = (type) => (req, res, next) => {
        files().then((result) => {
            res.type(type).set('Cache-Control', 'no-cache').send(result[type]);
        }, next);
    };
    return { js: send('js'), css: send('css') };
}

async function buildHeader() {
    const js = banner('site header')
        + `(function () {\n${compact(read(THEME_JS))}\n${compact(read(HEADER_JS))}\n`
        + 'const start = () => document.querySelectorAll(\'.aru-site\').forEach((root) => initHeader(root, { themes: createThemeManager(window) }));\n'
        + 'if (document.readyState === \'loading\') document.addEventListener(\'DOMContentLoaded\', start); else start();\n'
        + '})();\n';
    return { js, css: compact(read(HEADER_CSS)) };
}

// src/ui/theme.js run with start(window): the same text on every page and for every
// request, so that a Content-Security-Policy can allow it by its hash.
const earlyThemeScript = (start) => `(function () {\n${compact(read(THEME_JS))}\n${start}(window);\n})();`;
const themeScript = () => earlyThemeScript('startTheme');
const replayThemeScript = () => earlyThemeScript('startReplayTheme');

async function buildTokens() {
    return { css: compact(read(TOKENS_CSS)) };
}

module.exports = {
    HEADER_JS,
    HEADER_CSS,
    TOKENS_CSS,
    THEME_JS,
    read,
    compact,
    scriptLiteral,
    banner,
    serve,
    buildHeader,
    buildTokens,
    themeScript,
    replayThemeScript,
    header: serve(buildHeader),
    tokens: serve(buildTokens),
};
