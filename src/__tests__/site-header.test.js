/** @jest-environment jsdom */
/* global window, document, navigator, localStorage, Storage, Element, KeyboardEvent, CustomEvent, DOMException */

'use strict';

// The site header: views/partials/site-header.ejs rendered as the webapp pages render it,
// with src/ui/header.js, and /ui/header.js, the file built from it.

const path = require('node:path');
const ejs = require('ejs');
const createI18n = require('i18n-node-yaml');
const icons = require('../ui/icons');
const initHeader = require('../ui/header');
const { buildHeader } = require('../ui');
const { THEME_IDS, THEME_KEY, THEME_EVENT, createThemeManager } = require('../ui/theme');

const ROOT = path.join(__dirname, '..', '..');
const VIEWS = path.join(ROOT, 'views');

let i18n;
beforeAll(async () => {
    i18n = createI18n({ translationFolder: path.join(ROOT, 'translations'), locales: ['pt_PT', 'en_GB'] });
    await i18n.ready;
});

const render = (locals = {}, locale = 'en_GB') => ejs.renderFile(path.join(VIEWS, 'partials', 'site-header.ejs'),
    { ...i18n.api(locale), icon: icons.svg, themeIds: THEME_IDS, ...locals }, { views: [VIEWS] });

async function page(locals, locale) {
    document.body.innerHTML = await render(locals, locale);
    return document.querySelector('.aru-site');
}

const $ = (selector) => document.querySelector(selector);
const texts = (selector) => [...document.querySelectorAll(selector)].map((el) => el.textContent.trim());

afterEach(() => {
    document.body.innerHTML = '';
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.themePref;
    localStorage.clear();
});

// The radios of the Aparência entry, and the value of the checked ones.
const radios = () => [...document.querySelectorAll('#aru-appearance-menu input')];
const checked = () => radios().filter((radio) => radio.checked).map((radio) => radio.value);
const radio = (value) => $(`#aru-appearance-menu input[value="${value}"]`);

