'use strict';

const { test, expect } = require('../../fixtures');

// The calendar view of the URL search (public/js/url-calendar.js). Under the mock
// server, any url returns 5 captures, one per year 2015-2019 (see
// e2e/mock-server/fixtures.js CDX_SNAPSHOT_TIMESTAMPS); 20 August 2016 is one of them.

const URL = 'fccn.pt';

test('shows a bar per year and the 12 months of the last year with versions', async ({ urlSearchPage }) => {
    await urlSearchPage.goto(URL, { viewMode: 'calendar', locale: 'en' });
    await expect(urlSearchPage.calendarContainer).toBeVisible();

    await expect(urlSearchPage.calendarYears).toHaveCount(5);
    await expect(urlSearchPage.calendarYears.last()).toHaveAttribute('aria-pressed', 'true');
    await expect(urlSearchPage.calendarYearTitle).toHaveText('2019 · 1 version');
    await expect(urlSearchPage.calendarMonths).toHaveCount(12);
    await expect(urlSearchPage.calendarDays).toHaveCount(1);
    await expect(urlSearchPage.calendarDays).toHaveAttribute('aria-label', '12 March 2019: 1 version');
});

test('opens the versions of a day of another year and goes to its replay (PT)', async ({ page, urlSearchPage }) => {
    await urlSearchPage.goto(URL, { viewMode: 'calendar', locale: 'pt' });

    await page.locator('button.url-calendar-year[data-year="2016"]').click();
    await expect(urlSearchPage.calendarYearTitle).toHaveText('2016 · 1 versão');
    const day = page.locator('[data-day="20160820"]');
    await expect(day).toHaveAttribute('aria-label', '20 Agosto 2016: 1 versão');

    await day.click();
    await expect(urlSearchPage.calendarPopover).toBeVisible();
    await expect(urlSearchPage.calendarVersionLinks).toHaveCount(1);
    await expect(urlSearchPage.calendarVersionLinks).toHaveText('13:00:00');
    await expect(urlSearchPage.calendarVersionLinks).toHaveAttribute('href', /^\/wayback\/20160820130000\//);
    await expect(urlSearchPage.calendarVersionLinks).toBeFocused();
});

test('shows the versions of a day while the pointer rests on it', async ({ page, urlSearchPage, isMobile }) => {
    test.skip(isMobile, 'touch screens have no pointer to rest on a day');
    await urlSearchPage.goto(URL, { viewMode: 'calendar', locale: 'en' });

    await urlSearchPage.calendarDays.hover();
    await expect(urlSearchPage.calendarPopover).toBeVisible();
    await page.locator('.url-calendar-year-title').hover();
    await expect(urlSearchPage.calendarPopover).toBeHidden();
});

test('is used with the keyboard: years, days, versions and Escape', async ({ page, urlSearchPage, isMobile }) => {
    test.skip(isMobile, 'keyboard navigation is a desktop concern');
    await urlSearchPage.goto(URL, { viewMode: 'calendar', locale: 'en' });
    await expect(urlSearchPage.calendarDays).toHaveCount(1);

    const selectedYear = page.locator('button.url-calendar-year[aria-pressed="true"]');
    await selectedYear.focus();
    await page.keyboard.press('Home');
    await expect(page.locator('button.url-calendar-year[data-year="2015"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(urlSearchPage.calendarYearTitle).toHaveText('2015 · 1 version');

    await page.keyboard.press('Tab');
    const day = page.locator('[data-day="20150615"]');
    await expect(day).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(urlSearchPage.calendarVersionLinks).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(urlSearchPage.calendarPopover).toBeHidden();
    await expect(day).toBeFocused();
});

test('switches to the list view and back', async ({ page, urlSearchPage }) => {
    await urlSearchPage.goto(URL, { viewMode: 'calendar', locale: 'en' });
    await expect(page.locator('#replay-calendar-button')).toBeDisabled();

    await page.locator('#replay-list-button').click();
    await expect(urlSearchPage.listContainer).toBeVisible();
    await page.locator('#replay-calendar-button').click();
    await expect(urlSearchPage.calendarDays).toHaveCount(1);
});
