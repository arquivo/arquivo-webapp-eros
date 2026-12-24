'use strict';

// What the theme and accessibility specs (e2e/webapp/theme, e2e/webapp/accessibility)
// read and set on a page: the themes it can show, the theme it shows, the errors it
// reports, and a choice stored before it loads (docs/themes.md).

const { THEME_IDS, THEME_KEY } = require('../src/ui/theme');

// The themes a page can show: every theme ID but "system", which shows one of them.
const THEMES = THEME_IDS.filter((id) => id !== 'system');

// The attributes of <html>, data-theme and data-theme-pref, and the stored choice.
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

// Stores a choice on the site's origin, as a visitor's earlier choice, before the next page.
async function storeChoice(page, value) {
    await page.goto('/no-such-page');
    await page.evaluate(([key, stored]) => localStorage.setItem(key, stored), [THEME_KEY, value]);
}

// Records the data-theme of the page's top document at its first animation frame, which
// comes before the first paint, and once it is parsed, for themeSeen(page).
const watchTheme = (page) => page.addInitScript(() => {
    if (window.top !== window) return;
    window.themeSeen = {};
    const read = () => document.documentElement.getAttribute('data-theme');
    requestAnimationFrame(() => { window.themeSeen.firstFrame = read(); });
    document.addEventListener('DOMContentLoaded', () => { window.themeSeen.parsed = read(); });
});
// What watchTheme recorded: { firstFrame, parsed }.
const themeSeen = (page) => page.evaluate(() => window.themeSeen);

// Makes every read of localStorage throw, as a browser that blocks storage does.
const blockStorage = (page) => page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('The operation is insecure.', 'SecurityError'); },
    });
});

module.exports = { THEMES, THEME_KEY, themeState, collectErrors, storeChoice, watchTheme, themeSeen, blockStorage };
