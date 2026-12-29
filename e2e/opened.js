'use strict';

// What opens over the audited pages (e2e/audited-pages.js): the date pickers, the main
// menu, the image details, the confirmations of the Narrativa button and of
// ArchivePageNow's recording, the versions of a day in the URL search calendar, and the replay UI's main menu and dialogs, which the
// accessibility specs (e2e/webapp/accessibility) check in every theme. Only what is
// `within` is checked: its colours, and its own Tab stops. `open({ page, replayUi })`
// opens it, and `desktopOnly` marks what mobile projects open as a touch widget
// instead.

const { audited, openAuditedPage } = require('./audited-pages');

// What keeps the focus (`trapped`) is checked to: a Tab walk never leaves it and ends
// back at a stop.
const OPENED = [
    {
        name: 'the date picker',
        within: '.jquery-modal',
        trapped: true,
        // Mobile projects open the AnyPicker wheels instead, a touch widget.
        desktopOnly: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('homepage'));
            await page.locator('#start-year').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the date picker in a narrow window',
        within: '.jquery-modal',
        trapped: true,
        desktopOnly: true,
        open: async ({ page }) => {
            // A desktop window at 400% zoom, without a touch screen.
            await page.setViewportSize({ width: 320, height: 180 });
            await openAuditedPage(page, audited('homepage'));
            await page.locator('#end-day-month').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the date picker on a month with today',
        within: '.jquery-modal',
        trapped: true,
        desktopOnly: true,
        open: async ({ page }) => {
            // Today in the start date's month (August 1991), so the picker shows today's
            // day, highlighted, beside the selected one.
            await page.clock.setFixedTime(new Date('1991-08-20T12:00:00Z'));
            await openAuditedPage(page, audited('homepage'));
            await page.locator('#start-year').click();
        },
    },
    {
        name: 'the main menu',
        within: '#aru-main-menu',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('homepage'));
            await page.locator('.aru-menu-button').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the main menu with its Aparência entry expanded',
        within: '#aru-main-menu',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('homepage'));
            await page.locator('.aru-menu-button').focus();
            await page.keyboard.press('Enter');
            await page.locator('#menu-appearance > button').focus();
            await page.keyboard.press('Enter');
            await page.locator('#aru-appearance-menu').waitFor();
        },
    },
    {
        name: 'the image details',
        within: '.jquery-modal',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('image search results'));
            await page.locator('.image-card a.results-image').first().focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the image technical details',
        // What they cover is inert: Tab goes round them, their close button and the
        // arrows beside the modal.
        within: '#modal-window-image-technical-details, #close-modal-tecnhical, .image-navigation-button',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('image search results'));
            await page.locator('.image-card a.results-image').nth(1).focus();
            await page.keyboard.press('Enter');
            await page.locator('#image-details-button').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the confirmation of the Narrativa button',
        within: '#confirm-narrative-modal',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('page search results'));
            await page.locator('#search-tools-narrative-button').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the versions of a day in the URL search calendar',
        within: '#url-calendar-popover',
        open: async ({ page }) => {
            await openAuditedPage(page, audited('URL search calendar'));
            await page.locator('.url-calendar-day-button[tabindex="0"]').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the link of a concluded ArchivePageNow recording',
        within: '#archivepagenow-modal',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('archive page now recording'));
            await page.locator('#archivepagenow-conclude').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the main menu of the replay page with its Aparência entry expanded',
        within: '#aru-main-menu',
        trapped: true,
        open: async ({ replayUi }) => {
            await replayUi.goto(audited('replay').path);
            await replayUi.menuButton.focus();
            await replayUi.page.keyboard.press('Enter');
            await replayUi.page.locator('#menu-appearance > button').focus();
            await replayUi.page.keyboard.press('Enter');
            await replayUi.page.locator('#aru-appearance-menu').waitFor();
        },
    },
    {
        name: 'the search on site dialog of the replay page',
        within: 'dialog[open]',
        open: async ({ replayUi }) => {
            await replayUi.goto(audited('replay').path);
            await replayUi.openOptions();
            await replayUi.option('Search on site').click();
        },
    },
    {
        name: 'the technical details dialog of the replay page',
        within: 'dialog[open]',
        open: async ({ replayUi }) => {
            await replayUi.goto(audited('replay').path);
            // By keyboard, as the Tab walk goes on: the dialog focuses its first button.
            await replayUi.optionsButton.focus();
            await replayUi.page.keyboard.press('Enter');
            await replayUi.option('Technical details').focus();
            await replayUi.page.keyboard.press('Enter');
            await replayUi.page.locator('dialog[open]:not([aria-busy]) .technical-details-row').first().waitFor();
        },
    },
    {
        name: 'the screenshot dialog of the replay page',
        within: 'dialog[open]',
        open: async ({ replayUi }) => {
            await replayUi.goto(audited('replay').path);
            // By keyboard, as the Tab walk goes on: the dialog focuses its first button.
            await replayUi.optionsButton.focus();
            await replayUi.page.keyboard.press('Enter');
            await replayUi.option('Screenshot').focus();
            await replayUi.page.keyboard.press('Enter');
        },
    },
];

module.exports = { OPENED };
