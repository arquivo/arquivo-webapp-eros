'use strict';

/**
 * Main menu of the site header (views/partials/site-header.ejs), on the webapp
 * pages. The replay page renders the same header: see ReplayUI.js.
 */
class MenuPage {
    constructor(page) {
        this.page = page;
        this.openButton = page.locator('.aru-menu-button');
        this.leftNav = page.locator('#aru-main-menu');
        this.appearanceButton = page.locator('#menu-appearance > button');
        this.themes = page.getByRole('radiogroup');
    }

    async open() {
        await this.openButton.click();
    }

    // Opens the menu and expands its Aparência entry.
    async openAppearance() {
        await this.open();
        await this.appearanceButton.click();
    }

    // A theme of the Aparência entry, by its name.
    theme(name) {
        return this.themes.getByRole('radio', { name, exact: true });
    }
}

module.exports = { MenuPage };
