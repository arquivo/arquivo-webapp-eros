'use strict';

const { test, expect } = require('../../fixtures');

// The early theme script (views/templates/theme-script.ejs, src/ui/theme.js; docs/themes.md
// "Choosing a theme"): it applies the stored choice to <html> before the page is painted,
// keeps a valid choice, drops an invalid one, falls back to Default when storage is
// blocked, and resets the choice for ?theme=default. The Jest tests in
// src/__tests__/theme.test.js cover each case; these check them on real pages.

const THEME_KEY = 'arquivo.theme';
const PAGES = ['/', '/page/advanced/search', '/services/archivepagenow', '/no-such-page'];

// The attributes the script sets, and the stored choice.
const themeState = (page) => page.evaluate((key) => ({
    theme: document.documentElement.getAttribute('data-theme'),
    preference: document.documentElement.getAttribute('data-theme-pref'),
    stored: localStorage.getItem(key),
}), THEME_KEY);

// Errors the page throws or logs. Failed requests are left out: the not-found page is
// sent with a 404 status and asks for a script that doesn't exist.
function collectErrors(page) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text());
    });
    return errors;
}

// Stores a choice on the site's origin before the test's first page.
async function storeChoice(page, value) {
    await page.goto('/no-such-page');
    await page.evaluate(([key, stored]) => localStorage.setItem(key, stored), [THEME_KEY, value]);
}

test.describe('the early theme script', () => {
    for (const path of PAGES) {
        test(`sets data-theme on ${path} before the stylesheets and the first paint`, async ({ page }) => {
            // Read at the first animation frame, which comes before the first paint, and
            // when the page is parsed.
            await page.addInitScript(() => {
                window.themeSeen = {};
                const read = () => document.documentElement.getAttribute('data-theme');
                requestAnimationFrame(() => { window.themeSeen.firstFrame = read(); });
                document.addEventListener('DOMContentLoaded', () => { window.themeSeen.parsed = read(); });
            });
            const errors = collectErrors(page);
            await page.goto(path);

            // The early theme script comes before every stylesheet and every script the
            // page links (Google Tag Manager inserts its own before it, as the page runs).
            const order = await page.evaluate(() => {
                const theme = [...document.scripts].find((script) => !script.src && script.text.includes('startTheme(window);'));
                const others = [...document.querySelectorAll('link[rel="stylesheet"], style, script[src]:not([async])')];
                return {
                    inHead: theme?.parentElement === document.head,
                    before: others.filter((element) => theme.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).length,
                    all: others.length,
                };
            });
            expect(order.inHead).toBe(true);
            expect(order.all).toBeGreaterThan(5);
            expect(order.before).toBe(order.all);

            await expect.poll(() => page.evaluate(() => window.themeSeen.firstFrame)).toBe('default');
            expect(await page.evaluate(() => window.themeSeen.parsed)).toBe('default');
            expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: null });
            expect(errors).toEqual([]);
        });
    }

    test('keeps a stored choice across pages', async ({ page }) => {
        await storeChoice(page, 'default');

        for (const path of PAGES) {
            await page.goto(path);
            expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: 'default' });
        }
    });

    for (const value of ['__proto__', '"><img src=x onerror=alert(1)>', ' default']) {
        test(`removes the stored value ${JSON.stringify(value)}, which can never be a theme ID, and shows Default`, async ({ page }) => {
            await storeChoice(page, value);
            const errors = collectErrors(page);

            await page.goto('/');

            expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: null });
            await expect(page.locator('img[src="x"]')).toHaveCount(0);
            expect(errors).toEqual([]);
        });
    }

    test('shows Default for a stored value that could be a theme ID of another version, and keeps it', async ({ page }) => {
        await storeChoice(page, 'retro-2000');
        const errors = collectErrors(page);

        for (const path of PAGES) {
            await page.goto(path);
            expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: 'retro-2000' });
        }
        expect(errors).toEqual([]);
    });

    for (const [choice, system, theme] of [['dark', 'light', 'dark'], ['system', 'dark', 'dark'], ['system', 'light', 'default']]) {
        test(`shows ${theme} for the choice "${choice}" with a ${system} system setting, from the first frame`, async ({ page }) => {
            await page.emulateMedia({ colorScheme: system });
            await storeChoice(page, choice);
            await page.addInitScript(() => {
                window.themeSeen = {};
                requestAnimationFrame(() => { window.themeSeen.firstFrame = document.documentElement.getAttribute('data-theme'); });
            });
            const errors = collectErrors(page);

            for (const path of PAGES) {
                await page.goto(path);
                await expect.poll(() => page.evaluate(() => window.themeSeen.firstFrame)).toBe(theme);
                expect(await themeState(page)).toEqual({ theme, preference: choice, stored: choice });
            }
            expect(errors).toEqual([]);
        });
    }

    test('?theme=default resets a stored dark choice to Default', async ({ page }) => {
        await storeChoice(page, 'dark');

        await page.goto('/?theme=default');

        expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: null });
    });

    test('shows Default, without errors, when storage is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', {
                get() { throw new DOMException('The operation is insecure.', 'SecurityError'); },
            });
        });
        const errors = collectErrors(page);

        for (const path of [...PAGES, '/?theme=default']) {
            await page.goto(path);
            const state = await page.evaluate(() => ({
                theme: document.documentElement.getAttribute('data-theme'),
                preference: document.documentElement.getAttribute('data-theme-pref'),
            }));
            expect(state).toEqual({ theme: 'default', preference: 'default' });
        }
        expect(errors).toEqual([]);
    });

    test('?theme=default removes the stored choice and leaves the rest of the address', async ({ page }) => {
        await storeChoice(page, 'default');
        const errors = collectErrors(page);

        await page.goto('/page/advanced/search?theme=default&l=en#top');

        expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: null });
        expect(new URL(page.url()).search).toBe('?l=en');
        expect(new URL(page.url()).hash).toBe('#top');
        expect(errors).toEqual([]);
    });

    test('?theme=default works when nothing is stored', async ({ page }) => {
        await page.goto('/?theme=default');

        expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: null });
        expect(new URL(page.url()).search).toBe('');
    });

    test('a search page opened with ?theme=default keeps a choice made on it', async ({ page }) => {
        const requests = [];
        page.on('request', (request) => requests.push(request.url()));

        await page.goto('/page/search?q=fccn&theme=default');
        await page.locator('.page-search-result').first().waitFor();
        await page.evaluate((key) => localStorage.setItem(key, 'default'), THEME_KEY);
        expect(await page.locator('input[name="theme"]').count()).toBe(0);

        await page.locator('button.next-page').first().click();
        await page.waitForURL(/[?&]offset=/);
        await page.locator('.page-search-result').first().waitFor();

        expect(requests.filter((url) => url.includes('theme='))).toEqual([new URL('/page/search?q=fccn&theme=default', page.url()).href]);
        expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: 'default' });
    });

    for (const value of ['dark', 'DEFAULT', '%64efault']) {
        test(`?theme=${value} changes nothing`, async ({ page }) => {
            await storeChoice(page, 'default');

            await page.goto(`/?theme=${value}`);

            expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: 'default' });
            expect(new URL(page.url()).search).toBe(`?theme=${value}`);
        });
    }
});
