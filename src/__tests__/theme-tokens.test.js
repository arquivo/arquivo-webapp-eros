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

const ROOT = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const readView = (file) => read(path.join('views', file));

// Each token and its Default value, in order: the declarations of the :root block of
// tokens.css, and the rows of the tables of docs/themes.md.
const definedTokens = (css) => [.../^:root \{\n([^}]*)^\}/m.exec(css)[1].matchAll(/^\s*(--aru-[a-z0-9-]+)\s*:\s*([^;]+?)\s*;/gm)]
    .map((match) => [match[1], match[2]]);
const documentedTokens = (markdown) => [...markdown.matchAll(/^\| `(--aru-[a-z0-9-]+)` \| `([^`]+)` \|/gm)]
    .map((match) => [match[1], match[2]]);

const DOCS = read('docs/themes.md');
// The tokens a personalised theme may edit: the docs' Core table.
const CORE_TOKENS = documentedTokens(/^### Core\n([\s\S]*?)^### /m.exec(DOCS)[1]).map(([token]) => token);

// The blocks of the built tokens, innermost first: each with its path, the at-rules
// around it and its selector, and its declarations.
function blocks(css) {
    const open = [];
    const found = [];
    for (const line of css.split('\n')) {
        if (line.endsWith(' {')) {
            open.push({ path: [...(open.at(-1)?.path ?? []), line.slice(0, -2)], declarations: [] });
        } else if (line === '}') {
            found.push(open.pop());
        } else if (line) {
            open.at(-1).declarations.push(line);
        }
    }
    return found;
}
const THEME_SELECTOR = /^:root\[data-theme="[a-z0-9-]+"\]$/;
const rootBlock = (found) => found.find(({ path }) => path.length === 1 && path[0] === ':root');
const themeBlocks = (found) => found.filter(({ path }) => THEME_SELECTOR.test(path.at(-1)));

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

    it('only sets --aru- custom properties and color-scheme, on :root and on each theme\'s :root[data-theme] for the screen', async () => {
        const { css } = await ui.buildTokens();
        const found = blocks(css);
        const declarations = found.flatMap((block) => block.declarations);

        expect(found.map(({ path }) => path)).toContainEqual([':root']);
        expect(themeBlocks(found).length).toBeGreaterThan(0);
        expect(found.filter(({ path }) => !(path.length === 1 && [':root', '@media screen'].includes(path[0]))
            && !(path.length === 2 && path[0] === '@media screen' && THEME_SELECTOR.test(path[1])))).toEqual([]);
        expect(declarations.length).toBeGreaterThan(CORE_TOKENS.length);
        expect(declarations.filter((line) => !/^(--aru-[a-z0-9-]+: [^;]+|color-scheme: (light|dark));$/.test(line))).toEqual([]);
    });

    it('gives every theme but Default one color-scheme, and leaves Default the browser\'s', async () => {
        const { css } = await ui.buildTokens();
        const found = blocks(css);
        const schemes = [rootBlock(found), ...themeBlocks(found)]
            .map(({ path, declarations }) => [path.at(-1), declarations.filter((line) => line.startsWith('color-scheme:'))]);

        expect(schemes.length).toBeGreaterThan(1);
        for (const [selector, lines] of schemes) {
            expect([selector, lines]).toEqual(selector === ':root'
                ? [':root', []]
                : [selector, [expect.stringMatching(/^color-scheme: (light|dark);$/)]]);
        }
    });

    it('lets a theme set only the tokens that :root defines', async () => {
        const { css } = await ui.buildTokens();
        const found = blocks(css);
        const names = (block) => block.declarations.filter((line) => line.startsWith('--')).map((line) => line.split(':')[0]);
        const defined = new Set(names(rootBlock(found)));

        expect(defined.size).toBeGreaterThan(CORE_TOKENS.length);
        for (const block of themeBlocks(found)) {
            expect([block.path.at(-1), names(block).filter((name) => !defined.has(name))]).toEqual([block.path.at(-1), []]);
        }
    });
});

describe('docs/themes.md', () => {
    it('documents every token of tokens.css with its Default value, in the same order', () => {
        const defined = definedTokens(read('src/ui/tokens.css'));

        expect(defined.length).toBeGreaterThan(CORE_TOKENS.length);
        expect(documentedTokens(DOCS)).toEqual(defined);
    });

    it('starts the tokens with the Core table', () => {
        const defined = definedTokens(read('src/ui/tokens.css')).map(([token]) => token);

        expect(CORE_TOKENS).toContain('--aru-color-background');
        expect(defined.slice(0, CORE_TOKENS.length)).toEqual(CORE_TOKENS);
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

    it.each(fs.readdirSync(path.join(ROOT, 'views', 'pages')))('%s does not link the tokens itself', (file) => {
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
