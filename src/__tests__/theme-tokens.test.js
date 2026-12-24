'use strict';

// The theme tokens (src/ui/tokens.css, docs/themes.md): served as /ui/tokens.css, loaded
// by every webapp page, and at the start of replay-ui.css.

jest.mock('../../src/apis/page-search-api');
jest.mock('../../src/apis/image-search-api');
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');

const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const app = require('../../app');
const ui = require('../ui');
const replayUi = require('../replay-ui');

const VIEWS = path.join(__dirname, '..', '..', 'views');
const readView = (file) => fs.readFileSync(path.join(VIEWS, file), 'utf8');

const CORE_TOKENS = [
    '--aru-color-background', '--aru-color-surface', '--aru-color-text', '--aru-color-text-muted',
    '--aru-color-link', '--aru-color-link-visited', '--aru-color-accent', '--aru-color-on-accent',
    '--aru-color-border', '--aru-color-focus', '--aru-color-header-bg', '--aru-color-header-text',
    '--aru-font-family-base', '--aru-radius',
];

// The stylesheets a piece of markup links, in order.
const stylesheets = (html) => [...html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"/g)].map((match) => match[1]);

describe('GET /ui/tokens.css', () => {
    it('sends the tokens, revalidated on each load', async () => {
        const response = await request(app).get('/ui/tokens.css');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toMatch(/^text\/css/);
        expect(response.headers['cache-control']).toBe('no-cache');
        expect(response.headers.etag).toBeDefined();
        expect(response.text).toMatch(/^:root \{\n/);
        for (const token of CORE_TOKENS) {
            expect(response.text).toContain(`\n${token}: `);
        }
    });

    it('answers 304 when the tokens did not change', async () => {
        const first = await request(app).get('/ui/tokens.css');
        const second = await request(app).get('/ui/tokens.css').set('If-None-Match', first.headers.etag);

        expect(second.status).toBe(304);
    });

    it('leaves out comments and indentation', async () => {
        const { css } = await ui.buildTokens();

        expect(css.split('\n').filter((line) => /^\s|^\/\*/.test(line))).toEqual([]);
    });

    it('only sets --aru- custom properties on :root, so it changes nothing on the pages that load it', async () => {
        const { css } = await ui.buildTokens();
        const lines = css.split('\n');
        const selectors = lines.filter((line) => line.endsWith('{'));
        const declarations = lines.filter((line) => !line.endsWith('{') && line !== '}');

        expect(selectors).toContain(':root {');
        expect(selectors.filter((line) => !/^:root(\[data-theme="[a-z0-9-]+"\])? \{$/.test(line))).toEqual([]);
        expect(declarations.length).toBeGreaterThan(CORE_TOKENS.length);
        expect(declarations.filter((line) => !/^--aru-[a-z0-9-]+: [^;]+;$/.test(line))).toEqual([]);
    });
});

describe('replay-ui.css', () => {
    it('starts with the tokens', async () => {
        const [{ css }, tokens] = await Promise.all([replayUi.build(), ui.buildTokens()]);

        expect(css.startsWith(tokens.css + '\n')).toBe(true);
    });

    it('gives the dialog backdrop the Default overlay as its fallback', () => {
        const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
        const overlay = /--aru-color-overlay: ([^;]+);/.exec(read('ui/tokens.css'))[1];

        expect(read('replay-ui/replay-ui.css')).toContain(`background: var(--aru-color-overlay, ${overlay});`);
    });
});

describe('the webapp pages', () => {
    it('load the tokens through the template every page but replay.ejs includes', () => {
        expect(stylesheets(readView('templates/javascript_and_css_links.ejs'))).toContain('/ui/tokens.css');
    });

    it.each(fs.readdirSync(path.join(VIEWS, 'pages')))('%s does not link the tokens itself', (file) => {
        const own = stylesheets(readView(path.join('pages', file)));

        expect(own).not.toContain('/ui/tokens.css');
        if (file === 'replay.ejs') {
            // The tokens are in replay-ui.css.
            expect(own).toEqual(['/replay-ui/replay-ui.css']);
        }
    });

    it.each(['/', '/services/archivepagenow', '/no-such-page'])('%s links /ui/tokens.css once', async (url) => {
        const response = await request(app).get(url);

        expect(stylesheets(response.text).filter((href) => href === '/ui/tokens.css')).toHaveLength(1);
    });
});
