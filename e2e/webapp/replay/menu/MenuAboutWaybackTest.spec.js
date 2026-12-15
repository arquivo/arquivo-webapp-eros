'use strict';

const { test, expect } = require('../../../fixtures');

// Tagged @live: the About link goes to the sobre.arquivo.pt site, which the mock
// server does not stub.
const WAYBACK_EXAMPLE = '/wayback/19961013145650/http://www.fccn.pt/';

const LOCALES = [
    { language: 'pt', entry: 'Sobre', expectedUrl: 'https://sobre.arquivo.pt/pt/' },
    { language: 'en', entry: 'About', expectedUrl: 'https://sobre.arquivo.pt/en/' },
];

for (const { language, entry, expectedUrl } of LOCALES) {
    test(`opens the ${language} about page from a wayback page via the menu @live`, async ({ page, replayUi }) => {
        await replayUi.goto(WAYBACK_EXAMPLE, { language });
        await replayUi.openMenu();
        await replayUi.menuEntry(entry).click();

        await expect.soft(page).toHaveURL(expectedUrl, { timeout: 20000 });
    });
}
