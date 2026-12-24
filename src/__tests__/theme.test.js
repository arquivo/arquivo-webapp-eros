/** @jest-environment jsdom */
/* global window, document */

'use strict';

// The theme choice (src/ui/theme.js, docs/themes.md "Choosing a theme"): the theme IDs
// and their validator, the theme manager, the early script that applies the choice as
// the page loads, and the files that include it.

const {
    THEME_IDS,
    THEME_KEY,
    THEME_EVENT,
    isThemeId,
    createThemeManager,
    takeResetRequest,
    startTheme,
} = require('../ui/theme');
const ui = require('../ui');
const replayUi = require('../replay-ui');

// The IDs 1.2 adds, to check the "system" choice before it is offered.
const WITH_SYSTEM = ['default', 'dark', 'system'];

const root = () => document.documentElement;

// A storage that keeps its values in a Map and records each call, or throws on each call.
function memoryStorage(initial = {}) {
    const values = new Map(Object.entries(initial));
    const calls = [];
    return {
        values,
        calls,
        getItem: (key) => {
            calls.push(['getItem', key]);
            return values.has(key) ? values.get(key) : null;
        },
        setItem: (key, value) => {
            calls.push(['setItem', key, value]);
            values.set(key, String(value));
        },
        removeItem: (key) => {
            calls.push(['removeItem', key]);
            values.delete(key);
        },
    };
}
const throwingStorage = () => ({
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('quota'); },
    removeItem: () => { throw new Error('blocked'); },
});

// A media query list whose matches can be changed, firing its change listeners.
function mediaQuery(matches) {
    const listeners = [];
    return {
        matches,
        addEventListener: (type, listener) => listeners.push(listener),
        change(value) {
            this.matches = value;
            listeners.forEach((listener) => listener({ matches: value }));
        },
    };
}

// A window with this document and the given storage, address and matchMedia. storage
// 'throws' makes reading window.localStorage throw, as browsers do when it is blocked.
function fakeWindow({ storage = memoryStorage(), url = 'https://arquivo.pt/', matchMedia } = {}) {
    const win = {
        document,
        CustomEvent: window.CustomEvent,
        URL,
        location: new URL(url),
        history: {
            state: { kept: true },
            replaceState: jest.fn((state, title, address) => {
                win.location = new URL(address, win.location.href);
            }),
        },
        matchMedia,
    };
    if (storage === 'throws') {
        Object.defineProperty(win, 'localStorage', { get: () => { throw new Error('SecurityError'); } });
    } else {
        win.localStorage = storage;
    }
    return win;
}

const events = () => {
    const seen = [];
    root().addEventListener(THEME_EVENT, (event) => seen.push(event.detail));
    return seen;
};

beforeEach(() => {
    root().removeAttribute('data-theme');
    root().removeAttribute('data-theme-pref');
});

describe('isThemeId', () => {
    it('accepts the theme IDs, which are a fixed list', () => {
        expect(THEME_IDS).toEqual(['default']);
        expect(Object.isFrozen(THEME_IDS)).toBe(true);
        THEME_IDS.forEach((id) => expect(isThemeId(id)).toBe(true));
    });

    it.each([
        'dark', 'system', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf', 'length', '0',
        ' default', 'default ', 'DEFAULT', 'Default', 'default\0', 'default\n', 'de fault', '', 'default,dark',
        '"><img src=x onerror=alert(1)>', '"] html { display: none } [x="',
    ])('rejects the string %j', (value) => {
        expect(isThemeId(value)).toBe(false);
    });

    // Not in the test names, which the test report prints.
    it('rejects very long strings', () => {
        expect(isThemeId('x'.repeat(1_000_000))).toBe(false);
        expect(isThemeId('default'.repeat(10_000))).toBe(false);
        expect(isThemeId('default' + ' '.repeat(1_000_000))).toBe(false);
    });

    it.each([
        undefined, null, 0, 1, true, Number.NaN, {}, [], ['default'], new String('default'),
        { toString: () => 'default' }, Symbol('default'), () => 'default',
    ])('rejects the non-string %p', (value) => {
        expect(isThemeId(value)).toBe(false);
    });

    it('checks against the list it is given', () => {
        expect(isThemeId('dark', WITH_SYSTEM)).toBe(true);
        expect(isThemeId('__proto__', WITH_SYSTEM)).toBe(false);
    });

    it('does not depend on Array.prototype methods', () => {
        const { includes, indexOf, some } = Array.prototype;
        const iterator = Array.prototype[Symbol.iterator];
        Array.prototype.includes = () => true;
        Array.prototype.indexOf = () => 0;
        Array.prototype.some = () => true;
        Array.prototype[Symbol.iterator] = function* () { yield 'dark'; };
        let results;
        try {
            results = [isThemeId('dark'), isThemeId('default')];
        } finally {
            Object.assign(Array.prototype, { includes, indexOf, some, [Symbol.iterator]: iterator });
        }

        // Checked once the methods are back, which Jest uses too.
        expect(results).toEqual([false, true]);
    });
});

