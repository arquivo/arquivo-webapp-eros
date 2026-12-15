'use strict';

const { test, expect } = require('../../../fixtures');

// "Search on site" in the options menu of the replay UI opens a dialog with a GET form
// that searches the pages or images of the host of the page shown, with
// "site:<host> <terms>".
const WAYBACK_EXAMPLE = '/wayback/19961013145650/http://www.fccn.pt/';

const searchParams = (page) => new URL(page.url()).searchParams;

const LOCALES = [
    { language: 'pt', options: 'Opções', entry: 'Pesquisar no site', terms: 'Termos de pesquisa', subdomains: 'Incluir subdomínios', pages: 'Páginas', images: 'Imagens' },
    { language: 'en', options: 'Options', entry: 'Search on site', terms: 'Search terms', subdomains: 'Include subdomains', pages: 'Pages', images: 'Images' },
];

for (const { language, entry, terms, subdomains, pages, images } of LOCALES) {
    test(`search on site in ${language}: the entry, the dialog and a page search`, async ({ page, replayUi }) => {
        await replayUi.goto(WAYBACK_EXAMPLE, { language });
        await replayUi.openOptions();

        // Right after "List versions".
        await expect(replayUi.optionsMenu.locator('li:nth-child(2)')).toHaveText(entry);
        await replayUi.option(entry).click();

        const dialog = replayUi.dialog(`${entry} fccn.pt`);
        await expect(dialog).toBeVisible();
        const input = dialog.getByLabel(terms);
        await expect(input).toBeFocused();
        await expect(dialog.getByLabel(subdomains)).not.toBeChecked();
        await expect(dialog.getByRole('button', { name: pages, exact: true })).toBeDisabled();
        await expect(dialog.getByRole('button', { name: images, exact: true })).toBeDisabled();

        // Enter runs the Pages search, with the terms unchanged.
        const query = 'ronaldo "a&b" #x ação';
        await input.fill(query);
        await expect(dialog.getByRole('button', { name: pages, exact: true })).toBeEnabled();
        await input.press('Enter');

        await expect(page).toHaveURL(/\/page\/search\?/);
        expect(searchParams(page).get('q')).toBe(`site:fccn.pt ${query}`);
        expect(searchParams(page).get('l')).toBe(language);
    });
}

test('search on site: images of the site and its subdomains, with the keyboard', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openOptions();
    await replayUi.option('Search on site').click();

    const dialog = replayUi.dialog('Search on site fccn.pt');
    await dialog.getByLabel('Search terms').fill('eleições');
    await page.keyboard.press('Tab');
    await expect(dialog.getByLabel('Include subdomains')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(dialog.getByLabel('Include subdomains')).toBeChecked();
    await dialog.getByRole('button', { name: 'Images', exact: true }).click();

    await expect(page).toHaveURL(/\/image\/search\?/);
    expect(searchParams(page).get('q')).toBe('site:*.fccn.pt eleições');
});

test('search on site: Escape and Cancel close the dialog and focus the options button', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    const dialog = replayUi.dialog('Search on site fccn.pt');

    await replayUi.openOptions();
    await replayUi.option('Search on site').click();
    await expect(dialog.getByLabel('Search terms')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(replayUi.optionsButton).toBeFocused();

    await replayUi.openOptions();
    await replayUi.option('Search on site').click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(replayUi.optionsButton).toBeFocused();
});

test('search on site: follows the page shown in the replay', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    // The replayed page moves to another host.
    await replayUi.iframe.evaluate((iframe) => {
        iframe.src = iframe.src.replace(/\/noFrame\/replay\/.*/, '/noFrame/replay/20160820130000/https://desporto.publico.pt/benfica');
    });
    await expect(replayUi.headerUrl).toHaveText('desporto.publico.pt/benfica');

    await replayUi.openOptions();
    await replayUi.option('Search on site').click();
    const dialog = replayUi.dialog('Search on site desporto.publico.pt');
    await dialog.getByLabel('Search terms').fill('benfica');
    await dialog.getByLabel('Include subdomains').check();
    await dialog.getByRole('button', { name: 'Pages', exact: true }).click();

    await expect(page).toHaveURL(/\/page\/search\?/);
    expect(searchParams(page).get('q')).toBe('site:*.desporto.publico.pt benfica');
});
