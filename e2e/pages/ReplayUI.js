'use strict';

/**
 * The replay UI (src/replay-ui) on /wayback, the reference replay page
 * (views/pages/replay.ejs): the header, the main and options menus, the versions
 * list and the dialogs, around the #replay_iframe that shows the archived page.
 */
class ReplayUI {
    constructor(page, baseURL) {
        this.page = page;
        this.baseURL = baseURL;
        this.header = page.locator('.aru-header');
        this.headerUrl = page.locator('.aru-url');
        this.headerDate = page.locator('.aru-date');
        this.menuButton = page.locator('.aru-menu-button');
        this.mainMenu = page.locator('#aru-main-menu');
        this.optionsButton = page.locator('.aru-options-button');
        this.optionsMenu = page.locator('#aru-options-menu');
        this.versions = page.locator('.aru-versions');
        this.splitter = page.getByRole('separator', { name: 'Resize the versions list' });
        this.showVersions = page.getByRole('button', { name: 'Show the versions list' });
        this.cookieNotice = page.locator('.aru-notice');
        this.iframe = page.locator('#replay_iframe');
        this.frame = page.frameLocator('#replay_iframe');
    }

    // Opens a /wayback page in the given language ('pt' or 'en'), set with the i18n
    // cookie as /switchlang would (the l parameter is ignored on /wayback, see src/locale.js).
    async goto(path, { language = 'en' } = {}) {
        await this.page.context().addCookies([
            { name: 'i18n', value: language === 'en' ? 'en_GB' : 'pt_PT', url: this.baseURL },
        ]);
        await this.page.goto(path);
        await this.header.waitFor();
    }

    async openMenu() {
        await this.menuButton.click();
    }

    async openOptions() {
        await this.optionsButton.click();
    }

    // An entry of the main or options menu, by its text.
    menuEntry(name) {
        return this.mainMenu.locator('a, button').filter({ hasText: name });
    }

    option(name) {
        return this.optionsMenu.locator('a, button').filter({ hasText: name });
    }

    dialog(name) {
        return this.page.getByRole('dialog', { name });
    }

    technicalDetailsRow(key) {
        return this.page.locator(`dialog .technical-details-row[data-key="${key}"]`);
    }

    // The window.dataLayer events with the given name.
    events(name) {
        return this.page.evaluate((event) => (window.dataLayer || []).filter((entry) => entry.event === event), name);
    }
}

module.exports = { ReplayUI };
