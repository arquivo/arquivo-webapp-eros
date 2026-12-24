'use strict';

const { test, expect } = require('../../fixtures');
const { THEME_IDS } = require('../../../src/ui/theme');

// The replay UI follows the chosen theme (docs/replay-ui.md, "The theme"): the reference
// replay page applies the stored choice before its first paint, replay-ui.js applies it
// in init, and its Aparência entry changes it. The archived page in the replay iframe
// is never themed: its document gets no theme attribute and its styles are the same in
// every theme. Every theme of THEME_IDS is checked. The Jest tests in
// src/__tests__/replay-ui-client.test.js and replay-theme.test.js cover each case.

const THEME_KEY = 'arquivo.theme';
const SITE = 'http://www.fccn.pt/';
const WAYBACK = `/wayback/20150615120000/${SITE}`;
// The theme a choice shows. The tests run with the system setting light, so "system"
// shows Default.
const shownTheme = (id) => (id === 'system' ? 'default' : id);

// The attributes of <html> and the stored choice.
const themeState = (page) => page.evaluate((key) => ({
    theme: document.documentElement.getAttribute('data-theme'),
    preference: document.documentElement.getAttribute('data-theme-pref'),
    stored: localStorage.getItem(key),
}), THEME_KEY);

// Errors the page throws or logs. Failed requests are left out: storeChoice opens the
// not-found page, which is sent with a 404 status and asks for a script that doesn't exist.
function collectErrors(page) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text());
    });
    return errors;
}

// Stores a choice on the site's origin, as a visitor's earlier choice.
async function storeChoice(page, value) {
    await page.goto('/no-such-page');
    await page.evaluate(([key, stored]) => localStorage.setItem(key, stored), [THEME_KEY, value]);
}

/**
 * Runs in the archived page. What a theme could change in it: the attributes of its
 * elements, every computed style of each of them, and the colour scheme it is given.
 */
function archivedPage() {
    const styles = (element) => {
        const style = getComputedStyle(element);
        return Object.fromEntries([...style].map((name) => [name, style.getPropertyValue(name)]));
    };
    return {
        elements: [...document.querySelectorAll('*')].map((element) => ({
            tag: element.tagName,
            attributes: [...element.attributes].map(({ name, value }) => `${name}=${value}`),
            style: styles(element),
        })),
        themed: document.querySelectorAll('[data-theme], [data-theme-pref]').length,
        stylesheets: document.styleSheets.length,
        dark: matchMedia('(prefers-color-scheme: dark)').matches,
    };
}

// The archived page of the replay iframe, once it is there.
async function readArchived(replayUi) {
    const body = replayUi.frame.locator('body');
    await expect(body).toContainText('Mock replay OK');
    return body.evaluate(archivedPage);
}

// An archived page on the replay page's own origin, as framed pywb shows it: the iframe
// of /wayback is pointed at the app's origin, where the page is served.
const SAME_ORIGIN_ARCHIVED = '<!doctype html><title>Archived</title><h1>Mock replay OK</h1><p>Text in the browser\'s colours. <a href="#x">A link</a></p>';
async function archivedOnSameOrigin(page) {
    await page.route((url) => url.pathname.startsWith('/wayback/'), async (route) => {
        if (route.request().resourceType() !== 'document') return route.fallback();
        const response = await route.fetch();
        const body = (await response.text()).replace(/src="http:\/\/localhost:\d+\/noFrame\/replay\//, 'src="/noFrame/replay/');
        return route.fulfill({ response, body });
    });
    await page.route((url) => url.hostname === 'localhost' && url.pathname.startsWith('/noFrame/replay/'),
        (route) => route.fulfill({ contentType: 'text/html', body: SAME_ORIGIN_ARCHIVED }));
}

test.describe('the replay page in each theme', () => {
    for (const id of THEME_IDS) {
        test(`shows the ${id} theme around an archived page it leaves as it is`, async ({ page, replayUi }) => {
            const errors = collectErrors(page);
            await replayUi.goto(WAYBACK);
            const unthemed = await readArchived(replayUi);
            expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: null });

            await storeChoice(page, id);
            await replayUi.goto(WAYBACK);
            const archived = await readArchived(replayUi);

            expect(await themeState(page)).toEqual({ theme: shownTheme(id), preference: id, stored: id });
            expect(archived.themed).toBe(0);
            expect(archived.dark).toBe(false);
            expect(archived).toEqual(unthemed);
            await expect(replayUi.cookieNotice).toBeVisible();
            await replayUi.openOptions();
            await expect(replayUi.option('Search on site')).toBeVisible();
            expect(errors).toEqual([]);
        });

        test(`leaves an archived page on its own origin as it is in the ${id} theme, as in framed pywb`, async ({ page, replayUi }) => {
            await archivedOnSameOrigin(page);
            await replayUi.goto(WAYBACK);
            const unthemed = await readArchived(replayUi);

            await storeChoice(page, id);
            await replayUi.goto(WAYBACK);
            const archived = await readArchived(replayUi);

            expect(await replayUi.iframe.evaluate((iframe) => iframe.contentDocument !== null)).toBe(true);
            expect(await themeState(page)).toMatchObject({ theme: shownTheme(id), preference: id });
            expect(archived.themed).toBe(0);
            expect(archived).toEqual(unthemed);
        });

        test(`sets data-theme on /wayback before the stylesheets and the first paint, for ${id}`, async ({ page }) => {
            await storeChoice(page, id);
            // Read in the top document at the first animation frame, which comes before
            // the first paint, and when the page is parsed.
            await page.addInitScript(() => {
                if (window.top !== window) return;
                window.themeSeen = {};
                const read = () => document.documentElement.getAttribute('data-theme');
                requestAnimationFrame(() => { window.themeSeen.firstFrame = read(); });
                document.addEventListener('DOMContentLoaded', () => { window.themeSeen.parsed = read(); });
            });
            const errors = collectErrors(page);
            await page.goto(WAYBACK);

            const order = await page.evaluate(() => {
                const theme = [...document.scripts].find((script) => !script.src && script.text.includes('startReplayTheme(window);'));
                const others = [...document.querySelectorAll('link[rel="stylesheet"], style, script[src]')];
                return {
                    inHead: theme?.parentElement === document.head,
                    before: others.filter((element) => theme.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).length,
                    all: others.length,
                };
            });
            expect(order.inHead).toBe(true);
            expect(order.all).toBeGreaterThan(2);
            expect(order.before).toBe(order.all);

            await expect.poll(() => page.evaluate(() => window.themeSeen.firstFrame)).toBe(shownTheme(id));
            expect(await page.evaluate(() => window.themeSeen.parsed)).toBe(shownTheme(id));
            expect(await themeState(page)).toEqual({ theme: shownTheme(id), preference: id, stored: id });
            expect(errors).toEqual([]);
        });
    }
});

