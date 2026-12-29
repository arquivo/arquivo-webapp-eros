'use strict';

const { test, expect } = require('../../fixtures');
const { CDX_SNAPSHOT_TIMESTAMPS, MOCK_REPLAY_OTHER_TIMESTAMP } = require('../../mock-server/fixtures');

// /wayback is the reference replay page (views/pages/replay.ejs): the archived page in
// #replay_iframe, with the replay UI (src/replay-ui) that framed pywb loads too. In
// mocked mode the iframe shows a page of the mock server, which posts the 'load'
// message that pywb posts (e2e/mock-server/index.js).
const SITE = 'http://www.fccn.pt/';
const TIMESTAMP = '19961013145650';
const WAYBACK_EXAMPLE = `/wayback/${TIMESTAMP}/${SITE}`;

test('shows the archived page below the header of the capture', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);

    await expect(replayUi.frame.locator('body')).toContainText('Mock replay OK');
    await expect(replayUi.headerUrl).toHaveText('fccn.pt/');
    await expect(replayUi.headerDate).toHaveText('13 October 14h56, 1996');
    await expect(page).toHaveTitle(`Mock replay of ${SITE} - preserved by Arquivo.pt`);
    expect(await replayUi.events('wayback_view')).toEqual([
        { event: 'wayback_view', wayback_page_title: `Mock replay of ${SITE}`, wayback_page_location: SITE },
    ]);
});

test('follows the navigation inside the archived page', async ({ replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);

    await replayUi.frame.getByRole('link', { name: 'Other capture' }).click();

    await expect(replayUi.headerDate).toHaveText('20 August 13h00, 2016');
    await replayUi.openOptions();
    await expect(replayUi.option('Fullscreen')).toHaveAttribute('href', new RegExp(`/noFrame/replay/${MOCK_REPLAY_OTHER_TIMESTAMP}/`));
});

test('is in Portuguese by default', async ({ page, replayUi }) => {
    await page.goto(WAYBACK_EXAMPLE);

    await expect(replayUi.optionsButton).toHaveText('Opções');
    await expect(replayUi.headerDate).toHaveText('13 Outubro 14h56, 1996');
});

test('keeps a plain header when the replay UI cannot be loaded', async ({ page }) => {
    await page.route('**/replay-ui/replay-ui.js', (route) => route.abort());
    await page.goto(WAYBACK_EXAMPLE);

    const header = page.locator('.replay-fallback');
    await expect(header.getByRole('link', { name: SITE })).toHaveAttribute('href', new RegExp(`/noFrame/replay/${TIMESTAMP}/`));
    await expect(header.getByRole('link', { name: 'Arquivo.pt' })).toHaveAttribute('href', '/?l=pt');
    await expect(page.frameLocator('#replay_iframe').locator('body')).toContainText('Mock replay OK');
});

test('shows the cookie notice until it is dismissed', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);

    await expect(replayUi.cookieNotice).toBeVisible();
    await expect(replayUi.cookieNotice.getByRole('link', { name: 'Cookie Policy' })).toHaveAttribute('href', 'https://arquivo.pt/cookies-policy');
    await replayUi.cookieNotice.getByRole('button', { name: 'Got it' }).click();
    await expect(replayUi.cookieNotice).toBeHidden();

    await page.reload();
    await replayUi.header.waitFor();
    await expect(replayUi.cookieNotice).toBeHidden();
});

test('opens the table of versions from the versions list', async ({ page, replayUi }) => {
    test.skip(page.viewportSize().width < 960, 'The versions list is only shown on wide screens');
    await replayUi.goto(WAYBACK_EXAMPLE);

    await replayUi.versions.getByRole('link', { name: 'Table', exact: true }).click();

    await expect(page).toHaveURL(/\/url\/search\?/);
    const params = new URL(page.url()).searchParams;
    expect(params.get('q')).toBe(SITE);
    expect(params.get('viewMode')).toBe('table');
    await expect(page.locator('td.year-month-data').first()).toBeVisible();
});

test('opens the calendar of versions from the versions list, beside the table', async ({ page, replayUi }) => {
    test.skip(page.viewportSize().width < 960, 'The versions list is only shown on wide screens');
    await replayUi.goto(WAYBACK_EXAMPLE);
    const table = replayUi.versions.getByRole('link', { name: 'Table', exact: true });
    const calendar = replayUi.versions.getByRole('link', { name: 'Calendar', exact: true });

    // Side by side, on one row, at the list's default width
    const [tableBox, calendarBox] = [await table.boundingBox(), await calendar.boundingBox()];
    expect(calendarBox.y).toBe(tableBox.y);
    expect(calendarBox.x).toBeGreaterThan(tableBox.x + tableBox.width);

    await calendar.click();

    await expect(page).toHaveURL(/\/url\/search\?/);
    const params = new URL(page.url()).searchParams;
    expect(params.get('q')).toBe(SITE);
    expect(params.get('viewMode')).toBe('calendar');
    await expect(page.locator('.url-calendar-day-button').first()).toBeVisible();
});

test('lists the versions of the page and opens another one', async ({ page, replayUi }) => {
    test.skip(page.viewportSize().width < 960, 'The versions list is only shown on wide screens');
    await replayUi.goto(`/wayback/${CDX_SNAPSHOT_TIMESTAMPS[0]}/${SITE}`);

    await expect(replayUi.versions.locator('.date-selected a')).toHaveText('15 June 12h00, 2015');
    await expect(replayUi.versions.getByRole('link', { name: 'Table', exact: true }))
        .toHaveAttribute('href', new RegExp(`/url/search\\?l=en&q=${encodeURIComponent(SITE)}&viewMode=table$`));
    await expect(replayUi.versions.getByRole('link', { name: 'Calendar', exact: true }))
        .toHaveAttribute('href', new RegExp(`/url/search\\?l=en&q=${encodeURIComponent(SITE)}&viewMode=calendar$`));
    const year = replayUi.versions.getByRole('button', { name: '2016' });
    await expect(year).toHaveAttribute('aria-expanded', 'false');
    await year.click();
    await replayUi.versions.getByRole('button', { name: 'August' }).click();
    await replayUi.versions.getByRole('link', { name: '20 August 13h00, 2016' }).click();

    await expect(page).toHaveURL(new RegExp(`/wayback/${MOCK_REPLAY_OTHER_TIMESTAMP}/`));
    await expect(replayUi.headerDate).toHaveText('20 August 13h00, 2016');
});

// From docs/webapp/replay/ReplayTest.md: text of archived pages, read inside the iframe.
const LIVE_PAGES = [
    ['/wayback/19961013145650/http://www.fccn.pt/', 'body > blockquote:nth-child(5) > h1 > a', 'rccn'],
    ['/wayback/19961013171554/http://www.fccn.pt/index_i.html', 'body > b:nth-child(12)', 'portuguese'],
    ['/wayback/19961013145852/http://s700.uminho.pt:80/homepage-pt.html', 'body > center:nth-child(1) > h1', 'portugal'],
    ['/wayback/19961013202814/http://www.iscte.pt/', 'body > center:nth-child(3) > table > tbody > tr > td:nth-child(1) > h1 > center', 'iscte'],
    ['/wayback/19961013171626/http://www.ist.utl.pt/', 'body > p:nth-child(3) > b', 'ist'],
];

for (const [path, selector, text] of LIVE_PAGES) {
    test(`replays ${path} @live`, async ({ replayUi }) => {
        await replayUi.goto(path);

        await expect(replayUi.frame.locator(selector)).toContainText(text, { ignoreCase: true, timeout: 20000 });
    });
}
