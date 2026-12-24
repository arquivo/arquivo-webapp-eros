/** @jest-environment jsdom */
/* global window, document */

'use strict';

// The theme of a replay page as it loads (src/ui/theme.js startReplayTheme, and the
// early script of views/pages/replay.ejs; docs/themes.md "Replay pages"): the stored
// choice, checked, and nothing from the address, which is the archived page's.

const { THEME_IDS, THEME_KEY, startReplayTheme } = require('../ui/theme');
const ui = require('../ui');

// A value that looks like a theme ID but isn't one, as a theme of another version would.
const OTHER_ID = 'not-a-theme';

const root = () => document.documentElement;
const address = () => window.location.pathname + window.location.search + window.location.hash;

beforeEach(() => {
    root().removeAttribute('data-theme');
    root().removeAttribute('data-theme-pref');
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
});

describe('startReplayTheme', () => {
    it.each(THEME_IDS.filter((id) => id !== 'system'))('applies the stored choice %s', (id) => {
        window.localStorage.setItem(THEME_KEY, id);

        startReplayTheme(window);

        expect(root().getAttribute('data-theme')).toBe(id);
        expect(root().getAttribute('data-theme-pref')).toBe(id);
    });

    it('applies Default when nothing is stored, and stores nothing', () => {
        startReplayTheme(window);

        expect(root().getAttribute('data-theme')).toBe('default');
        expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
    });

    it.each(['theme=default', 'theme=dark', 'q=1&theme=default'])(
        'leaves %s, part of the archived page\'s address, in the address and the stored choice as it is',
        (query) => {
            window.localStorage.setItem(THEME_KEY, 'dark');
            const path = `/wayback/20150615120000/http://www.fccn.pt/?${query}#top`;
            window.history.replaceState(null, '', path);

            startReplayTheme(window);

            expect(address()).toBe(path);
            expect(window.localStorage.getItem(THEME_KEY)).toBe('dark');
            expect(root().getAttribute('data-theme')).toBe('dark');
        },
    );

    it.each(['__proto__', '"><img src=x onerror=alert(1)>', ' dark', 'DARK'])(
        'shows Default for the stored value %j, which can never be a theme ID, and removes it',
        (value) => {
            window.localStorage.setItem(THEME_KEY, value);

            startReplayTheme(window);

            expect(root().getAttribute('data-theme')).toBe('default');
            expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
        },
    );

    it('shows Default for a stored value that could be a theme ID of another version, and keeps it', () => {
        window.localStorage.setItem(THEME_KEY, OTHER_ID);

        startReplayTheme(window);

        expect(root().getAttribute('data-theme')).toBe('default');
        expect(window.localStorage.getItem(THEME_KEY)).toBe(OTHER_ID);
    });

    it('ignores theme IDs given as options', () => {
        window.localStorage.setItem(THEME_KEY, OTHER_ID);

        startReplayTheme(window, { ids: [...THEME_IDS, OTHER_ID] });

        expect(root().getAttribute('data-theme')).toBe('default');
    });

    it('shows Default, without throwing, when storage is blocked', () => {
        const blocked = {
            document,
            CustomEvent: window.CustomEvent,
            get localStorage() { throw new Error('SecurityError'); },
        };

        expect(() => startReplayTheme(blocked)).not.toThrow();
        expect(root().getAttribute('data-theme')).toBe('default');
    });

    it('never throws', () => {
        expect(() => startReplayTheme({})).not.toThrow();
        expect(() => startReplayTheme(undefined)).not.toThrow();
    });
});

describe('the early theme script of the replay page', () => {
    const script = ui.replayThemeScript();

    it('applies the stored choice, and defines no globals', () => {
        window.localStorage.setItem(THEME_KEY, 'default');
        const before = new Set(Object.keys(window));

        // Indirect eval runs it in the global scope, as a <script> does.
        (0, eval)(script);

        expect(root().getAttribute('data-theme')).toBe('default');
        expect(root().getAttribute('data-theme-pref')).toBe('default');
        expect(Object.keys(window).filter((name) => !before.has(name))).toEqual([]);
    });

    it('leaves theme=default in the address and the stored choice as it is', () => {
        window.localStorage.setItem(THEME_KEY, 'default');
        window.history.replaceState(null, '', '/wayback/20150615120000/http://www.fccn.pt/?theme=default');

        (0, eval)(script);

        expect(address()).toBe('/wayback/20150615120000/http://www.fccn.pt/?theme=default');
        expect(window.localStorage.getItem(THEME_KEY)).toBe('default');
    });

    it('is src/ui/theme.js run with startReplayTheme, without comments or indentation, and cannot end its <script> element', () => {
        expect(script).toBe(ui.themeScript().replace(/\nstartTheme\(window\);\n\}\)\(\);$/, '\nstartReplayTheme(window);\n})();'));
        expect(script.endsWith('\nstartReplayTheme(window);\n})();')).toBe(true);
        expect(script.split('\n').filter((line) => /^\s|^\/\/|^\/\*/.test(line))).toEqual([]);
        expect(script).not.toMatch(/<\/script|<!--|<script/i);
    });

    it('is the same text on every call', () => {
        expect(ui.replayThemeScript()).toBe(script);
    });
});
