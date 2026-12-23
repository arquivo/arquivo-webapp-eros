'use strict';

/**
 * The site header's behaviour (views/partials/site-header.ejs): the menu and options
 * buttons open their menus, which the close buttons, the overlay and Escape close; the
 * Pages and Images entries expand; "Copy link" copies a link and says so.
 *
 * src/ui/index.js publishes it as /ui/header.js, which runs initHeader on each
 * .aru-site element of the webapp pages. The replay UI (src/replay-ui/client.js) runs
 * it on its own copy of the header.
 *
 * initHeader(root, { copyLink }) returns { closeMenu, optionsButton }. copyLink gives
 * the link "Copy link" copies; the page address by default.
 */
// initHeader is called by the code src/ui/index.js and src/replay-ui/index.js wrap around this file.
/* exported initHeader */
function initHeader(root, { copyLink = () => window.location.href } = {}) {
    const menuButton = root.querySelector('.aru-menu-button');
    const optionsButton = root.querySelector('.aru-options-button');
    const mainMenu = root.querySelector('#aru-main-menu');
    const optionsMenu = root.querySelector('#aru-options-menu');
    const overlay = root.querySelector('.aru-overlay');
    const toast = root.querySelector('.aru-toast');
    let openMenu = null;

    function closeMenu({ restoreFocus = true } = {}) {
        if (!openMenu) return;
        const button = openMenu === mainMenu ? menuButton : optionsButton;
        openMenu.hidden = true;
        overlay.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        openMenu = null;
        if (restoreFocus) button.focus();
    }

    function toggleMenu(menu, button) {
        const wasOpen = openMenu === menu;
        closeMenu({ restoreFocus: false });
        if (wasOpen) {
            button.focus();
            return;
        }
        openMenu = menu;
        menu.hidden = false;
        overlay.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        menu.querySelector('a, button').focus();
    }

    menuButton.addEventListener('click', () => toggleMenu(mainMenu, menuButton));
    optionsButton?.addEventListener('click', () => toggleMenu(optionsMenu, optionsButton));
    overlay.addEventListener('click', () => closeMenu());
    root.querySelectorAll('.aru-close').forEach((button) => button.addEventListener('click', () => closeMenu()));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && openMenu) closeMenu();
    });

    root.querySelectorAll('.aru-submenu').forEach((button) => {
        const list = button.nextElementSibling;
        button.addEventListener('click', () => {
            list.hidden = !list.hidden;
            button.setAttribute('aria-expanded', String(!list.hidden));
        });
    });

    const copyButton = root.querySelector('.aru-copy-link');
    let toastTimer;
    copyButton?.addEventListener('click', () => {
        navigator.clipboard?.writeText(copyLink()).then(() => {
            toast.textContent = copyButton.dataset.copied;
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => { toast.textContent = ''; }, 3000);
        }, () => {});
    });

    return { closeMenu, optionsButton };
}

if (typeof module !== 'undefined') module.exports = initHeader;