test.describe('the theme of the replay page', () => {
    for (const value of ['__proto__', '"><img src=x onerror=alert(1)>', ' default']) {
        test(`shows Default for the stored value ${JSON.stringify(value)}, which can never be a theme ID, and removes it`, async ({ page, replayUi }) => {
            await storeChoice(page, value);
            const errors = collectErrors(page);

            await replayUi.goto(WAYBACK);

            expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: null });
            await expect(page.locator('img[src="x"]')).toHaveCount(0);
            expect(errors).toEqual([]);
        });
    }

    test('shows Default for a stored value that could be a theme ID of another version, and keeps it', async ({ page, replayUi }) => {
        await storeChoice(page, 'retro-1995');

        await replayUi.goto(WAYBACK);

        expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: 'retro-1995' });
    });

    test('shows Default, without errors, when storage is blocked', async ({ page, replayUi }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', {
                get() { throw new DOMException('The operation is insecure.', 'SecurityError'); },
            });
        });
        const errors = collectErrors(page);

        await replayUi.goto(WAYBACK);

        expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('default');
        await expect(replayUi.cookieNotice).toBeVisible();
        expect(errors).toEqual([]);
    });

    test('leaves theme=default in the address of an archived page, and the stored choice as it is', async ({ page, replayUi }) => {
        const id = THEME_IDS.at(-1);
        await storeChoice(page, id);

        await replayUi.goto(`${WAYBACK}?theme=default`);

        expect(new URL(page.url()).search).toBe('?theme=default');
        await expect(replayUi.iframe).toHaveAttribute('src', /\/www\.fccn\.pt\/\?theme=default$/);
        expect(await themeState(page)).toEqual({ theme: shownTheme(id), preference: id, stored: id });
    });

    test('applies a theme chosen under Aparência at once, and keeps it on the next pages', async ({ page, replayUi, menuPage }) => {
        const others = THEME_IDS.filter((id) => id !== 'default');
        test.skip(others.length === 0, 'Default is the only theme: there is no other to choose');
        await replayUi.goto(WAYBACK);
        await page.evaluate(() => { window.notReloaded = true; });
        await menuPage.openAppearance();

        for (const id of [...others, 'default']) {
            await page.locator(`#menu-appearance input[value="${id}"]`).check();

            expect(await themeState(page)).toEqual({ theme: shownTheme(id), preference: id, stored: id });
        }
        await expect(menuPage.leftNav).toBeVisible();
        expect(await page.evaluate(() => window.notReloaded)).toBe(true);

        const chosen = others[0];
        await page.locator(`#menu-appearance input[value="${chosen}"]`).check();
        for (const path of [WAYBACK, '/']) {
            await page.goto(path);
            expect(await themeState(page)).toEqual({ theme: shownTheme(chosen), preference: chosen, stored: chosen });
        }
    });
});
