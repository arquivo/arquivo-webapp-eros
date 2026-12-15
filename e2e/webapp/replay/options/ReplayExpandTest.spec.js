'use strict';

const { test, expect } = require('../../../fixtures');

// "Fullscreen" in the options menu of the replay UI opens the replay without the UI
// (pywb.url, the mock server in mocked mode).
const WAYBACK_TIMESTAMP = '19961013145650';
const WAYBACK_SITE = 'http://www.fccn.pt/';

test('fullscreen opens the replay without the UI', async ({ page, replayUi }) => {
    await replayUi.goto(`/wayback/${WAYBACK_TIMESTAMP}/${WAYBACK_SITE}`);
    await replayUi.openOptions();
    await replayUi.option('Fullscreen').click();

    await expect(page).toHaveURL(
        new RegExp(`/noFrame/replay/${WAYBACK_TIMESTAMP}/${WAYBACK_SITE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
        { timeout: 20000 },
    );
});
