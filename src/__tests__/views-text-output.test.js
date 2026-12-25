/** @jest-environment jsdom */
/* global DOMParser, Node, NodeFilter */

'use strict';

// Archive and request values (URLs, timestamps, dates, JSON) are rendered as text:
// HTML-escaped in markup, and as JSON literals in the replay page script.
// Templates are rendered directly with EJS, so no backend is involved; the output
// is parsed with the jsdom DOMParser.

const path = require('node:path');
const vm = require('node:vm');
const ejs = require('ejs');
const timestampToText = require('../utils/timestamp-to-text');
const isValidUrl = require('../utils/is-valid-url');
const icons = require('../ui/icons');
const { themeScript, replayThemeScript } = require('../ui');
const { THEME_IDS } = require('../ui/theme');

const VIEWS = path.join(__dirname, '../../views');

const CONFIG = {
    'pywb.url': 'https://replay.example.org/noFrame/replay',
    'screenshot.url': 'https://replay.example.org/screenshot',
    'oldweb.today.fullUrl': 'https://oldweb.example.org/?browser=ff10',
};

const TRANSLATIONS = {
    'common.date.long': '${day} ${month} ${hours}h${minutes}, ${year}',
    'common.date.short': '${day} ${month}',
    'common.months.01': 'Jan',
};

// Characters that must come out as text, plus a comment end.
const SPECIAL = 'https://example.com/a?b="1"&c=<i>\'x\'</i>-->';
const SPECIAL_ESCAPED = ejs.escapeXML(SPECIAL);

const NORMAL_URL = 'https://example.com/path/page.html?a=1&b=2';
const TIMESTAMP = '20230101120000';
const SPECIAL_TIMESTAMP = `${TIMESTAMP}"<i>&'-->`;

const translate = (month) => (key, vars = {}) =>
    (key === 'common.months.01' ? month : TRANSLATIONS[key] || key)
        .replace(/\$\{(\w+)\}/g, (_, name) => vars[name] ?? '');

const BASE_LOCALS = {
    t: translate(TRANSLATIONS['common.months.01']),
    utils: { timestampToText, isValidUrl },
    config: { get: (key) => CONFIG[key] },
    siteOrigin: 'https://www.example.org',
    getLanguage: () => 'en',
    icon: icons.svg,
    themeScript: themeScript(),
    replayThemeScript: replayThemeScript(),
    themeIds: THEME_IDS,
};

const render = (template, locals) =>
    ejs.renderFile(path.join(VIEWS, template), { ...BASE_LOCALS, ...locals }, { views: [VIEWS] });

const parse = (html) => new DOMParser().parseFromString(html, 'text/html');

// Elements with their attribute names, and comments, in document order: the same for
// any value when the values are text.
const structure = (html) => {
    const doc = parse(html);
    const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT);
    const nodes = [];
    while (walker.nextNode()) {
        const node = walker.currentNode;
        nodes.push(node.nodeType === Node.COMMENT_NODE
            ? '#comment'
            : [node.localName, ...node.getAttributeNames()].join(' '));
    }
    return nodes;
};

// Decoded attribute value and text of the first element matching the selector.
const attr = (html, selector, name) => parse(html).querySelector(selector).getAttribute(name);
const text = (html, selector) => parse(html).querySelector(selector).textContent;

const date = (month) => `1 ${month} 12h00, 2023`;