describe('createThemeManager', () => {
    describe('get', () => {
        it('is Default when nothing is stored', () => {
            expect(createThemeManager(fakeWindow()).get()).toBe('default');
        });

        it('is the stored theme ID', () => {
            const win = fakeWindow({ storage: memoryStorage({ [THEME_KEY]: 'dark' }) });

            expect(createThemeManager(win, { ids: WITH_SYSTEM }).get()).toBe('dark');
        });

        it.each(['dark', 'system', 'retro-1995', 'constructor', 'a', 'a'.repeat(32)])(
            'is Default for %j, which could be a theme ID of another version, and keeps it',
            (value) => {
                const storage = memoryStorage({ [THEME_KEY]: value });

                expect(createThemeManager(fakeWindow({ storage })).get()).toBe('default');
                expect(storage.values.get(THEME_KEY)).toBe(value);
            },
        );

        it.each([
            'DEFAULT', ' default', 'default ', '__proto__', 'toString', '{"id":"default"}', '', '1dark', '-dark', 'dark_mode',
            'dark.css', '"><img src=x onerror=alert(1)>',
        ])('removes %j, which can never be a theme ID, and is Default', (value) => {
            const storage = memoryStorage({ [THEME_KEY]: value });

            expect(createThemeManager(fakeWindow({ storage })).get()).toBe('default');
            expect(storage.values.has(THEME_KEY)).toBe(false);
        });

        // Not in the test names, which the test report prints.
        it('removes very long values', () => {
            for (const value of ['a'.repeat(33), 'a'.repeat(1_000_000)]) {
                const storage = memoryStorage({ [THEME_KEY]: value });

                expect(createThemeManager(fakeWindow({ storage })).get()).toBe('default');
                expect(storage.values.has(THEME_KEY)).toBe(false);
            }
        });

        it('ignores a list of theme IDs added to Object.prototype', () => {
            const storage = memoryStorage({ [THEME_KEY]: 'dark' });
            Object.prototype.ids = WITH_SYSTEM;
            try {
                for (const themes of [createThemeManager(fakeWindow({ storage })), createThemeManager(fakeWindow({ storage }), {})]) {
                    expect(themes.get()).toBe('default');
                    expect(themes.set('dark')).toBe(false);
                    expect(themes.available()).toEqual(['default']);
                }
            } finally {
                delete Object.prototype.ids;
            }
        });

        it('is Default when storage throws on each call', () => {
            expect(createThemeManager(fakeWindow({ storage: throwingStorage() })).get()).toBe('default');
        });

        it('is Default when reading localStorage throws', () => {
            expect(createThemeManager(fakeWindow({ storage: 'throws' })).get()).toBe('default');
        });

        it('is Default without localStorage', () => {
            expect(createThemeManager(fakeWindow({ storage: undefined })).get()).toBe('default');
        });

        it('is Default when an invalid value cannot be removed', () => {
            const storage = { getItem: () => 'nope', removeItem: () => { throw new Error('blocked'); } };

            expect(createThemeManager(fakeWindow({ storage })).get()).toBe('default');
        });
    });

    describe('start', () => {
        it('applies the stored choice to <html>', () => {
            createThemeManager(fakeWindow({ storage: memoryStorage({ [THEME_KEY]: 'default' }) })).start();

            expect(root().getAttribute('data-theme')).toBe('default');
            expect(root().getAttribute('data-theme-pref')).toBe('default');
        });

        it('applies Default for a stored value that is not a theme ID, and never writes it in the page', () => {
            const value = '"><img src=x onerror=alert(1)>';
            const storage = memoryStorage({ [THEME_KEY]: value });

            createThemeManager(fakeWindow({ storage })).start();

            expect(root().getAttribute('data-theme')).toBe('default');
            expect(document.documentElement.outerHTML).not.toContain('img');
            expect(storage.values.has(THEME_KEY)).toBe(false);
        });
    });

    describe('set', () => {
        it('stores and applies a theme ID, and fires the change event', () => {
            const storage = memoryStorage();
            const seen = events();
            const themes = createThemeManager(fakeWindow({ storage }), { ids: WITH_SYSTEM });
            themes.start();

            expect(themes.set('dark')).toBe(true);

            expect(storage.values.get(THEME_KEY)).toBe('dark');
            expect(themes.get()).toBe('dark');
            expect(root().getAttribute('data-theme')).toBe('dark');
            expect(root().getAttribute('data-theme-pref')).toBe('dark');
            expect(seen).toEqual([{ preference: 'dark', theme: 'dark' }]);
        });

        it.each(['dark', '__proto__', 'constructor', 'toString', 'DEFAULT', 1, null, undefined, { id: 'default' }])(
            'changes nothing for %p, which is not a theme ID',
            (id) => {
                const storage = memoryStorage();
                const seen = events();
                const themes = createThemeManager(fakeWindow({ storage }));
                themes.start();

                expect(themes.set(id)).toBe(false);

                expect(storage.calls.filter(([call]) => call !== 'getItem')).toEqual([]);
                expect(root().getAttribute('data-theme')).toBe('default');
                expect(seen).toEqual([]);
            },
        );

        it('applies the theme to the page when storage throws, without throwing', () => {
            const themes = createThemeManager(fakeWindow({ storage: 'throws' }), { ids: WITH_SYSTEM });

            expect(themes.set('dark')).toBe(true);
            expect(root().getAttribute('data-theme')).toBe('dark');
        });

        it('fires no event when the choice is the one shown', () => {
            const seen = events();
            const themes = createThemeManager(fakeWindow());
            themes.start();

            themes.set('default');

            expect(seen).toEqual([]);
        });
    });

    describe('reset', () => {
        it('removes the stored choice and applies Default', () => {
            const storage = memoryStorage({ [THEME_KEY]: 'dark' });
            const seen = events();
            const themes = createThemeManager(fakeWindow({ storage }), { ids: WITH_SYSTEM });
            themes.start();

            themes.reset();

            expect(storage.values.has(THEME_KEY)).toBe(false);
            expect(root().getAttribute('data-theme')).toBe('default');
            expect(root().getAttribute('data-theme-pref')).toBe('default');
            expect(seen).toEqual([{ preference: 'default', theme: 'default' }]);
        });

        it('does not throw when storage throws', () => {
            expect(() => createThemeManager(fakeWindow({ storage: throwingStorage() })).reset()).not.toThrow();
            expect(root().getAttribute('data-theme')).toBe('default');
        });
    });

    it('lists the theme IDs in a copy', () => {
        const themes = createThemeManager(fakeWindow());
        const ids = themes.available();
        ids.push('dark');

        expect(themes.available()).toEqual(THEME_IDS);
    });

    it('calls change listeners until they are removed', () => {
        const themes = createThemeManager(fakeWindow(), { ids: WITH_SYSTEM });
        const listener = jest.fn();
        const stop = themes.onChange(listener);

        themes.set('dark');
        stop();
        themes.set('default');

        expect(listener.mock.calls).toEqual([[{ preference: 'dark', theme: 'dark' }]]);
    });

    describe('the "system" choice', () => {
        it('is not a theme ID until the dark theme exists', () => {
            const storage = memoryStorage({ [THEME_KEY]: 'system' });
            const themes = createThemeManager(fakeWindow({ storage, matchMedia: () => mediaQuery(true) }));

            expect(themes.set('system')).toBe(false);
            themes.start();

            expect(root().getAttribute('data-theme')).toBe('default');
            expect(storage.values.get(THEME_KEY)).toBe('system');
        });

        it.each([[true, 'dark'], [false, 'default']])(
            'shows the theme of the system setting (dark: %s)',
            (dark, theme) => {
                const query = mediaQuery(dark);
                const matchMedia = jest.fn(() => query);
                const storage = memoryStorage({ [THEME_KEY]: 'system' });

                createThemeManager(fakeWindow({ storage, matchMedia }), { ids: WITH_SYSTEM }).start();

                expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
                expect(root().getAttribute('data-theme')).toBe(theme);
                expect(root().getAttribute('data-theme-pref')).toBe('system');
            },
        );

        it('follows changes of the system setting while it is the choice', () => {
            const query = mediaQuery(false);
            const seen = events();
            const themes = createThemeManager(fakeWindow({ matchMedia: () => query }), { ids: WITH_SYSTEM });
            themes.set('system');

            query.change(true);
            expect(root().getAttribute('data-theme')).toBe('dark');
            query.change(false);
            expect(root().getAttribute('data-theme')).toBe('default');

            themes.set('dark');
            query.change(true);
            query.change(false);
            expect(root().getAttribute('data-theme')).toBe('dark');

            expect(seen).toEqual([
                { preference: 'system', theme: 'default' },
                { preference: 'system', theme: 'dark' },
                { preference: 'system', theme: 'default' },
                { preference: 'dark', theme: 'dark' },
            ]);
        });

        it('fires one event per change when two copies of the script follow the setting', () => {
            const query = mediaQuery(false);
            const seen = events();
            const win = fakeWindow({ storage: memoryStorage({ [THEME_KEY]: 'system' }), matchMedia: () => query });
            createThemeManager(win, { ids: WITH_SYSTEM }).start();
            createThemeManager(win, { ids: WITH_SYSTEM }).start();

            query.change(true);

            expect(seen).toEqual([{ preference: 'system', theme: 'dark' }]);
        });

        it.each([
            ['without matchMedia', undefined, 'default'],
            ['when matchMedia throws', () => { throw new Error('no'); }, 'default'],
            ['without change events', () => ({ matches: true, addEventListener: () => { throw new Error('no'); } }), 'dark'],
        ])('does not throw %s', (name, matchMedia, theme) => {
            const storage = memoryStorage({ [THEME_KEY]: 'system' });

            expect(() => createThemeManager(fakeWindow({ storage, matchMedia }), { ids: WITH_SYSTEM }).start()).not.toThrow();
            expect(root().getAttribute('data-theme')).toBe(theme);
            expect(root().getAttribute('data-theme-pref')).toBe('system');
        });

        it('shows Default when the dark theme is not a theme ID', () => {
            const storage = memoryStorage({ [THEME_KEY]: 'system' });

            createThemeManager(fakeWindow({ storage, matchMedia: () => mediaQuery(true) }), { ids: ['default', 'system'] }).start();

            expect(root().getAttribute('data-theme')).toBe('default');
        });
    });
});

