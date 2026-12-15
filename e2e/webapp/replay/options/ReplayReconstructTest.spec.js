'use strict';

const { test, expect } = require('../../../fixtures');

// "Complete the page" in the options menu of the replay UI shows the live web access
// notice, then opens the complete page service in a new tab.
const WAYBACK_TIMESTAMP = '19961013145650';
const WAYBACK_SITE = 'http://www.fccn.pt/';
const WAYBACK_EXAMPLE = `/wayback/${WAYBACK_TIMESTAMP}/${WAYBACK_SITE}`;

test('complete-the-page shows the live web notice and can be cancelled', async ({ replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openOptions();
    await replayUi.option('Complete the page').click();

    const dialog = replayUi.dialog('Complete the page');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Live Web Access:');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
});

test('confirming complete-the-page opens the complete-page service in a new tab', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openOptions();
    await replayUi.option('Complete the page').click();

    const [popup] = await Promise.all([
        page.waitForEvent('popup'),
        replayUi.dialog('Complete the page').getByRole('button', { name: 'OK' }).click(),
    ]);
    await popup.waitForLoadState();

    const popupUrl = new URL(popup.url());
    expect(popupUrl.pathname).toBe('/services/complete-page');
    expect.soft(popupUrl.searchParams.get('url')).toBe(WAYBACK_SITE);
    expect.soft(popupUrl.searchParams.get('timestamp')).toBe(WAYBACK_TIMESTAMP);
    await expect.soft(replayUi.dialog('Complete the page')).toBeHidden();
    await popup.close();
});
