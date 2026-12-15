'use strict';

const { test, expect } = require('../../../fixtures');

// "Print" in the options menu of the replay UI asks for confirmation, loads an image of
// the page from the screenshot service, then prints it.
const WAYBACK_EXAMPLE = '/wayback/19961013145650/http://www.fccn.pt/';
// A 1x1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

test('print asks for confirmation and can be cancelled', async ({ replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openOptions();
    await replayUi.option('Print').click();

    const dialog = replayUi.dialog('Print page');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
});

test('confirming prints an image of the page', async ({ page, replayUi }) => {
    await page.addInitScript(() => {
        window.print = () => { window.printed = true; };
    });
    await page.route('**/screenshot?**', (route) => route.fulfill({ contentType: 'image/png', body: PNG }));
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openOptions();
    await replayUi.option('Print').click();

    const dialog = replayUi.dialog('Print page');
    await dialog.getByRole('button', { name: 'OK' }).click();

    await expect(dialog).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.printed)).toBe(true);
    expect(new URL(await page.locator('.aru-print').getAttribute('src')).searchParams.get('download')).toBe('false');
});
