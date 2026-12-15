'use strict';

/**
 * Left navigation menu of the webapp pages (views/templates/menu/menu-button.ejs
 * and left_nav_menu.ejs). The replay page has its own: see ReplayUI.js.
 */
class MenuPage {
    constructor(page) {
        this.page = page;
        this.openButton = page.locator('#nav-menu-button-left');
        this.leftNav = page.locator('#left-nav');
    }

    async open() {
        await this.openButton.click();
    }
}

module.exports = { MenuPage };
