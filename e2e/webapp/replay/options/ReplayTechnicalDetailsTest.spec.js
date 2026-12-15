'use strict';

const { test, expect } = require('../../../fixtures');

// "Technical details" in the options menu of the replay UI shows the metadata of the
// capture, from /partials/replay-technical-details.
const WAYBACK_TIMESTAMP = '19961013145650';
const WAYBACK_SITE = 'http://www.fccn.pt/';
const WAYBACK_EXAMPLE = `/wayback/${WAYBACK_TIMESTAMP}/${WAYBACK_SITE}`;

test('technical details dialog shows the requested capture metadata and closes', async ({ replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openOptions();
    await replayUi.option('Technical details').click();

    const dialog = replayUi.dialog('Page details');
    await expect(dialog).toBeVisible();
    await expect.soft(replayUi.technicalDetailsRow('originalURL')).toContainText(WAYBACK_SITE);
    await expect.soft(replayUi.technicalDetailsRow('tstamp')).toContainText(WAYBACK_TIMESTAMP);
    await expect.soft(replayUi.technicalDetailsRow('mimeType')).toContainText('text/html');
    await expect.soft(replayUi.technicalDetailsRow('collection')).toContainText('MockCollection');

    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
});

test('technical details dialog shows exact capture metadata for the FCCN 1996 snapshot @live', async ({ replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openOptions();
    await replayUi.option('Technical details').click();

    await expect(replayUi.dialog('Page details')).toBeVisible();
    await expect.soft(replayUi.technicalDetailsRow('originalURL')).toContainText('fccn.pt');
    await expect.soft(replayUi.technicalDetailsRow('tstamp')).toContainText(WAYBACK_TIMESTAMP);
    await expect.soft(replayUi.technicalDetailsRow('contentLength')).toContainText(/3760|1373/);
    await expect.soft(replayUi.technicalDetailsRow('digest')).toContainText(
        /b5f96e1014f99bbd9ef0277cde883f37|OWMAVER7CCNJWL2E5ZURDDKGCHWS7JJO/,
    );
    await expect.soft(replayUi.technicalDetailsRow('mimeType')).toContainText('text/html');
    await expect.soft(replayUi.technicalDetailsRow('fileName')).toContainText('AWP-Roteiro-20090510220155-00000');
    await expect.soft(replayUi.technicalDetailsRow('collection')).toContainText('Roteiro');
    await expect.soft(replayUi.technicalDetailsRow('offset')).toContainText('45198');
    await expect.soft(replayUi.technicalDetailsRow('statusCode')).toContainText('200');
});
