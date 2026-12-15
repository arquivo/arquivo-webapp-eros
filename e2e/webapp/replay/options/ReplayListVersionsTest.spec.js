'use strict';

const { test, expect } = require('../../../fixtures');

// "List versions" in the options menu of the replay UI goes to the page search for the
// URL shown, which redirects to the URL search.
const WAYBACK_TIMESTAMP = '19961013145650';
const WAYBACK_SITE = 'http://www.fccn.pt/';
const WAYBACK_EXAMPLE = `/wayback/${WAYBACK_TIMESTAMP}/${WAYBACK_SITE}`;

test('list-versions link points to and navigates to a URL search for the archived page', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.openOptions();

    const link = replayUi.option('List versions');
    const href = new URL(await link.getAttribute('href'));
    expect.soft(href.pathname).toBe('/page/search');
    expect.soft(href.searchParams.get('q')).toBe(WAYBACK_SITE);

    await link.click();

    await expect(page).toHaveURL(/\/url\/search\?/, { timeout: 20000 });
    const resultUrl = new URL(page.url());
    const expectedTo = new Date().toLocaleDateString('en-CA').split('-').join('');
    expect.soft(resultUrl.searchParams.get('q')).toBe(WAYBACK_SITE);
    expect.soft(resultUrl.searchParams.get('from')).toBe('19910806');
    expect.soft(resultUrl.searchParams.get('to')).toBe(expectedTo);
});
