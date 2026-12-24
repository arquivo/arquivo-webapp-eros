'use strict';

/**
 * The appearance theme the user chose (docs/themes.md, "Choosing a theme").
 *
 * The choice is kept in localStorage under THEME_KEY and applied to <html> as two
 * attributes: data-theme, the theme the page shows, and data-theme-pref, the choice.
 * They differ only for "system", which shows "dark" or "default" following the
 * operating system's setting.
 *
 * THEME_IDS is the one list of theme IDs. A stored value is untrusted: it is checked
 * against the list on every read, and a value that isn't on it is read as Default. It
 * is kept when it could be a theme ID of another version of the site (a rollback, or
 * two versions live during a deploy), and removed otherwise. The attributes are only
 * ever set to IDs from the list.
 *
 * The webapp inlines this file in <head>, before the stylesheets, and runs
 * startTheme(window) there (views/templates/theme-script.ejs, built by
 * src/ui/index.js), so pages are painted in the chosen theme from the start; the
 * reference replay page runs startReplayTheme(window). /ui/header.js and replay-ui.js
 * bundle it too; there createThemeManager(window) reads and changes the choice.
 */
// Called by the code that src/ui/index.js and src/replay-ui/index.js wrap around this file.
/* exported isThemeId, createThemeManager, takeResetRequest, startTheme, startReplayTheme */

// A theme ID is added here together with the theme's values in src/ui/tokens.css and
// its name in translations/menu.yml (menu.appearance.themes, the Aparência entry).
const THEME_IDS = Object.freeze(['default', 'dark', 'retro-1995', 'system']);
const THEME_KEY = 'arquivo.theme';
const DEFAULT_THEME = 'default';
const SYSTEM_THEME = 'system';
const DARK_THEME = 'dark';
const DARK_QUERY = '(prefers-color-scheme: dark)';
// Fired on <html> when the theme or the choice changes, with { preference, theme }.
const THEME_EVENT = 'aru-themechange';
// The query pair that resets the choice to Default, as a recovery link.
const RESET_PAIR = 'theme=default';
// What any theme ID looks like.
const ID_FORMAT = /^[a-z][a-z0-9-]{0,31}$/;

// Whether value is one of the theme IDs. Only an exact string match counts. The loop
// reads the list by index, not with includes() or an iterator, so it doesn't depend on
// any Array.prototype method another script could replace.
function isThemeId(value, ids = THEME_IDS) {
    if (typeof value !== 'string') return false;
    let i = 0;
    while (i < ids.length) {
        if (ids[i] === value) return true;
        i++;
    }
    return false;
}

/**
 * The theme choice of a window: get() the stored choice, set(id) and reset() it, and
 * available() theme IDs. set and reset apply the choice to the page at once and fire
 * THEME_EVENT; onChange(listener) calls listener({ preference, theme }) on each
 * change and returns a function that stops it. None of them throws when storage is
 * blocked or missing: the choice then applies to the page only.
 *
 * options.ids is the list of theme IDs, THEME_IDS unless a test gives another. It is
 * read only as an own property, so a value added to Object.prototype can't change it.
 */