describe('views render archive and request values as text', () => {
    describe('replay page', () => {
        const renderPage = (url, timestamp = TIMESTAMP) => render('pages/replay.ejs', {
            requestedPage: { url, timestamp, fullUrl: `${timestamp}/${url}` },
        });

        // The options the page passes to ArquivoReplayUI.init, when replay-ui.js loaded.
        const initOptions = (html, { loaded = true } = {}) => {
            const script = [...parse(html).querySelectorAll('script:not([src])')].pop().textContent;
            let options;
            const ArquivoReplayUI = { init: (o) => { options = o; } };
            vm.runInNewContext(script, loaded ? { window: { ArquivoReplayUI }, ArquivoReplayUI } : { window: {} });
            return options;
        };

        it('should escape the values in the plain header and the iframe', async () => {
            const html = await renderPage(SPECIAL);

            expect(html).toContain(`src="${CONFIG['pywb.url']}/${TIMESTAMP}/${SPECIAL_ESCAPED}"`);
            expect(attr(html, '.replay-fallback a[href^="https://replay"]', 'href')).toBe(`${CONFIG['pywb.url']}/${TIMESTAMP}/${SPECIAL}`);
            expect(text(html, '.replay-fallback a[href^="https://replay"]')).toBe(SPECIAL);
            expect(attr(html, '#replay_iframe', 'title')).toBe(SPECIAL);
            expect(structure(html)).toEqual(structure(await renderPage(NORMAL_URL)));
        });

        it('should show the date in the plain header', async () => {
            const html = await renderPage(NORMAL_URL);

            expect(text(html, '.replay-fallback span')).toBe(date('Jan'));
        });

        it('should not call init when the replay UI is not loaded', async () => {
            expect(initOptions(await renderPage(NORMAL_URL), { loaded: false })).toBeUndefined();
        });

        it.each([
            ['special characters', SPECIAL, SPECIAL_TIMESTAMP],
            ['a normal URL', NORMAL_URL, TIMESTAMP],
            ['a closing tag', 'https://example.com/</script><b>', TIMESTAMP],
        ])('should read back the same values in the script for %s', async (_, url, timestamp) => {
            const html = await renderPage(url, timestamp);
            const options = initOptions(html);

            expect(html).not.toContain('<b>');
            expect(options).toEqual({
                container: '#replay-ui',
                iframe: '#replay_iframe',
                url,
                timestamp,
                language: 'en',
                waybackPrefix: '/wayback/',
                noFrameUrl: CONFIG['pywb.url'] + '/',
                screenshotUrl: CONFIG['screenshot.url'],
                oldBrowserUrl: CONFIG['oldweb.today.fullUrl'],
            });
        });
    });

    describe('URL search results', () => {
        const renderResults = (template, url, timestamp = TIMESTAMP) => render(template, {
            apiData: [{ timestamp, url }],
            requestData: new URLSearchParams({ q: url, from: '2023', to: '2023' }),
            suggestion: url,
        });

        it('should escape the URL in the list result link', async () => {
            const html = await renderResults('partials/url-list-results.ejs', SPECIAL);
            const links = html.match(/<a href="\/wayback\/[^"]*">/g);

            expect(links).toEqual([`<a href="/wayback/${TIMESTAMP}/${SPECIAL_ESCAPED}">`]);
            expect(attr(html, '.menu-pages-replay-date-hour a', 'href')).toBe(`/wayback/${TIMESTAMP}/${SPECIAL}`);
            expect(html).not.toContain(SPECIAL);
            expect(structure(html)).toEqual(structure(await renderResults('partials/url-list-results.ejs', NORMAL_URL)));
        });

        it('should escape the URL and the timestamp in the table result cell', async () => {
            const html = await renderResults('partials/url-table-results.ejs', SPECIAL, SPECIAL_TIMESTAMP);
            const cell = html.match(/<td class="year-month-data"[^>]*> <a [^>]*>/g);

            expect(cell).toEqual([
                `<td class="year-month-data" headers="year-2023" id="table-cell-${ejs.escapeXML(SPECIAL_TIMESTAMP)}"> <a href="/wayback/${ejs.escapeXML(SPECIAL_TIMESTAMP)}/${SPECIAL_ESCAPED}" title="${date('Jan')}">`,
            ]);
            expect(attr(html, 'td.year-month-data', 'id')).toBe(`table-cell-${SPECIAL_TIMESTAMP}`);
            expect(attr(html, 'td.year-month-data a', 'href')).toBe(`/wayback/${SPECIAL_TIMESTAMP}/${SPECIAL}`);
            expect(html).not.toContain(SPECIAL);
            expect(html).not.toContain(SPECIAL_TIMESTAMP);
            expect(structure(html)).toEqual(structure(await renderResults('partials/url-table-results.ejs', NORMAL_URL)));
        });
    });

    describe('replay versions menu', () => {
        const renderNav = (url) => render('partials/replay-nav.ejs', {
            apiData: [{ timestamp: TIMESTAMP, url }],
            requestData: new URLSearchParams({ url, timestamp: TIMESTAMP }),
        });

        it('should escape the URL in the version link', async () => {
            const html = await renderNav(SPECIAL);
            const links = html.match(/<li class="menu-pages-replay-date-hour[^"]*"><a [^>]*>/g);

            expect(links).toEqual([
                `<li class="menu-pages-replay-date-hour date-selected"><a href="/wayback/${TIMESTAMP}/${SPECIAL_ESCAPED}" replay-url="${SPECIAL_ESCAPED}" replay-timestamp="${TIMESTAMP}">`,
            ]);
            expect(attr(html, '.date-selected a', 'href')).toBe(`/wayback/${TIMESTAMP}/${SPECIAL}`);
            expect(structure(html)).toEqual(structure(await renderNav(NORMAL_URL)));
        });
    });

    describe('ArchivePageNow recording page', () => {
        const renderSave = (url) => render('pages/services-archivepagenow-save.ejs', {
            url: 'https://save.example.org/services/save/' + url,
            recordingUrl: `https://arquivo.example.org/wayback/${TIMESTAMP}/${url}`,
            liveUrl: url,
            originalUrl: '/services/archivepagenow',
            getLocales: () => ['en'],
        });

        it('should escape the recorder and recording addresses', async () => {
            const html = await renderSave(SPECIAL);

            expect(html).toContain(`src="https://save.example.org/services/save/${SPECIAL_ESCAPED}"`);
            expect(html).toContain(`href="https://arquivo.example.org/wayback/${TIMESTAMP}/${SPECIAL_ESCAPED}"`);
            expect(attr(html, '#replay_iframe', 'src')).toBe(`https://save.example.org/services/save/${SPECIAL}`);
            expect(attr(html, '#recording-url', 'href')).toBe(`https://arquivo.example.org/wayback/${TIMESTAMP}/${SPECIAL}`);
            expect(attr(html, '.aru-url', 'href')).toBe(SPECIAL);
            expect(html).not.toContain(SPECIAL);
            expect(structure(html)).toEqual(structure(await renderSave(NORMAL_URL)));
        });
    });

    describe('search results JSON', () => {
        const DATA = { q: SPECIAL, items: [{ title: 'a & b', url: SPECIAL }] };

        it('should escape the page results export and impact timeline', async () => {
            const html = await render('partials/pages-search-results.ejs', {
                apiData: { estimated_nr_results: 1, response_items: [], timeline: { impact: { 2023: SPECIAL } } },
                requestData: new URLSearchParams({ q: 'x' }),
                suggestion: 'x',
                exportObject: DATA,
            });

            expect(JSON.parse(text(html, '#options-export-json'))).toEqual(DATA);
            expect(JSON.parse(text(html, '#search-impact-timeline-json'))).toEqual({ 2023: SPECIAL });
            expect(html).not.toContain(SPECIAL);
        });

        it('should escape the image results export', async () => {
            const html = await render('partials/images-search-results.ejs', {
                apiData: { responseItems: [], totalItems: 1 },
                requestData: new URLSearchParams({ q: 'x', from: '2023', to: '2023' }),
                suggestion: 'x',
                exportObject: DATA,
            });

            expect(JSON.parse(text(html, '#options-export-json'))).toEqual(DATA);
            expect(html).not.toContain(SPECIAL);
        });
    });
});
