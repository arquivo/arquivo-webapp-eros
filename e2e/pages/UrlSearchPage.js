'use strict';

/**
 * URL search results page: /url/search (list, table and calendar view modes).
 * Selectors from views/partials/url-list-results.ejs,
 * views/partials/url-table-results.ejs and public/js/url-calendar.js.
 *
 * Under mock mode, any url returns a fixed set of 5 old (pre-2020)
 * snapshots (e2e/mock-server/fixtures.js buildCdxResults).
 */
class UrlSearchPage {
    constructor(page) {
        this.page = page;
        this.estimatedResults = page.locator('#estimated-results');
        this.noResults = page.locator('#no-results-were-found');

        this.listContainer = page.locator('#list-results-container');
        this.tableContainer = page.locator('#table-results-container');
        this.yearAccordions = page.locator('.menu-pages-replay-year');
        this.monthAccordions = page.locator('.menu-pages-replay-month');
        this.dateLinks = page.locator('.menu-pages-replay-date-hour a');

        this.tableCells = page.locator('#replay-menu-table td.year-month-data');

        this.calendarContainer = page.locator('#calendar-results-container');
        this.calendarYears = page.locator('button.url-calendar-year');
        this.calendarYearTitle = page.locator('.url-calendar-year-title');
        this.calendarMonths = page.locator('table.url-calendar-month');
        this.calendarDays = page.locator('.url-calendar-day-button');
        this.calendarPopover = page.locator('#url-calendar-popover');
        this.calendarVersionLinks = page.locator('#url-calendar-popover a');
    }

    async goto(query, { viewMode = 'list', locale = 'pt', extraParams = {} } = {}) {
        const params = new URLSearchParams({ q: query, viewMode, l: locale, ...extraParams });
        await this.page.goto(`/url/search?${params.toString()}`);
    }
}

module.exports = { UrlSearchPage };