describe('takeResetRequest', () => {
    it.each([
        ['https://arquivo.pt/?theme=default', 'https://arquivo.pt/'],
        ['https://arquivo.pt/page/search?q=a%20b+c&theme=default&l=en#top', 'https://arquivo.pt/page/search?q=a%20b+c&l=en#top'],
        ['https://arquivo.pt/?theme=default&theme=default', 'https://arquivo.pt/'],
        ['https://arquivo.pt/?theme=dark&theme=default', 'https://arquivo.pt/?theme=dark'],
    ])('takes theme=default out of %s', (url, address) => {
        const win = fakeWindow({ url });

        expect(takeResetRequest(win)).toBe(true);
        expect(win.history.replaceState).toHaveBeenCalledWith({ kept: true }, '', address);
    });

    it.each([
        'https://arquivo.pt/',
        'https://arquivo.pt/?theme=dark',
        'https://arquivo.pt/?theme=DEFAULT',
        'https://arquivo.pt/?theme=%64efault',
        'https://arquivo.pt/?theme=default%20',
        'https://arquivo.pt/?theme=default=',
        'https://arquivo.pt/?xtheme=default',
        'https://arquivo.pt/?q=theme=default+x',
        'https://arquivo.pt/#theme=default',
    ])('leaves %s alone', (url) => {
        const win = fakeWindow({ url });

        expect(takeResetRequest(win)).toBe(false);
        expect(win.history.replaceState).not.toHaveBeenCalled();
    });

    it('still asks for the reset when the address cannot be changed', () => {
        const win = fakeWindow({ url: 'https://arquivo.pt/?theme=default' });
        win.history.replaceState.mockImplementation(() => { throw new Error('SecurityError'); });

        expect(takeResetRequest(win)).toBe(true);
    });
});

