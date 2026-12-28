'use strict';

// The early theme script in the webapp pages and the reference replay page
// (views/templates/theme-script.ejs, docs/themes.md "Choosing a theme"): static text,
// the same for every request, before every stylesheet and script of the page.

jest.mock('../../src/apis/page-search-api');
jest.mock('../../src/apis/image-search-api');
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');

const fs = require('node:fs');
const path = require('node:path');
const ejs = require('ejs');
const request = require('supertest');
const app = require('../../app');
const ui = require('../ui');
const timestampToText = require('../utils/timestamp-to-text');

const VIEWS = path.join(__dirname, '..', '..', 'views');
const PARTIAL = path.join(VIEWS, 'templates', 'theme-script.ejs');
const readView = (file) => fs.readFileSync(path.join(VIEWS, file), 'utf8');

const SCRIPT = `<script>${ui.themeScript()}</script>\n`;
const HOSTILE = '</script><script>alert(1)</script>"\'<!--';

// Request data as the views get it, every value hostile.
const hostileLocals = () => {
    const query = { theme: HOSTILE, q: HOSTILE, l: HOSTILE };
    return {
        originalUrl: `/?theme=${HOSTILE}`,
        query,
        requestData: new URLSearchParams(query),
        session: { theme: HOSTILE },
        theme: HOSTILE,
        pagename: HOSTILE,
        meta: { query: HOSTILE },
        t: () => HOSTILE,
        getLanguage: () => HOSTILE,
        config: { get: () => HOSTILE },
    };
};

// The <script> elements and stylesheet links of a page, in order.
const scriptsAndStylesheets = (html) => [...html.matchAll(/<script\b[^>]*>|<link\b[^>]*rel="stylesheet"[^>]*>/g)].map((match) => match[0]);
const inlineScripts = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);

describe('views/templates/theme-script.ejs', () => {
    it('outputs the early theme script and nothing else', () => {
        const source = readView('templates/theme-script.ejs');

        expect(source.match(/<%[-=_]?(?!#)/g)).toEqual(['<%-']);
        expect(source).toContain('<script><%- themeScript %></script>');
    });

    it('renders the same bytes whatever the request', async () => {
        const plain = await ejs.renderFile(PARTIAL, { themeScript: app.locals.themeScript });
        const hostile = await ejs.renderFile(PARTIAL, { ...hostileLocals(), themeScript: app.locals.themeScript });

        expect(plain).toBe(SCRIPT);
        expect(hostile).toBe(plain);
    });

    it('is in views/templates/head.ejs, before the stylesheets', () => {
        const head = readView('templates/head.ejs');

        expect(head.indexOf('include("theme-script")')).toBeGreaterThan(-1);
        expect(head.indexOf('include("theme-script")')).toBeLessThan(head.indexOf('include("javascript_and_css_links")'));
        expect(head.slice(0, head.indexOf('include("theme-script")'))).not.toMatch(/<link[^>]*stylesheet|<style|<script/);
    });
});

describe('the webapp pages', () => {
    it.each(fs.readdirSync(path.join(VIEWS, 'pages')).filter((file) => file !== 'replay.ejs'))(
        '%s includes views/templates/head.ejs before its own stylesheets',
        (file) => {
            const page = readView(path.join('pages', file));
            const head = page.indexOf('include("../templates/head"');

            expect(head).toBeGreaterThan(-1);
            expect(page.slice(0, head)).not.toMatch(/<link[^>]*stylesheet|<style|<script/);
        },
    );

    it.each(['/', '/page/advanced/search', '/services/archivepagenow', '/services/complete-page?url=http://www.fccn.pt/&timestamp=20150615120000', '/no-such-page'])(
        '%s runs the early theme script first, before every stylesheet',
        async (url) => {
            const response = await request(app).get(url);

            expect(scriptsAndStylesheets(response.text)[0]).toBe('<script>');
            expect(inlineScripts(response.text)[0]).toBe(ui.themeScript());
        },
    );

    it('sends the same early theme script for a request full of markup', async () => {
        const response = await request(app)
            .get('/')
            .query({ theme: HOSTILE, q: HOSTILE })
            .set('Cookie', `i18n=${encodeURIComponent(HOSTILE)}`);

        expect(inlineScripts(response.text)[0]).toBe(ui.themeScript());
    });
});

describe('the reference replay page (views/pages/replay.ejs)', () => {
    // The page as src/wayback.js renders it, for an archived page whose address has a
    // theme=default pair and markup in it.
    const renderReplay = (locals = {}) => ejs.renderFile(path.join(VIEWS, 'pages', 'replay.ejs'), {
        ...app.locals,
        t: (key) => key,
        getLanguage: () => 'en',
        utils: { timestampToText },
        requestedPage: { url: `http://www.fccn.pt/?theme=default&q=${HOSTILE}`, timestamp: '20150615120000', fullUrl: `20150615120000/http://www.fccn.pt/?theme=default&q=${HOSTILE}` },
        ...locals,
    }, { views: [VIEWS] });

    it('runs its early theme script first, before every stylesheet and script', async () => {
        const html = await renderReplay();

        expect(scriptsAndStylesheets(html)[0]).toBe('<script>');
        expect(inlineScripts(html)[0]).toBe(ui.replayThemeScript());
        expect(html.indexOf('<script>')).toBeLessThan(html.search(/<link[^>]*stylesheet|<style|<script src/));
    });

    it('sends the same early theme script whatever the request', async () => {
        const hostile = hostileLocals();
        const html = await renderReplay({ query: hostile.query, originalUrl: hostile.originalUrl, theme: HOSTILE, session: hostile.session });

        expect(inlineScripts(html)[0]).toBe(ui.replayThemeScript());
    });

    it('includes it through views/templates/theme-script.ejs', () => {
        const page = readView(path.join('pages', 'replay.ejs'));

        expect(page).toContain('include("../templates/theme-script", { themeScript: replayThemeScript })');
        expect(page.indexOf('include("../templates/theme-script"')).toBeLessThan(page.indexOf('<link rel="stylesheet"'));
    });
});
