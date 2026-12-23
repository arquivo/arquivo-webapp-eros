/** @jest-environment jsdom */
/* global window, document, navigator, Element, KeyboardEvent */

'use strict';

// The site header: views/partials/site-header.ejs rendered as the webapp pages render it,
// with src/ui/header.js, and /ui/header.js, the file built from it.

const path = require('node:path');
const ejs = require('ejs');
const createI18n = require('i18n-node-yaml');
const icons = require('../ui/icons');
const initHeader = require('../ui/header');
const { buildHeader } = require('../ui');

const ROOT = path.join(__dirname, '..', '..');
const VIEWS = path.join(ROOT, 'views');

let i18n;
beforeAll(async () => {
    i18n = createI18n({ translationFolder: path.join(ROOT, 'translations'), locales: ['pt_PT', 'en_GB'] });
    await i18n.ready;
});

const render = (locals = {}, locale = 'en_GB') => ejs.renderFile(path.join(VIEWS, 'partials', 'site-header.ejs'),
    { ...i18n.api(locale), icon: icons.svg, ...locals }, { views: [VIEWS] });

async function page(locals, locale) {
    document.body.innerHTML = await render(locals, locale);
    return document.querySelector('.aru-site');
}

const $ = (selector) => document.querySelector(selector);
const texts = (selector) => [...document.querySelectorAll(selector)].map((el) => el.textContent.trim());

afterEach(() => {
    document.body.innerHTML = '';
});

describe('site-header.ejs', () => {
    it('renders the bar and the main menu in the page language', async () => {
        await page({}, 'pt_PT');

        expect($('.aru-menu-button').textContent).toBe('Menu');
        expect($('.aru-logo').getAttribute('href')).toBe('/?l=pt');
        expect(texts('#aru-main-menu > ul > li')).toEqual([
            'English', 'Copiar link', expect.stringMatching(/^Páginas/), expect.stringMatching(/^Imagens/),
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

    it('states the icons license and leaves out comments and indentation', () => {
        expect(files.js).toMatch(/^\/\*! Arquivo\.pt site header\. Icons: Font Awesome Free .* CC BY 4\.0\) \*\//);
        expect(files.js.split('\n').slice(1).filter((line) => /^\s|^\/\/|^\/\*/.test(line))).toEqual([]);
        expect(files.css.split('\n').filter((line) => /^\s|^\/\*/.test(line))).toEqual([]);
    });
});
