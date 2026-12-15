'use strict';

const { test, expect } = require('../../../fixtures');

// The main menu of the replay UI (src/replay-ui) on a /wayback page: links to the
// webapp's searches and services, in the language of the page.
const WAYBACK_EXAMPLE = '/wayback/19961013145650/http://www.fccn.pt/';

const LINKS = [
    { submenu: 'Pages', entry: 'New search', url: /\/page\/search\?l=en$/ },
    { submenu: 'Pages', entry: 'Advanced', url: /\/page\/advanced\/search\?l=en$/ },
    { submenu: 'Images', entry: 'New search', url: /\/image\/search\?l=en$/ },
    { submenu: 'Images', entry: 'Advanced', url: /\/image\/advanced\/search\?l=en$/ },
    { entry: 'ArchivePageNow', url: /\/services\/archivepagenow\?l=en$/ },
];

for (const { submenu, entry, url } of LINKS) {
    test(`navigates to ${submenu ? submenu + ' > ' : ''}${entry} from a wayback page`, async ({ page, replayUi }) => {
        await replayUi.goto(WAYBACK_EXAMPLE);
        await replayUi.openMenu();
        if (submenu) {
            await replayUi.menuEntry(submenu).click();
        }
        const link = submenu
            ? page.locator(`#aru-${submenu.toLowerCase()}-menu`).getByRole('link', { name: entry, exact: true })
            : replayUi.menuEntry(entry);

        await expect(link).toHaveAttribute('href', url);
        await link.click();
        await expect(page).toHaveURL(url);
    });
}

test('closes the menu with Escape and gives the focus back to its button', async ({ replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openMenu();
    await expect(replayUi.mainMenu).toBeVisible();
    await expect(replayUi.menuButton).toHaveAttribute('aria-expanded', 'true');

    await replayUi.page.keyboard.press('Escape');

    await expect(replayUi.mainMenu).toBeHidden();
    await expect(replayUi.menuButton).toBeFocused();
});

test('switches the language of the wayback page', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openMenu();

    await replayUi.menuEntry('Português').click();

    await expect(page).toHaveURL(new RegExp(WAYBACK_EXAMPLE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));
    await expect(replayUi.optionsButton).toHaveText('Opções');
});
