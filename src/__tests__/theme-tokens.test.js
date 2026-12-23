'use strict';

// The theme tokens (src/ui/tokens.css, docs/themes.md): served as /ui/tokens.css, loaded
// by every webapp page before its stylesheets, and at the start of replay-ui.css.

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
        expect(css).toBe(ui.compact(ui.read(ui.TOKENS_CSS)));
    });

    it('only sets --aru- custom properties, so it changes nothing on the pages that load it', async () => {
        const { css } = await ui.buildTokens();
        const declarations = css.split('\n').filter((line) => line.includes(':') && !line.endsWith('{'));

        expect(declarations.length).toBeGreaterThan(CORE_TOKENS.length);
        expect(declarations.filter((line) => !/^--aru-[a-z-]+: [^;]+;$/.test(line))).toEqual([]);
    });
});

describe('replay-ui.css', () => {
    it('starts with the tokens', async () => {
        const [{ css }, tokens] = await Promise.all([replayUi.build(), ui.buildTokens()]);

        expect(css.startsWith(tokens.css + '\n')).toBe(true);
    });
});

describe('the webapp pages', () => {
    it('load the tokens before every other stylesheet', () => {
        expect(stylesheets(readView('templates/javascript_and_css_links.ejs'))[0]).toBe('/ui/tokens.css');
        expect(readView('templates/head.ejs').match(/include\("javascript_and_css_links"\)/g)).toHaveLength(1);
    });

    it.each(fs.readdirSync(path.join(VIEWS, 'pages')))('%s loads the tokens once', (file) => {
        const source = readView(path.join('pages', file));
        const head = source.match(/include\("\.\.\/templates\/head"/g) ?? [];
        const own = stylesheets(source);

        expect(own).not.toContain('/ui/tokens.css');
        if (file === 'replay.ejs') {
            // The tokens are in replay-ui.css.
            expect(head).toHaveLength(0);
            expect(own).toEqual(['/replay-ui/replay-ui.css']);
        } else {
            // Through head.ejs, before the page's own stylesheets.
            expect(head).toHaveLength(1);
            const ownLinks = [...source.matchAll(/<link rel="stylesheet"/g)].map((match) => match.index);
            expect(ownLinks.every((index) => index > source.indexOf('include("../templates/head"'))).toBe(true);
        }
    });

    it.each(['/', '/services/archivepagenow', '/no-such-page'])('%s links /ui/tokens.css first', async (url) => {
        const response = await request(app).get(url);
        const links = stylesheets(response.text);

        expect(links[0]).toBe('/ui/tokens.css');
        expect(links.filter((href) => href === '/ui/tokens.css')).toHaveLength(1);
    });
});