function createThemeManager(win, options) {
    const ids = options && Object.hasOwn(options, 'ids') ? options.ids : THEME_IDS;
    const root = win.document.documentElement;
    let darkQuery;
    let following = false;

    function get() {
        try {
            const value = win.localStorage.getItem(THEME_KEY);
            if (value === null) return DEFAULT_THEME;
            if (isThemeId(value, ids)) return value;
            if (!ID_FORMAT.test(value)) win.localStorage.removeItem(THEME_KEY);
        } catch {
            // Storage blocked or missing: the page shows Default.
        }
        return DEFAULT_THEME;
    }

    // The MediaQueryList of the system's dark setting, or null without matchMedia.
    function systemDark() {
        if (darkQuery === undefined) {
            try {
                darkQuery = win.matchMedia(DARK_QUERY);
            } catch {
                darkQuery = null;
            }
        }
        return darkQuery;
    }

    function resolve(preference) {
        if (preference !== SYSTEM_THEME) return preference;
        return isThemeId(DARK_THEME, ids) && systemDark()?.matches === true ? DARK_THEME : DEFAULT_THEME;
    }

    // Shows the theme of preference, a theme ID. Returns whether the page changed.
    function apply(preference) {
        const theme = resolve(preference);
        const changed = root.dataset.theme !== theme || root.dataset.themePref !== preference;
        root.dataset.theme = theme;
        root.dataset.themePref = preference;
        if (preference === SYSTEM_THEME) follow();
        return changed;
    }

    function notify() {
        const detail = { preference: root.dataset.themePref, theme: root.dataset.theme };
        root.dispatchEvent(new win.CustomEvent(THEME_EVENT, { detail }));
    }

    // Follows changes of the system setting while the choice is "system". The choice is
    // read from <html>, so every copy of this file on the page agrees on it.
    function follow() {
        const query = systemDark();
        if (following || !query) return;
        following = true;
        try {
            query.addEventListener('change', () => {
                if (root.dataset.themePref === SYSTEM_THEME && apply(SYSTEM_THEME)) notify();
            });
        } catch {
            // Without change events the theme follows the system setting on the next load.
        }
    }

    function store(write) {
        try {
            write(win.localStorage);
        } catch {
            // Storage blocked or missing: the choice applies to this page only.
        }
    }

    function set(id) {
        if (!isThemeId(id, ids)) return false;
        store((storage) => storage.setItem(THEME_KEY, id));
        if (apply(id)) notify();
        return true;
    }

    function reset() {
        store((storage) => storage.removeItem(THEME_KEY));
        if (apply(DEFAULT_THEME)) notify();
    }

    function onChange(listener) {
        const handler = (event) => listener(event.detail);
        root.addEventListener(THEME_EVENT, handler);
        return () => root.removeEventListener(THEME_EVENT, handler);
    }

    return {
        get,
        set,
        reset,
        available: () => ids.slice(),
        onChange,
        // Applies the stored choice, as the page loads.
        start: () => apply(get()),
    };
}

/**
 * Removes the theme=default pairs from the page address and returns whether there
 * were any. Only that exact pair counts; other theme= values are left as they are.
 * The address is changed with history.replaceState, so that links built from it, and
 * a reload, don't reset the choice again.
 */
function takeResetRequest(win) {
    const pairs = win.location.search.slice(1).split('&');
    const kept = pairs.filter((pair) => pair !== RESET_PAIR);
    if (kept.length === pairs.length) return false;
    try {
        const url = new win.URL(win.location.href);
        url.search = kept.join('&');
        win.history.replaceState(win.history.state, '', url.href);
    } catch {
        // The address keeps the pair; the choice is reset all the same.
    }
    return true;
}

/**
 * Applies the chosen theme to a webapp page as it loads: theme=default in the page
 * address resets the choice, and otherwise the stored choice is applied. Never throws:
 * on any error the page shows Default.
 */
function startTheme(win, options) {
    try {
        const themes = createThemeManager(win, options);
        if (takeResetRequest(win)) themes.reset();
        else themes.start();
    } catch {
        // The page shows Default.
    }
}

/**
 * Applies the stored choice to a replay page as it loads. The address of a replay page
 * is that of the archived page it shows, query included, so a theme=default in it is
 * the archived page's: it is left in the address and resets nothing. Never throws: on
 * any error the page shows Default.
 */
function startReplayTheme(win, options) {
    try {
        createThemeManager(win, options).start();
    } catch {
        // The page shows Default.
    }
}

if (typeof module !== 'undefined') {
    module.exports = {
        THEME_IDS,
        THEME_KEY,
        THEME_EVENT,
        isThemeId,
        createThemeManager,
        takeResetRequest,
        startTheme,
        startReplayTheme,
    };
}