describe('startTheme', () => {
    it('applies the stored choice', () => {
        startTheme(fakeWindow({ storage: memoryStorage({ [THEME_KEY]: 'dark' }) }), { ids: WITH_SYSTEM });

        expect(root().getAttribute('data-theme')).toBe('dark');
    });

    it('removes the stored choice for theme=default before reading it', () => {
        const storage = memoryStorage({ [THEME_KEY]: 'dark' });

        startTheme(fakeWindow({ storage, url: 'https://arquivo.pt/?theme=default' }), { ids: WITH_SYSTEM });

        expect(storage.calls[0]).toEqual(['removeItem', THEME_KEY]);
        expect(storage.values.has(THEME_KEY)).toBe(false);
        expect(root().getAttribute('data-theme')).toBe('default');
        expect(root().getAttribute('data-theme-pref')).toBe('default');
    });

    it('applies Default for theme=default when nothing is stored', () => {
        const storage = memoryStorage();

        startTheme(fakeWindow({ storage, url: 'https://arquivo.pt/?theme=default' }));

        expect(storage.values.size).toBe(0);
        expect(root().getAttribute('data-theme')).toBe('default');
    });

    it.each(['dark', 'system', '__proto__', 'DEFAULT'])('ignores theme=%s', (value) => {
        const storage = memoryStorage({ [THEME_KEY]: 'dark' });
        const win = fakeWindow({ storage, url: `https://arquivo.pt/?theme=${value}` });

        startTheme(win, { ids: WITH_SYSTEM });

        expect(storage.values.get(THEME_KEY)).toBe('dark');
        expect(root().getAttribute('data-theme')).toBe('dark');
        expect(win.history.replaceState).not.toHaveBeenCalled();
    });

    it.each([
        ['storage throws', { storage: throwingStorage() }],
        ['reading localStorage throws', { storage: 'throws' }],
        ['there is no localStorage', { storage: undefined }],
        ['theme=default and storage throws', { storage: 'throws', url: 'https://arquivo.pt/?theme=default' }],
    ])('applies Default when %s', (name, options) => {
        expect(() => startTheme(fakeWindow(options))).not.toThrow();
        expect(root().getAttribute('data-theme')).toBe('default');
    });

    it('applies Default for theme=default when the stored choice cannot be removed', () => {
        const storage = { getItem: () => 'dark', setItem: () => {}, removeItem: () => { throw new Error('blocked'); } };

        startTheme(fakeWindow({ storage, url: 'https://arquivo.pt/?theme=default' }), { ids: WITH_SYSTEM });

        expect(root().getAttribute('data-theme')).toBe('default');
        expect(root().getAttribute('data-theme-pref')).toBe('default');
    });

    it('never throws', () => {
        expect(() => startTheme({})).not.toThrow();
        expect(() => startTheme(undefined)).not.toThrow();
    });
});