describe('site-header.ejs', () => {
    it('renders the bar and the main menu in the page language', async () => {
        await page({}, 'pt_PT');

        expect($('.aru-menu-button').textContent).toBe('Menu');
        expect($('.aru-logo').getAttribute('href')).toBe('/?l=pt');
        expect(texts('#aru-main-menu > ul > li')).toEqual([
            'English', expect.stringMatching(/^Aparência/), 'Copiar link', expect.stringMatching(/^Páginas/), expect.stringMatching(/^Imagens/),
            'Arquive páginas', 'Sobre',
        ]);
        expect($('#menu-language a').getAttribute('href')).toBe('/switchlang?l=pt');
        expect($('#menu-pages-advanced-search a').getAttribute('href')).toBe('/page/advanced/search?l=pt');
        expect($('#aru-main-menu').getAttribute('aria-label')).toBe('Menu');
        expect($('#aru-main-menu .aru-close').getAttribute('aria-label')).toBe('Fechar');
        expect($('#menu-language a').dataset.track).toBe('ChangeLanguageToENClick');
    });

    it('has no options menu or capture unless asked', async () => {
        await page();

        expect($('.aru-options-button')).toBeNull();
        expect($('#aru-options-menu')).toBeNull();
        expect($('.aru-capture')).toBeNull();
        expect($('.aru-spacer')).not.toBeNull();
        expect($('.aru-header').classList).toContain('aru-header-centered');
    });

    it('includes the options menu partial and the capture', async () => {
        await page({ optionsMenu: 'site-header-export', capture: true });

        expect($('.aru-options-button').getAttribute('aria-controls')).toBe('aru-options-menu');
        expect(texts('#aru-options-menu li')).toEqual([
            'Export results (XLSX)', 'Export results (CSV)', 'Export results (ODS)', 'Export results (TXT)',
        ]);
        expect($('#options-export-csv').tagName).toBe('BUTTON');
        expect($('.aru-capture .aru-url')).not.toBeNull();
        expect($('.aru-header').classList).not.toContain('aru-header-centered');
    });

    it('leaves the URL and date of the capture empty for a script to fill in', async () => {
        await page({ capture: true });

        expect($('.aru-url').hasAttribute('href')).toBe(false);
        expect($('.aru-url').textContent).toBe('');
        expect($('.aru-date').textContent).toBe('');
    });

    it('shows the URL and date of the capture given to it', async () => {
        await page({ capture: { url: 'https://fccn.pt/?a=1&b="2"', date: '1 January 00h00, 2020' } });

        expect($('.aru-url').getAttribute('href')).toBe('https://fccn.pt/?a=1&b="2"');
        expect($('.aru-url').getAttribute('title')).toBe('https://fccn.pt/?a=1&b="2"');
        expect($('.aru-url').textContent).toBe('https://fccn.pt/?a=1&b="2"');
        expect($('.aru-date').textContent).toBe('1 January 00h00, 2020');
    });

    it('shows a capture without a date when none is given', async () => {
        await page({ capture: { url: 'https://fccn.pt/' } });

        expect($('.aru-url').textContent).toBe('https://fccn.pt/');
        expect($('.aru-date')).toBeNull();
    });

    it('has no link in a capture without a URL', async () => {
        await page({ capture: { url: '', date: '' } });

        expect($('.aru-url').hasAttribute('href')).toBe(false);
    });

    it.each([
        ['site-header-archivepagenow', ['Archiving...', 'Conclude']],
        ['site-header-complete-page', ['Completing...']],
    ])('puts the %s partial at the end of the bar', async (barEnd, items) => {
        await page({ capture: { url: 'https://fccn.pt/' }, barEnd });

        const end = [...document.querySelectorAll('.aru-capture ~ *')];
        expect(end.map((el) => el.textContent.trim())).toEqual(items);
    });

    it('renders an empty options menu for a script to fill in', async () => {
        await page({ optionsMenu: true });

        expect($('#aru-options-menu').children).toHaveLength(1);
        expect($('#aru-options-menu .aru-close')).not.toBeNull();
    });

    it.each([
        ['pt_PT', 'Aparência', ['Predefinido', 'Escuro', 'Sistema']],
        ['en_GB', 'Appearance', ['Default', 'Dark', 'System']],
    ])('renders the Aparência entry in %s as a collapsed radio group of the themes', async (locale, name, themes) => {
        await page({ themeIds: ['default', 'dark', 'system'] }, locale);
        const button = $('#menu-appearance > button');
        const group = $('#aru-appearance-menu');

        expect(button.textContent).toBe(name);
        expect(button.className).toBe('aru-submenu');
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(button.getAttribute('aria-controls')).toBe('aru-appearance-menu');
        expect(group.getAttribute('role')).toBe('radiogroup');
        expect(group.getAttribute('aria-labelledby')).toBe(button.id);
        expect(group.hidden).toBe(true);
        expect(texts('#aru-appearance-menu label')).toEqual(themes);
        expect(radios().map((input) => [input.type, input.name, input.value])).toEqual([
            ['radio', 'aru-theme', 'default'], ['radio', 'aru-theme', 'dark'], ['radio', 'aru-theme', 'system'],
        ]);
        expect(checked()).toEqual([]);
    });

    it('lists the themes of THEME_IDS, each with a name in PT and EN', async () => {
        for (const locale of ['pt_PT', 'en_GB']) {
            await page({}, locale);
            expect(radios().map((input) => input.value)).toEqual([...THEME_IDS]);
            texts('#aru-appearance-menu label').forEach((text) => expect(text).not.toMatch(/^$|menu\./));
        }
    });

    it('hides the icons from assistive technology', async () => {
        await page();

        const svgs = document.querySelectorAll('svg');
        expect(svgs.length).toBeGreaterThan(5);
        svgs.forEach((svg) => expect(svg.getAttribute('aria-hidden')).toBe('true'));
    });
});

