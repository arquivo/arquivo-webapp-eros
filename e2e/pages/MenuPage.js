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
    }

    async open() {
        await this.openButton.click();
    }
}

module.exports = { MenuPage };