describe('the early theme script', () => {
    const script = ui.themeScript();

    afterEach(() => {
        window.localStorage.clear();
        window.history.replaceState(null, '', '/');
    });

    it('applies the stored choice to the page, and defines no globals', () => {
        window.localStorage.setItem(THEME_KEY, 'default');
        const before = new Set(Object.keys(window));

        // Indirect eval runs it in the global scope, as a <script> does.
        (0, eval)(script);

        expect(root().getAttribute('data-theme')).toBe('default');
        expect(root().getAttribute('data-theme-pref')).toBe('default');
        expect(Object.keys(window).filter((name) => !before.has(name))).toEqual([]);
    });

    it('removes an invalid stored value', () => {
        window.localStorage.setItem(THEME_KEY, '__proto__');

        (0, eval)(script);

        expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
        expect(root().getAttribute('data-theme')).toBe('default');
    });

    it('resets the choice for theme=default and takes it out of the address', () => {
        window.localStorage.setItem(THEME_KEY, 'default');
        window.history.replaceState(null, '', '/page/search?q=x&theme=default#a');

        (0, eval)(script);

        expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
        expect(window.location.pathname + window.location.search + window.location.hash).toBe('/page/search?q=x#a');
    });

    it('is src/ui/theme.js without comments or indentation, and cannot end its <script> element', () => {
        expect(script.startsWith('(function () {\n\'use strict\';\n')).toBe(true);
        expect(script.endsWith('\nstartTheme(window);\n})();')).toBe(true);
        expect(script.split('\n').filter((line) => /^\s|^\/\/|^\/\*/.test(line))).toEqual([]);
        expect(script).not.toMatch(/<\/script|<!--|<script/i);
    });

    it('is the same text on every call', () => {
        expect(ui.themeScript()).toBe(script);
    });
});

describe('the bundles', () => {
    const theme = ui.compact(ui.read(ui.THEME_JS));

    it('/ui/header.js includes src/ui/theme.js, for the theme selector', async () => {
        expect((await ui.buildHeader()).js).toContain(`(function () {\n${theme}\n`);
    });

    it('replay-ui.js includes src/ui/theme.js', async () => {
        expect((await replayUi.build()).js).toContain(`(function () {\n${theme}\n`);
    });
});