describe('header.js', () => {
    it('opens and closes the menus with their buttons, the close buttons, the overlay and Escape', async () => {
        const root = await page({ optionsMenu: 'site-header-export' });
        initHeader(root);
        const menuButton = $('.aru-menu-button');
        const optionsButton = $('.aru-options-button');

        menuButton.click();
        expect($('#aru-main-menu').hidden).toBe(false);
        expect($('.aru-overlay').hidden).toBe(false);
        expect(menuButton.getAttribute('aria-expanded')).toBe('true');
        expect(document.activeElement).toBe($('#aru-main-menu .aru-close'));

        optionsButton.click();
        expect($('#aru-main-menu').hidden).toBe(true);
        expect($('#aru-options-menu').hidden).toBe(false);
        expect(menuButton.getAttribute('aria-expanded')).toBe('false');

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect($('#aru-options-menu').hidden).toBe(true);
        expect(document.activeElement).toBe(optionsButton);

        menuButton.click();
        $('.aru-overlay').click();
        expect($('#aru-main-menu').hidden).toBe(true);
        expect(document.activeElement).toBe(menuButton);

        menuButton.click();
        $('#aru-main-menu .aru-close').click();
        expect($('#aru-main-menu').hidden).toBe(true);

        menuButton.click();
        menuButton.click();
        expect($('#aru-main-menu').hidden).toBe(true);
        expect(document.activeElement).toBe(menuButton);
    });

    it('keeps the focus in the open menu, going round from its last entry to its first', async () => {
        const root = await page({ optionsMenu: 'site-header-export' });
        root.insertAdjacentHTML('beforebegin', '<a id="before" href="#">before</a>');
        root.insertAdjacentHTML('afterend', '<a id="after" href="#">after</a>');
        initHeader(root);
        $('.aru-menu-button').click();

        // Tab from the last entry (About) reaches the page after the menu.
        $('#after').focus();
        expect(document.activeElement).toBe($('#aru-main-menu .aru-close'));
        // Shift+Tab from the first entry reaches the bar or the page before the menu.
        $('.aru-menu-button').focus();
        expect(document.activeElement).toBe($('#menu-about a'));
        $('#before').focus();
        expect(document.activeElement).toBe($('#menu-about a'));

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(document.activeElement).toBe($('.aru-menu-button'));
        $('#after').focus();
        expect(document.activeElement).toBe($('#after'));
    });

    it('keeps the focus in the open menu when nothing focusable follows it on the page', async () => {
        const root = await page({ optionsMenu: 'site-header-export' });
        initHeader(root);
        const guard = $('.aru-focus-guard');
        expect(guard.hidden).toBe(true);
        expect(guard.tabIndex).toBe(0);
        expect(root.lastElementChild.previousElementSibling).toBe(guard);

        for (const button of ['.aru-menu-button', '.aru-options-button']) {
            $(button).click();
            expect(guard.hidden).toBe(false);
            // Tab from the menu's last entry.
            guard.focus();
            expect(document.activeElement).toBe($('.aru-menu:not([hidden]) .aru-close'));

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            expect(guard.hidden).toBe(true);
        }
    });

    it('works without an options menu', async () => {
        const root = await page();
        const header = initHeader(root);

        expect(header.optionsButton).toBeNull();
        $('.aru-menu-button').click();
        header.closeMenu({ restoreFocus: false });
        expect($('#aru-main-menu').hidden).toBe(true);
        expect(() => header.closeMenu()).not.toThrow();
    });

    it('expands the Pages and Images entries', async () => {
        initHeader(await page());
        const pages = $('#menu-pages > button');

        pages.click();
        expect($('#aru-pages-menu').hidden).toBe(false);
        expect(pages.getAttribute('aria-expanded')).toBe('true');
        expect($('#aru-images-menu').hidden).toBe(true);
        pages.click();
        expect($('#aru-pages-menu').hidden).toBe(true);
    });

    describe('the Aparência entry', () => {
        const IDS = Object.freeze(['default', 'dark', 'system']);
        const themes = () => createThemeManager(window, { ids: IDS });
        const appearancePage = async (locals) => page({ themeIds: IDS, ...locals });

        it('expands like the Pages and Images entries', async () => {
            initHeader(await appearancePage(), { themes: themes() });
            const button = $('#menu-appearance > button');

            button.click();
            expect($('#aru-appearance-menu').hidden).toBe(false);
            expect(button.getAttribute('aria-expanded')).toBe('true');
            button.click();
            expect($('#aru-appearance-menu').hidden).toBe(true);
        });

        it('checks the choice the page shows', async () => {
            localStorage.setItem(THEME_KEY, 'system');
            document.documentElement.dataset.themePref = 'dark';
            initHeader(await appearancePage(), { themes: themes() });

            expect(checked()).toEqual(['dark']);
        });

        it.each([
            ['no choice on the page', undefined],
            ['a choice that is not one of its themes', '"><img src=x onerror=alert(1)>'],
        ])('checks the stored choice when there is %s', async (_case, shown) => {
            localStorage.setItem(THEME_KEY, 'system');
            if (shown !== undefined) document.documentElement.dataset.themePref = shown;
            initHeader(await appearancePage(), { themes: themes() });

            expect(checked()).toEqual(['system']);
            expect(document.querySelector('img[src="x"]')).toBeNull();
        });

        it('checks Default when nothing is stored', async () => {
            initHeader(await appearancePage(), { themes: themes() });

            expect(checked()).toEqual(['default']);
        });

        it('applies and stores a theme as soon as it is chosen, and goes back to Default', async () => {
            initHeader(await appearancePage(), { themes: themes() });
            const root = document.documentElement;

            radio('dark').click();
            expect(root.dataset).toMatchObject({ theme: 'dark', themePref: 'dark' });
            expect(localStorage.getItem(THEME_KEY)).toBe('dark');
            expect(checked()).toEqual(['dark']);

            radio('default').click();
            expect(root.dataset).toMatchObject({ theme: 'default', themePref: 'default' });
            expect(localStorage.getItem(THEME_KEY)).toBe('default');
            expect(checked()).toEqual(['default']);
        });

        it('follows a choice made by another copy of the theme manager', async () => {
            initHeader(await appearancePage(), { themes: themes() });

            themes().set('system');
            expect(checked()).toEqual(['system']);
            themes().reset();
            expect(checked()).toEqual(['default']);
        });

        it('reads the choice from the page, not from the event', async () => {
            initHeader(await appearancePage(), { themes: themes() });
            radio('dark').click();

            document.documentElement.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { preference: 'system', theme: 'system' } }));
            expect(checked()).toEqual(['dark']);
        });

        it('changes nothing for a radio that is not one of the theme manager\'s themes', async () => {
            initHeader(await appearancePage({ themeIds: [...IDS, 'retro-1995'] }), { themes: themes() });
            radio('dark').click();

            radio('retro-1995').click();
            expect(document.documentElement.dataset).toMatchObject({ theme: 'dark', themePref: 'dark' });
            expect(localStorage.getItem(THEME_KEY)).toBe('dark');
            expect(checked()).toEqual(['dark']);
        });

        it('applies a theme to the page when storage is blocked, and keeps it checked', async () => {
            const blocked = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
            jest.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
            jest.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
            try {
                initHeader(await appearancePage(), { themes: themes() });
                expect(checked()).toEqual(['default']);

                radio('dark').click();
                expect(document.documentElement.dataset.theme).toBe('dark');
                expect(checked()).toEqual(['dark']);
            } finally {
                jest.restoreAllMocks();
            }
        });

        it('is hidden without a theme manager', async () => {
            initHeader(await appearancePage());

            expect($('#menu-appearance').hidden).toBe(true);
            expect(checked()).toEqual([]);
        });
    });

    describe('copy link', () => {
        let writeText;

        beforeEach(() => {
            jest.useFakeTimers();
            writeText = jest.fn(() => Promise.resolve());
            Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        });

        afterEach(() => {
            jest.useRealTimers();
            delete navigator.clipboard;
        });

        const flush = async () => {
            await Promise.resolve();
            await Promise.resolve();
        };

        it('copies the page address and says so for 3 seconds', async () => {
            initHeader(await page());

            $('.aru-copy-link').click();
            await flush();

            expect(writeText).toHaveBeenCalledWith(window.location.href);
            expect($('.aru-toast').textContent).toBe('Link copied');
            jest.advanceTimersByTime(3000);
            expect($('.aru-toast').textContent).toBe('');
        });

        it('copies the link it is given', async () => {
            initHeader(await page(), { copyLink: () => 'https://arquivo.pt/wayback/2015/http://example.com/' });

            $('.aru-copy-link').click();
            await flush();

            expect(writeText).toHaveBeenCalledWith('https://arquivo.pt/wayback/2015/http://example.com/');
        });

        it('says nothing when the copy fails', async () => {
            writeText.mockImplementation(() => Promise.reject(new Error('denied')));
            initHeader(await page());

            $('.aru-copy-link').click();
            await flush();

            expect($('.aru-toast').textContent).toBe('');
        });
    });
});

