'use strict';

const { test, expect } = require('../../../fixtures');

// "Screenshot" in the options menu of the replay UI asks for confirmation, then opens
// the screenshot service (screenshot.url, stubbed in mocked mode by the fixtures) for
// the replay without the UI.
const WAYBACK_TIMESTAMP = '19961013145650';
const WAYBACK_SITE = 'http://www.fccn.pt/';
const WAYBACK_EXAMPLE = `/wayback/${WAYBACK_TIMESTAMP}/${WAYBACK_SITE}`;

test('screenshot asks for confirmation, and can be cancelled with the button or Escape', async ({ replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    const dialog = replayUi.dialog('Take screenshot');

    await replayUi.openOptions();
    await replayUi.option('Screenshot').click();
    await expect(dialog).toBeVisible();
    await expect(replayUi.optionsMenu).toBeHidden();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(replayUi.optionsButton).toBeFocused();

    await replayUi.openOptions();
    await replayUi.option('Screenshot').click();
    await expect(dialog).toBeVisible();
    await replayUi.page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
});

test('confirming opens the screenshot of the page in a new tab', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openOptions();
    await replayUi.option('Screenshot').click();

    const [popup] = await Promise.all([
        page.waitForEvent('popup'),
        replayUi.dialog('Take screenshot').getByRole('button', { name: 'OK' }).click(),
    ]);

    const url = new URL(popup.url());
    expect(url.pathname).toBe('/screenshot');
    expect(url.searchParams.get('url')).toMatch(new RegExp(`/noFrame/replay/${WAYBACK_TIMESTAMP}/${WAYBACK_SITE}$`));
    expect(url.searchParams.get('download')).toBe('true');
    await expect(replayUi.dialog('Take screenshot')).toBeHidden();
    await popup.close();
});
