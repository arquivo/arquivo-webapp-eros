'use strict';

const { test, expect } = require('../../fixtures');
const { THEME_IDS } = require('../../../src/ui/theme');

// The Aparência entry of the site header's main menu (views/partials/site-header.ejs,
// src/ui/header.js; docs/site-header.md): a radio group of the themes, checked for the
// choice the page shows, that applies a theme as soon as it is chosen, without a reload,
// and keeps it for the next pages. The Jest tests in src/__tests__/site-header.test.js
// cover each case; these check them on real pages, with the mouse and the keyboard.

const THEME_KEY = 'arquivo.theme';
// Pages with the site header, of each kind: home, a form, a service and search results.
const PAGES = ['/', '/page/advanced/search', '/services/archivepagenow', '/page/search?q=fccn'];

// The attributes of <html> and the stored choice.
const themeState = (page) => page.evaluate((key) => ({
    theme: document.documentElement.getAttribute('data-theme'),
    preference: document.documentElement.getAttribute('data-theme-pref'),
    stored: localStorage.getItem(key),
}), THEME_KEY);

// Marks the open document, so that a test can tell it was not reloaded.
const markDocument = (page) => page.evaluate(() => { window.notReloaded = true; });
const sameDocument = (page) => page.evaluate(() => window.notReloaded === true);

// The outline of the focused element, as "<style> <width>".
const focusOutline = (page) => page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return `${style.outlineStyle} ${style.outlineWidth}`;
});

/**
 * Serves the pages as a version of the site with the Default, Escuro and Sistema themes
 * would, whatever THEME_IDS lists: the list in the early script of each page and in
 * /ui/header.js has the three, and the Aparência entry has a radio for each.
 */
const IDS = /const THEME_IDS = Object\.freeze\(\[[^\]]*\]\);/;
const MORE_IDS = "const THEME_IDS = Object.freeze(['default', 'dark', 'system']);";
const NAMES = {
    Default: { dark: 'Dark', system: 'System' },
    Predefinido: { dark: 'Escuro', system: 'Sistema' },
};
const DEFAULT_RADIO = /<label class="aru-theme"><input type="radio" name="aru-theme" value="default">([^<]+)<\/label>/;

// The Default radio followed by one for each of the other themes it lacks.
const addRadios = (body) => body.replace(DEFAULT_RADIO, (radio, name) => [radio,
    ...['dark', 'system'].filter((id) => !body.includes(`value="${id}"`))
        .map((id) => radio.replace('"default"', `"${id}"`).replace(name, NAMES[name][id]))].join(''));

async function withMoreThemes(page) {
    const rewrite = (change) => async (route) => {
        const response = await route.fetch();
        const body = await response.text();
        if (!IDS.test(body)) throw new Error(`No theme IDs list in ${route.request().url()}`);
        await route.fulfill({ response, body: change(body.replace(IDS, MORE_IDS)) });
    };
    await page.route((url) => url.pathname === '/ui/header.js', rewrite((body) => body));
    await page.route((url) => url.hostname === 'localhost' && !/\.\w+$/.test(url.pathname), (route) => {
        if (route.request().resourceType() !== 'document') return route.fallback();
        return rewrite(addRadios)(route);
    });
}