describe('/ui/header.js', () => {
    let files;

    beforeAll(async () => {
        files = await buildHeader();
    });

    it('runs the header of the page, and defines no globals', async () => {
        await page({ optionsMenu: 'site-header-export' });
        const before = new Set(Object.keys(window));

        // Indirect eval runs it in the global scope, as a <script> does.
        (0, eval)(files.js);
        $('.aru-menu-button').click();

        expect($('#aru-main-menu').hidden).toBe(false);
        // Elements with an id are window properties too.
        expect(Object.keys(window).filter((name) => !before.has(name) && !(window[name] instanceof Element))).toEqual([]);
    });

    it('waits for the page when it runs while the page is parsed', async () => {
        await page();
        Object.defineProperty(document, 'readyState', { configurable: true, get: () => 'loading' });
        try {
            (0, eval)(files.js);
            $('.aru-menu-button').click();
            expect($('#aru-main-menu').hidden).toBe(true);
        } finally {
            delete document.readyState;
        }

        document.dispatchEvent(new Event('DOMContentLoaded'));
        $('.aru-menu-button').click();
        expect($('#aru-main-menu').hidden).toBe(false);
    });

    it('gives the Aparência entry a theme manager with the theme IDs', async () => {
        await page({ themeIds: [...THEME_IDS, 'no-such-theme'] });

        (0, eval)(files.js);
        expect($('#menu-appearance').hidden).toBe(false);
        expect(checked()).toEqual(['default']);

        radio('no-such-theme').click();
        expect(checked()).toEqual(['default']);
        expect(localStorage.getItem(THEME_KEY)).toBeNull();
    });

    it('states the icons license and leaves out comments and indentation', () => {
        expect(files.js).toMatch(/^\/\*! Arquivo\.pt site header\. Icons: Font Awesome Free .* CC BY 4\.0\) \*\//);
        expect(files.js.split('\n').slice(1).filter((line) => /^\s|^\/\/|^\/\*/.test(line))).toEqual([]);
        expect(files.css.split('\n').filter((line) => /^\s|^\/\*/.test(line))).toEqual([]);
    });
});
