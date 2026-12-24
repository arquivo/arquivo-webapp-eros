'use strict';

// What the theme specs (e2e/webapp/theme) read and set on a page: the theme it shows,
// the errors it reports, and a choice stored before it loads (docs/themes.md).

const { THEME_KEY } = require('../src/ui/theme');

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

module.exports = { THEME_KEY, themeState, collectErrors, storeChoice };
