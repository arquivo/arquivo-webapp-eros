'use strict';

/**
 * The site header's behaviour (views/partials/site-header.ejs): the menu and options
 * buttons open their menus, which the close buttons, the overlay and Escape close; the
 * Aparência, Pages and Images entries expand; a theme chosen under Aparência applies at
 * once; "Copy link" copies a link and says so.
 *
 * src/ui/index.js publishes it as /ui/header.js, which runs initHeader on each
 * .aru-site element of the webapp pages. The replay UI (src/replay-ui/client.js) runs
 * it on its own copy of the header.
 *
 * initHeader(root, { copyLink, themes }) returns { closeMenu, optionsButton }. copyLink
 * gives the link "Copy link" copies; the page address by default. themes is the theme
 * manager (createThemeManager in src/ui/theme.js) that the Aparência entry uses; the
 * entry is hidden without one.
 */
// initHeader is called by the code src/ui/index.js and src/replay-ui/index.js wrap around this file.
/* exported initHeader */
function initHeader(root, { copyLink = () => window.location.href, themes } = {}) {
    const menuButton = root.querySelector('.aru-menu-button');
    const optionsButton = root.querySelector('.aru-options-button');
    const mainMenu = root.querySelector('#aru-main-menu');
    const optionsMenu = root.querySelector('#aru-options-menu');
    const overlay = root.querySelector('.aru-overlay');
    const toast = root.querySelector('.aru-toast');
    const focusGuard = root.querySelector('.aru-focus-guard');
    let openMenu = null;

    function closeMenu({ restoreFocus = true } = {}) {
        if (!openMenu) return;
        const button = openMenu === mainMenu ? menuButton : optionsButton;
        openMenu.hidden = true;
        overlay.hidden = true;
        if (focusGuard) focusGuard.hidden = true;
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
        if (focusGuard) focusGuard.hidden = false;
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

    // While a menu is open the overlay covers the page, and the focus stays in the
    // menu: focus that lands outside it (Tab from its last entry, Shift+Tab from its
    // first) goes on to its first entry when it landed after the menu, to its last
    // before it. Moving it back from wherever it lands, rather than handling Tab, also
    // covers the browsers that skip links with Tab. The focus guard after the menus is
    // where Tab from the last entry lands when nothing else follows them on the page.
    document.addEventListener('focusin', (e) => {
        if (!openMenu || openMenu.contains(e.target)) return;
        const entries = [...openMenu.querySelectorAll('a[href], button, input')]
            .filter((entry) => !entry.closest('[hidden]'));
        const after = openMenu.compareDocumentPosition(e.target) & Node.DOCUMENT_POSITION_FOLLOWING;
        (after ? entries[0] : entries.at(-1))?.focus();
    });

    root.querySelectorAll('.aru-submenu').forEach((button) => {
        const list = button.nextElementSibling;
        button.addEventListener('click', () => {
            list.hidden = !list.hidden;
            button.setAttribute('aria-expanded', String(!list.hidden));
        });
    });

    // Aparência: a radio for each theme. The checked one is the choice the page shows,
    // data-theme-pref on <html>, whichever copy of the theme manager made it, rather than
    // the event's detail; the attribute is only compared with the radios' values.
    const appearance = root.querySelector('#menu-appearance');
    if (appearance && !themes) {
        appearance.hidden = true;
    } else if (appearance) {
        const radios = [...appearance.querySelectorAll('input[name="aru-theme"]')];
        const showChoice = () => {
            const shown = document.documentElement.dataset.themePref;
            const choice = radios.some((radio) => radio.value === shown) ? shown : themes.get();
            radios.forEach((radio) => { radio.checked = radio.value === choice; });
        };
        appearance.addEventListener('change', (e) => {
            if (!themes.set(e.target.value)) showChoice();
        });
        themes.onChange(showChoice);
        showChoice();
    }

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