test.describe('the Aparência entry', () => {
    test('lists the themes, with the current one checked, on every page', async ({ page, menuPage }) => {
        for (const path of PAGES) {
            await page.goto(path);
            await menuPage.openAppearance();

            await expect(menuPage.appearanceButton).toHaveAttribute('aria-expanded', 'true');
            await expect(menuPage.themes).toBeVisible();
            await expect(menuPage.themes).toHaveAccessibleName('Aparência');
            await expect(menuPage.themes.getByRole('radio')).toHaveCount(THEME_IDS.length);
            await expect(menuPage.theme('Predefinido')).toBeChecked();
        }
    });

    test('checks Default for a stored choice this version does not have', async ({ page, menuPage }) => {
        await page.goto('/no-such-page');
        await page.evaluate((key) => localStorage.setItem(key, 'no-such-theme'), THEME_KEY);

        await page.goto('/');
        await menuPage.openAppearance();

        await expect(menuPage.theme('Predefinido')).toBeChecked();
        expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: 'no-such-theme' });
    });

    test('closes the menu with Escape from a theme and gives the focus back to the menu button', async ({ page, menuPage }) => {
        await page.goto('/');
        await menuPage.openAppearance();
        await menuPage.theme('Predefinido').focus();

        await page.keyboard.press('Escape');

        await expect(menuPage.leftNav).toBeHidden();
        await expect(menuPage.openButton).toBeFocused();
        await menuPage.open();
        await expect(menuPage.theme('Predefinido')).toBeChecked();
    });

    test('is in the main menu of the replay UI, with the current one checked', async ({ replayUi, menuPage }) => {
        await replayUi.goto('/wayback/19961013145650/http://www.fccn.pt/', { language: 'pt' });
        await menuPage.openAppearance();

        await expect(menuPage.themes).toBeVisible();
        await expect(menuPage.themes).toHaveAccessibleName('Aparência');
        await expect(menuPage.themes.getByRole('radio')).toHaveCount(THEME_IDS.length);
        await expect(menuPage.theme('Predefinido')).toBeChecked();
    });
});

test.describe('the Aparência entry with more than one theme', () => {
    test.beforeEach(async ({ page }) => {
        await withMoreThemes(page);
    });

    test('chooses each theme with the mouse, at once and without a reload', async ({ page, menuPage }) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.goto('/');
        await markDocument(page);
        await menuPage.openAppearance();
        await expect(menuPage.themes.getByRole('radio')).toHaveCount(3);

        for (const [name, state] of [
            ['Escuro', { theme: 'dark', preference: 'dark', stored: 'dark' }],
            ['Sistema', { theme: 'dark', preference: 'system', stored: 'system' }],
            ['Predefinido', { theme: 'default', preference: 'default', stored: 'default' }],
        ]) {
            await menuPage.theme(name).click();

            await expect(menuPage.theme(name)).toBeChecked();
            await expect(menuPage.themes.getByRole('radio', { checked: true })).toHaveCount(1);
            expect(await themeState(page)).toEqual(state);
        }
        await expect(menuPage.leftNav).toBeVisible();
        expect(await sameDocument(page)).toBe(true);
    });

    test('chooses each theme with the keyboard', async ({ page, menuPage }) => {
        await page.goto('/');
        await markDocument(page);

        // The menu button, then the close button, the language and Aparência.
        await menuPage.openButton.focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(menuPage.appearanceButton).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(menuPage.themes).toBeVisible();

        // Tab enters the group at the checked theme; the arrow keys choose the next one.
        await page.keyboard.press('Tab');
        await expect(menuPage.theme('Predefinido')).toBeFocused();
        for (const [key, name, state] of [
            ['ArrowDown', 'Escuro', { theme: 'dark', preference: 'dark', stored: 'dark' }],
            ['ArrowDown', 'Sistema', { theme: 'default', preference: 'system', stored: 'system' }],
            ['ArrowUp', 'Escuro', { theme: 'dark', preference: 'dark', stored: 'dark' }],
            ['ArrowUp', 'Predefinido', { theme: 'default', preference: 'default', stored: 'default' }],
        ]) {
            await page.keyboard.press(key);

            await expect(menuPage.theme(name)).toBeFocused();
            await expect(menuPage.theme(name)).toBeChecked();
            expect(await focusOutline(page)).toBe('solid 2px');
            expect(await themeState(page)).toEqual(state);
        }

        // Tab leaves the group, to the next entry of the menu.
        await page.keyboard.press('Tab');
        await expect(page.locator('#menu-copy-link button')).toBeFocused();
        expect(await sameDocument(page)).toBe(true);
    });

    test('keeps the choice on the next pages', async ({ page, menuPage }) => {
        await page.goto('/');
        await menuPage.openAppearance();
        await menuPage.theme('Escuro').click();

        for (const path of PAGES.slice(1)) {
            await page.goto(path);
            expect(await themeState(page)).toEqual({ theme: 'dark', preference: 'dark', stored: 'dark' });
            await menuPage.openAppearance();
            await expect(menuPage.theme('Escuro')).toBeChecked();
        }

        // Default is one choice away.
        await menuPage.theme('Predefinido').click();
        await page.goto('/');
        expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: 'default' });
    });
});
