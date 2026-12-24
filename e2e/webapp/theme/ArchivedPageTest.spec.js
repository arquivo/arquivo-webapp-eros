'use strict';

const { test, expect } = require('../../fixtures');

// Archived pages are never themed (docs/themes.md, "Archived pages"): under the dark
// theme, the iframe that shows one keeps the color-scheme and the light canvas it has in
// Default, and the page in it looks exactly as it does in Default. Checked on the pages with such an
// iframe: ArchivePageNow's recording page and the complete page tool, which follow the
// chosen theme, and the replay page, given the dark theme here as it doesn't choose one
// itself.

const ARCHIVED = {
    // Sets no colours, as many archived pages don't: it shows the iframe's canvas.
    'a page with no colours': '<!doctype html><title>Archived</title><h1>Archived page</h1><p>Text in the browser\'s colours.</p>',
    // Supports a dark scheme as well, with its text colour for each scheme set in its own
    // styles: it follows the visitor's system setting, never the theme.
    'a page that supports a dark scheme': '<!doctype html><meta name="color-scheme" content="light dark"><title>Archived</title>'
        + '<style>body { color: #222; } @media (prefers-color-scheme: dark) { body { color: #eee; } h1 { color: lime; } }</style>'
        + '<h1>Archived page</h1><p>Text in the browser\'s colours.</p>',
};

const PAGES = [
    { name: 'ArchivePageNow recording', path: '/services/archivepagenow/save?url=http://www.fccn.pt/' },
    { name: 'complete page', path: '/services/complete-page?url=http://www.fccn.pt/&timestamp=20150615120000' },
    { name: 'replay', path: '/wayback/20150615120000/http://www.fccn.pt/', setTheme: true },
];

const WHITE = 'rgb(255, 255, 255)';

const THEME_KEY = 'arquivo.theme';
// The top of the iframe, where the shadow of the site header falls on an archived page
// that paints no background in Default.
const SHADOW = 16;
// The iframe's box without its top and a pixel at its other edges, where a screen that
// is not a whole number of device pixels per CSS pixel blends the page around it.
const below = ({ x, y, width, height }, top) => ({ x: x + 1, y: y + top, width: width - 2, height: height - top - 1 });

/**
 * Opens a page whose iframe shows `archived`, in a theme, and returns what the iframe
 * shows: its colour scheme and background, the archived page's colours, and a
 * screenshot of it.
 */
async function openArchived(page, { path, setTheme }, theme) {
    await page.goto('/no-such-page');
    await page.evaluate(([key, id]) => localStorage.setItem(key, id), [THEME_KEY, theme]);
    await page.goto(path);
    if (setTheme) {
        await page.evaluate((id) => { document.documentElement.dataset.theme = id; }, theme);
    }
    const iframe = page.locator('#replay_iframe');
    const frame = page.frameLocator('#replay_iframe');
    await frame.locator('h1').waitFor();
    const element = await iframe.evaluate((node) => {
        const style = getComputedStyle(node);
        return { colorScheme: style.colorScheme, background: style.backgroundColor };
    });
    const content = await frame.locator('body').evaluate((body) => ({
        colour: getComputedStyle(body).color,
        background: getComputedStyle(document.documentElement).backgroundColor,
        dark: matchMedia('(prefers-color-scheme: dark)').matches,
    }));
    return {
        theme: await page.evaluate(() => document.documentElement.dataset.theme),
        element,
        content,
        shot: await page.screenshot({ clip: below(await iframe.boundingBox(), SHADOW), animations: 'disabled', caret: 'hide' }),
    };
}

// The archived page, at every address the iframes of these pages ask for.
const serveArchived = (page, archived) => page.route(
    (url) => url.hostname === 'www.fccn.pt' || /^\/(noFrame|save\/now)\//.test(url.pathname),
    (route) => route.fulfill({ contentType: 'text/html', body: archived }),
);

for (const shown of PAGES) {
    for (const [kind, archived] of Object.entries(ARCHIVED)) {
        test(`the ${shown.name} page shows ${kind} with a light canvas in the dark theme, as in Default`, async ({ page }) => {
            await serveArchived(page, archived);
            const inDefault = await openArchived(page, shown, 'default');
            const inDark = await openArchived(page, shown, 'dark');

            expect(inDark.theme).toBe('dark');
            expect(inDark.element).toEqual({ colorScheme: 'normal', background: WHITE });
            expect(inDark.content).toEqual(inDefault.content);
            expect(inDark.content.dark).toBe(false);
            expect(inDark.shot.equals(inDefault.shot)).toBe(true);
        });
    }
}

test('an archived page that supports a dark scheme follows the system setting, not the theme', async ({ page, browserName }) => {
    // WebKit gives the page in an iframe whose color-scheme is set a light preference
    // whatever the system setting: under the dark theme this page is drawn on its dark
    // canvas with its light scheme's #222 text (docs/themes.md, "Archived pages").
    test.fixme(browserName === 'webkit', 'WebKit reads prefers-color-scheme in the iframe from its color-scheme');
    await page.emulateMedia({ colorScheme: 'dark' });
    await serveArchived(page, ARCHIVED['a page that supports a dark scheme']);
    const inDefault = await openArchived(page, PAGES[0], 'default');
    const inDark = await openArchived(page, PAGES[0], 'dark');

    expect(inDark.content.dark).toBe(true);
    expect(inDark.content).toEqual(inDefault.content);
    expect(inDark.shot.equals(inDefault.shot)).toBe(true);
});
