'use strict';

const { test, expect } = require('../../../fixtures');

// "Replay with old browser" in the options menu of the replay UI opens oldweb.today
// (oldweb.today.fullUrl) with the replay without the UI, after a confirmation.
const WAYBACK_TIMESTAMP = '19961013145650';
const WAYBACK_SITE = 'http://www.fccn.pt/';

test('replay with old browser opens oldweb.today after a confirmation', async ({ page, replayUi }) => {
    // The fixtures stub external hosts for the page only, not for the tab it opens.
    await page.context().route('https://oldweb.today/**', (route) => route.fulfill({ status: 200, body: '' }));
    await replayUi.goto(`/wayback/${WAYBACK_TIMESTAMP}/${WAYBACK_SITE}`);
    await replayUi.openOptions();
    await replayUi.option('Replay with old browser').click();

    const dialog = replayUi.dialog('Replay with old browser');
    await expect(dialog).toContainText('You are leaving Arquivo.pt to oldweb.today');
    const [popup] = await Promise.all([
        page.waitForEvent('popup'),
        dialog.getByRole('button', { name: 'OK' }).click(),
    ]);

    const url = new URL(popup.url());
    expect(url.origin + url.pathname).toBe('https://oldweb.today/');
    expect(url.hash).toMatch(new RegExp(`/noFrame/replay/${WAYBACK_TIMESTAMP}/${WAYBACK_SITE}$`));
    await popup.close();
});
