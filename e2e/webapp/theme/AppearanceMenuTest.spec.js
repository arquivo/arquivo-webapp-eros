'use strict';

const { test, expect } = require('../../fixtures');
const { THEME_IDS } = require('../../../src/ui/theme');
const { storeChoice, themeState } = require('../../theme');

// The Aparência entry of the site header's main menu (views/partials/site-header.ejs,
// src/ui/header.js; docs/site-header.md): a radio group of the themes, checked for the
// choice the page shows, that applies a theme as soon as it is chosen, without a reload,
// and keeps it for the next pages. The Jest tests in src/__tests__/site-header.test.js
// cover each case; these check them on real pages, with the mouse and the keyboard.

// Pages with the site header, of each kind: home, a form, a service and search results.
const PAGES = ['/', '/page/advanced/search', '/services/archivepagenow', '/page/search?q=fccn'];

// Marks the open document, so that a test can tell it was not reloaded.
const markDocument = (page) => page.evaluate(() => { window.notReloaded = true; });
const sameDocument = (page) => page.evaluate(() => window.notReloaded === true);

// The outline of the focused element, as "<style> <width>".
const focusOutline = (page) => page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return `${style.outlineStyle} ${style.outlineWidth}`;
});

test.describe('the Aparência entry', () => {
    test('lists the themes, with the current one checked, on every page', async ({ page, menuPage }) => {
        for (const path of PAGES) {
            await page.goto(path);
            await menuPage.openAppearance();

            await expect(menuPage.appearanceButton).toHaveAttribute('aria-expanded', 'true');
            await expect(menuPage.themes).toBeVisible();
            await expect(menuPage.themes).toHaveAccessibleName('Aparência');
            const radios = menuPage.themes.getByRole('radio');
            await expect(radios).toHaveCount(THEME_IDS.length);
            for (const [index, name] of ['Predefinido', 'Escuro', 'Retro 1995', 'Retro 2000', 'Retro 2005', 'GeoCities', 'Sistema'].entries()) {
                await expect(radios.nth(index)).toHaveAccessibleName(name);
                await expect(radios.nth(index)).toBeVisible();
            }
            await expect(menuPage.theme('Predefinido')).toBeChecked();
        }
    });

    test('checks Default for a stored choice this version does not have', async ({ page, menuPage }) => {
        await storeChoice(page, 'not-a-theme');

        await page.goto('/');
        await menuPage.openAppearance();

        await expect(menuPage.theme('Predefinido')).toBeChecked();
        expect(await themeState(page)).toEqual({ theme: 'default', preference: 'default', stored: 'not-a-theme' });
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

test.describe('choosing a theme in the Aparência entry', () => {
    test('chooses each theme with the mouse, at once and without a reload', async ({ page, menuPage }) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.goto('/');
        await markDocument(page);
        await menuPage.openAppearance();
        await expect(menuPage.themes.getByRole('radio')).toHaveCount(THEME_IDS.length);

        for (const [name, state] of [
            ['Escuro', { theme: 'dark', preference: 'dark', stored: 'dark' }],
            ['Retro 1995', { theme: 'retro-1995', preference: 'retro-1995', stored: 'retro-1995' }],
            ['Retro 2000', { theme: 'retro-2000', preference: 'retro-2000', stored: 'retro-2000' }],
            ['Retro 2005', { theme: 'retro-2005', preference: 'retro-2005', stored: 'retro-2005' }],
            ['GeoCities', { theme: 'geocities', preference: 'geocities', stored: 'geocities' }],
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
            ['ArrowDown', 'Retro 1995', { theme: 'retro-1995', preference: 'retro-1995', stored: 'retro-1995' }],
            ['ArrowDown', 'Retro 2000', { theme: 'retro-2000', preference: 'retro-2000', stored: 'retro-2000' }],
            ['ArrowDown', 'Retro 2005', { theme: 'retro-2005', preference: 'retro-2005', stored: 'retro-2005' }],
            ['ArrowDown', 'GeoCities', { theme: 'geocities', preference: 'geocities', stored: 'geocities' }],
            ['ArrowDown', 'Sistema', { theme: 'default', preference: 'system', stored: 'system' }],
            ['ArrowUp', 'GeoCities', { theme: 'geocities', preference: 'geocities', stored: 'geocities' }],
            ['ArrowUp', 'Retro 2005', { theme: 'retro-2005', preference: 'retro-2005', stored: 'retro-2005' }],
            ['ArrowUp', 'Retro 2000', { theme: 'retro-2000', preference: 'retro-2000', stored: 'retro-2000' }],
            ['ArrowUp', 'Retro 1995', { theme: 'retro-1995', preference: 'retro-1995', stored: 'retro-1995' }],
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
