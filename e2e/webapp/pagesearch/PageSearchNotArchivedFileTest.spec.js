'use strict';

const { test, expect } = require('../../fixtures');

// Ported from docs/webapp/pagesearch/PageSearchNotArchivedFileTest.md.
//
// The doc's flow clicks into the 1st/2nd/4th results and checks the wayback
// view for an absent `#pageIsNotArchived` element (or presence of
// `#replay_iframe`) to confirm the capture actually replays. The results go
// through /page/view to wayback.url (framed pywb, src/tracking.js), and
// `#pageIsNotArchived` is on pywb's not-found page, so the flow checks pywb
// rather than this app; it also depends on real archived-vs-gap content.
// Kept as test.fixme(), tagged @live.
test.fixme('confirms the 1st, 2nd and 4th search results replay an archived capture @live', async ({ page, pageSearchPage }) => {
    // Original intent (from docs/webapp/pagesearch/PageSearchNotArchivedFileTest.md):
    // - Search "fccn", wait for #pages-results.
    // - Click the 1st result -> wait for either #pageIsNotArchived or
    //   #replay_iframe -> assert the page is archived (only #pageIsNotArchived
    //   absent) -> navigate back.
    // - Repeat for the 2nd result, then the 4th result (3rd is deliberately
    //   skipped in the original suite, unexplained).
    await pageSearchPage.goto('fccn');
    await expect(pageSearchPage.results.first()).toBeVisible();

    await pageSearchPage.result(0).locator('.overlay-link').click();
    // await expect(page.locator('#pageIsNotArchived')).toHaveCount(0);
    await page.goBack();

    await pageSearchPage.result(1).locator('.overlay-link').click();
    // await expect(page.locator('#pageIsNotArchived')).toHaveCount(0);
    await page.goBack();

    await pageSearchPage.result(3).locator('.overlay-link').click();
    // await expect(page.locator('#pageIsNotArchived')).toHaveCount(0);
});
