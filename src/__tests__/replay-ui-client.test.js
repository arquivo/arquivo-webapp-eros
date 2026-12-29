/** @jest-environment jsdom */
/* global window, document, navigator, Element, HTMLDialogElement, KeyboardEvent, MessageEvent, MouseEvent, FormData, Storage */

'use strict';

// The replay UI client (src/replay-ui/client.js), with the strings and icons it is
// published with, around a replay iframe in jsdom; and replay-ui.js, the file built
// from it.

const createReplayUI = require('../replay-ui/client');
const initHeader = require('../ui/header');
const { THEME_IDS, THEME_KEY, createThemeManager } = require('../ui/theme');
const { loadData, build } = require('../replay-ui');

const PYWB = 'https://pywb.example.org';
const URL_SHOWN = 'http://www.fccn.pt/';
const TIMESTAMP = '19961013145650';
const WEBAPP = 'http://localhost';

// The versions list as /partials/replay-nav renders it (views/partials/replay-nav.ejs).
const versionsPartial = (url, timestamps) => `<section style="height: calc(100vh - 146px); overflow-y: auto;">
  <h4>Versions</h4>
  <ul class="replay-accordion show">
    <li id="replay-table"><form action="/url/search"><button type="submit">Table</button></form></li>
    <li id="replay-calendar"><form action="/url/search"><button type="submit">Calendar</button></form></li>
    <li id="replay-list"><form action="/replay-list-results"><button type="submit">List</button></form></li>
    <li><a href="javascript:void(0)" class="accordion-header accordion-replay-left-menu-year">1996</a>
      <ul class="replay-accordion" style="display: none;">
        <li><a href="javascript:void(0)" class="accordion-header accordion-replay-left-menu-month">Outubro</a>
          <ul class="replay-accordion" style="display: none;">
            ${timestamps.map((ts) => `<li class="menu-pages-replay-date-hour"><a href="/wayback/${ts}/${url}" replay-url="${url}" replay-timestamp="${ts}">${ts}</a></li>`).join('')}
          </ul></li>
      </ul></li>
  </ul></section>`;

const detailsPartial = `<section id="technical-details" class="modal"><h3>Page details</h3>
  <button class="close cancel"></button>
  <ul>
    <li><strong>Technical details:</strong><a href="https://github.com/arquivo/pwa-technologies/wiki">(field description)</a></li>
    <li class="technical-details-row" data-key="mimeType"><strong>mimeType:</strong>text/html</li>
  </ul></section>`;

let data;
let ui;
let iframe;

beforeAll(async () => {
    data = await loadData();
    // jsdom has <dialog> but not its modal methods.
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () {
        this.open = false;
        this.dispatchEvent(new Event('close'));
    };
});

beforeEach(() => {
    document.documentElement.className = '';
    document.documentElement.removeAttribute('style');
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-pref');
    window.localStorage.clear();
    document.title = 'Arquivo.pt';
    document.body.innerHTML = `<div id="replay-ui"><header>Plain header</header></div>
        <iframe id="replay_iframe" src="${PYWB}/noFrame/replay/${TIMESTAMP}/${URL_SHOWN}"></iframe>`;
    iframe = document.getElementById('replay_iframe');
    document.cookie.split('; ').forEach((cookie) => {
        document.cookie = cookie.split('=')[0] + '=; max-age=0; path=/';
    });
    window.dataLayer = [];
    global.fetch = jest.fn((url) => Promise.resolve({
        ok: true,
        text: () => Promise.resolve(url.includes('/partials/replay-nav')
            ? versionsPartial(new URL(url).searchParams.get('url'), [TIMESTAMP, '19961013171554'])
            : detailsPartial),
    }));
    window.open = jest.fn();
    window.print = jest.fn();
    ui = createReplayUI(data, initHeader, createThemeManager);
});

const flush = () => new Promise((resolve) => setTimeout(resolve));
const init = (options = {}) => ui.init({
    container: '#replay-ui', iframe: '#replay_iframe', url: URL_SHOWN, timestamp: TIMESTAMP, ...options,
});
const $ = (selector) => document.querySelector(selector);
const byText = (selector, text) => [...document.querySelectorAll(selector)].find((el) => el.textContent.trim() === text);
const fetchedUrls = () => global.fetch.mock.calls.map(([url]) => new URL(url));
const events = (event) => window.dataLayer.filter((entry) => entry.event === event);
const post = (message, { origin = PYWB, source = iframe.contentWindow } = {}) => {
    window.dispatchEvent(new MessageEvent('message', { data: message, origin, source }));
};

describe('rendering', () => {
    it('replaces the plain header with the header, the menus and the dialogs', () => {
        init({ language: 'en' });

        expect(document.body.textContent).not.toContain('Plain header');
        expect(document.documentElement.classList.contains('aru')).toBe(true);
        expect(iframe.classList.contains('aru-frame')).toBe(true);
        expect($('.aru-url').textContent).toBe('fccn.pt/');
        expect($('.aru-url').href).toBe(`${WEBAPP}/noFrame/replay/${TIMESTAMP}/${URL_SHOWN}`);
        expect($('.aru-date').textContent).toBe('13 October 14h56, 1996');
        expect($('.aru-menu-url').textContent).toBe(URL_SHOWN);
        expect($('.aru-logo').href).toBe(`${WEBAPP}/?l=en`);
        expect($('.aru-logo img').src).toBe(`${WEBAPP}/img/arquivo-ai2-logo-white.svg`);
        expect(document.querySelectorAll('dialog')).toHaveLength(5);
    });

    it.each([
        ['the language option', { language: 'en' }, '', 'Options'],
        ['the i18n cookie', {}, 'i18n=en_GB', 'Options'],
        ['Portuguese by default', {}, '', 'Opções'],
        ['the cookie when the option is unknown', { language: 'fr' }, 'i18n=en_GB', 'Options'],
    ])('takes the language from %s', (_, options, cookie, label) => {
        if (cookie) document.cookie = cookie + '; path=/';
        init(options);

        expect($('.aru-options-button').textContent).toBe(label);
    });

    it('uses the given URLs for the services', () => {
        init({
            language: 'pt',
            webappUrl: 'https://webapp.example.org/',
            noFrameUrl: 'https://pywb.example.org/noFrame/replay/',
        });

        expect($('.aru-logo').href).toBe('https://webapp.example.org/?l=pt');
        expect(byText('#aru-main-menu a', 'Nova pesquisa').href).toBe('https://webapp.example.org/page/search?l=pt');
        expect(byText('#aru-options-menu a', 'Ecrã inteiro').href).toBe(`https://pywb.example.org/noFrame/replay/${TIMESTAMP}/${URL_SHOWN}`);
        expect(fetchedUrls()[0].origin).toBe('https://webapp.example.org');
    });

    it('only offers "Replay with old browser" when oldBrowserUrl is set', () => {
        init({ language: 'en' });
        expect(byText('#aru-options-menu button', 'Replay with old browser')).toBeUndefined();

        document.body.innerHTML = '<div id="replay-ui"></div><iframe id="replay_iframe"></iframe>';
        init({ language: 'en', oldBrowserUrl: 'https://oldweb.example.org/?browser=ff10' });
        expect(byText('#aru-options-menu button', 'Replay with old browser')).toBeDefined();
    });
});

describe('menus', () => {
    it('opens and closes the main menu with its button, Escape and the overlay', () => {
        init({ language: 'en' });
        const button = $('.aru-menu-button');
        const menu = $('#aru-main-menu');

        button.click();
        expect(menu.hidden).toBe(false);
        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(menu.contains(document.activeElement)).toBe(true);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(menu.hidden).toBe(true);
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(button);

        button.click();
        $('.aru-overlay').click();
        expect(menu.hidden).toBe(true);
        expect($('.aru-overlay').hidden).toBe(true);

        button.click();
        button.click();
        expect(menu.hidden).toBe(true);
    });

    it('shows one menu at a time', () => {
        init({ language: 'en' });
        $('.aru-menu-button').click();
        $('.aru-options-button').click();

        expect($('#aru-main-menu').hidden).toBe(true);
        expect($('#aru-options-menu').hidden).toBe(false);
        $('#aru-options-menu .aru-close').click();
        expect($('#aru-options-menu').hidden).toBe(true);
        expect(document.activeElement).toBe($('.aru-options-button'));
    });

    it('expands the pages and images entries', () => {
        init({ language: 'en' });
        const toggle = byText('#aru-main-menu button', 'Pages');

        expect($('#aru-pages-menu').hidden).toBe(true);
        toggle.click();
        expect($('#aru-pages-menu').hidden).toBe(false);
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        toggle.click();
        expect($('#aru-pages-menu').hidden).toBe(true);
    });

    it('links to the webapp in the page language, and sends the analytics events', () => {
        init({ language: 'en' });
        const links = [...document.querySelectorAll('#aru-main-menu a')].map((link) => [link.textContent, link.getAttribute('href')]);

        expect(links).toEqual([
            ['Português', `${WEBAPP}/switchlang?l=en`],
            ['New search', `${WEBAPP}/page/search?l=en`],
            ['Advanced', `${WEBAPP}/page/advanced/search?l=en`],
            ['New search', `${WEBAPP}/image/search?l=en`],
            ['Advanced', `${WEBAPP}/image/advanced/search?l=en`],
            ['ArchivePageNow', `${WEBAPP}/services/archivepagenow?l=en`],
            ['About', 'https://sobre.arquivo.pt/en/'],
        ]);

        const actions = [];
        document.querySelectorAll('#aru-main-menu a').forEach((link) => {
            link.addEventListener('click', (e) => e.preventDefault());
            link.click();
        });
        events('replay_interaction').forEach((event) => actions.push(event.event_action));
        expect(actions).toEqual(['ChangeLanguageToPTClick', 'NewSearchClick', 'AdvancedSearchClick',
            'NewImageSearchClick', 'AdvancedImageSearchClick', 'RecordClick', 'AboutClick']);
        expect(events('replay_interaction')[0]).toEqual({
            event: 'replay_interaction',
            event_category: 'ReplayBarFunctions',
            event_action: 'ChangeLanguageToPTClick',
            event_label: `arquivo.pt/${TIMESTAMP}/${URL_SHOWN}`,
        });
    });

    it('links the options to the versions and the replay without the UI', () => {
        init({ language: 'pt' });
        const listVersions = byText('#aru-options-menu a', 'Listar versões');

        expect(new URL(listVersions.href).searchParams.get('q')).toBe(URL_SHOWN);
        expect(new URL(listVersions.href).searchParams.get('l')).toBe('pt');
        listVersions.addEventListener('click', (e) => e.preventDefault());
        listVersions.click();
        expect(events('replay_interaction').map((event) => event.event_action)).toEqual(['ListVersionsClick']);
    });

    it('copies the link to the capture', async () => {
        jest.useFakeTimers();
        const writeText = jest.fn(() => Promise.resolve());
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        init({ language: 'en' });

        byText('#aru-main-menu button', 'Copy link').click();
        await Promise.resolve();
        await Promise.resolve();

        expect(writeText).toHaveBeenCalledWith(`${WEBAPP}/wayback/${TIMESTAMP}/${URL_SHOWN}`);
        expect($('.aru-toast').textContent).toBe('Link copied');
        jest.advanceTimersByTime(3000);
        expect($('.aru-toast').textContent).toBe('');
        jest.useRealTimers();
        delete navigator.clipboard;
    });
});

describe('versions list', () => {
    it('shows the versions of the page, linked to the replay with the UI', async () => {
        init({ language: 'en', waybackPrefix: 'https://arquivo.example.org/wayback/' });
        await flush();

        const url = fetchedUrls()[0];
        expect(url.pathname).toBe('/partials/replay-nav');
        expect(Object.fromEntries(url.searchParams)).toEqual({ l: 'en', url: URL_SHOWN, timestamp: TIMESTAMP });
        const nav = $('.aru-versions');
        expect(nav.querySelector('form, h4, #replay-table, #replay-calendar, #replay-list, [style*="height"]')).toBeNull();
        const [table, calendar] = nav.querySelectorAll('.aru-versions-views a');
        expect(table.textContent).toBe('Table');
        expect(table.querySelector('svg')).not.toBeNull();
        expect(table.getAttribute('href')).toBe(`${WEBAPP}/url/search?l=en&q=${encodeURIComponent(URL_SHOWN)}&viewMode=table`);
        expect(calendar.textContent).toBe('Calendar');
        expect(calendar.querySelector('svg')).not.toBeNull();
        expect(calendar.getAttribute('href')).toBe(`${WEBAPP}/url/search?l=en&q=${encodeURIComponent(URL_SHOWN)}&viewMode=calendar`);
        expect(nav.querySelector('a[replay-timestamp]').getAttribute('href'))
            .toBe(`https://arquivo.example.org/wayback/${TIMESTAMP}/${URL_SHOWN}`);
        const selected = nav.querySelector('.date-selected a');
        expect(selected.getAttribute('replay-timestamp')).toBe(TIMESTAMP);
        expect(selected.closest('ul').style.display).toBe('');
        expect(nav.querySelector('.accordion-replay-left-menu-year').getAttribute('aria-expanded')).toBe('true');
    });

    it('expands and collapses the years and months', async () => {
        init({ language: 'en' });
        await flush();
        const month = $('.aru-versions .accordion-replay-left-menu-month');

        month.click();
        expect(month.nextElementSibling.style.display).toBe('none');
        expect(month.getAttribute('aria-expanded')).toBe('false');
        month.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        expect(month.nextElementSibling.style.display).toBe('');
        expect(month.classList.contains('active')).toBe(true);
        expect(month.getAttribute('href')).toBe('#');
    });

    it('keeps the list when the partial cannot be loaded', async () => {
        global.fetch = jest.fn(() => Promise.resolve({ ok: false }));
        init({ language: 'en' });
        await flush();

        expect($('.aru-versions').children).toHaveLength(0);
    });
});

describe('versions list width', () => {
    // jsdom has no PointerEvent; the client reads only the button and clientX.
    const pointer = (target, type, clientX) => target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX }));
    const dragFrom = (target, ...xs) => {
        pointer(target, 'pointerdown', xs[0]);
        xs.slice(1).forEach((x) => pointer(window, 'pointermove', x));
        pointer(window, 'pointerup', xs.at(-1));
    };
    const root = document.documentElement;
    const width = () => root.style.getPropertyValue('--aru-versions-width');
    const hidden = () => root.classList.contains('aru-versions-hidden');
    const actions = () => events('replay_interaction').map((event) => event.event_action);

    it('is 200px wide by default, with a splitter that resizes it', () => {
        init({ language: 'en' });
        const splitter = $('.aru-splitter');

        expect(width()).toBe('200px');
        expect(hidden()).toBe(false);
        expect($('.aru-versions').id).toBe('aru-versions');
        expect(splitter.getAttribute('role')).toBe('separator');
        expect(splitter.getAttribute('aria-controls')).toBe('aru-versions');
        expect(splitter.getAttribute('aria-label')).toBe('Resize the versions list');
        expect(splitter.title).toBe('Drag to resize, click to hide');
        expect(splitter.tabIndex).toBe(0);
        expect(splitter.querySelector('svg')).not.toBeNull();
        expect([splitter.getAttribute('aria-valuemin'), splitter.getAttribute('aria-valuenow'), splitter.getAttribute('aria-valuemax')])
            .toEqual(['160', '200', String(Math.floor(window.innerWidth / 2))]);
    });

    it('follows the splitter when it is dragged, within 160px and half of the window', () => {
        init({ language: 'en' });
        const splitter = $('.aru-splitter');

        dragFrom(splitter, 200, 230, 260);
        expect(width()).toBe('260px');
        expect(splitter.getAttribute('aria-valuenow')).toBe('260');
        expect(window.localStorage.getItem('aruVersionsWidth')).toBe('260');
        expect(root.classList.contains('aru-resizing')).toBe(false);
        expect(actions()).toEqual(['VersionsListResize']);

        const max = Math.floor(window.innerWidth / 2);
        dragFrom(splitter, 260, 5000);
        expect(width()).toBe(max + 'px');
        dragFrom(splitter, max, 130);
        expect(width()).toBe('160px');
        expect(hidden()).toBe(false);
    });

    it('marks the page while the splitter is pressed', () => {
        init({ language: 'en' });

        pointer($('.aru-splitter'), 'pointerdown', 200);
        expect(root.classList.contains('aru-resizing')).toBe(true);
        pointer(window, 'pointermove', 220);
        pointer(window, 'pointercancel', 220);
        expect(root.classList.contains('aru-resizing')).toBe(false);
        expect(width()).toBe('220px');
    });

    it('hides the list when the splitter is tapped, or dragged far to the left', () => {
        init({ language: 'en' });

        dragFrom($('.aru-splitter'), 200, 202);
        expect(hidden()).toBe(true);
        expect(window.localStorage.getItem('aruVersionsHidden')).toBe('1');
        expect(actions()).toEqual(['VersionsListHide']);

        $('.aru-versions-show').click();
        dragFrom($('.aru-splitter'), 200, 150, 100);
        expect(hidden()).toBe(true);
        expect(width()).toBe('200px');
        expect(actions()).toEqual(['VersionsListHide', 'VersionsListShow', 'VersionsListHide']);
    });

    it('shows the list again with the tab, at the width it had', async () => {
        init({ language: 'en' });
        dragFrom($('.aru-splitter'), 200, 300);
        await flush();
        dragFrom($('.aru-splitter'), 300, 300);
        const tab = $('.aru-versions-show');

        expect(tab.getAttribute('aria-label')).toBe('Show the versions list');
        expect(tab.getAttribute('aria-controls')).toBe('aru-versions');
        expect(tab.getAttribute('aria-expanded')).toBe('false');
        tab.click();

        expect(hidden()).toBe(false);
        expect(width()).toBe('300px');
        expect(window.localStorage.getItem('aruVersionsHidden')).toBeNull();
    });

    it('shows and sizes the list at once when the tab is dragged', async () => {
        window.localStorage.setItem('aruVersionsHidden', '1');
        init({ language: 'en' });
        const tab = $('.aru-versions-show');

        dragFrom(tab, 10, 100);
        tab.click();
        expect(hidden()).toBe(true);

        await flush();
        dragFrom(tab, 10, 100, 250);
        tab.click();
        expect(hidden()).toBe(false);
        expect(width()).toBe('250px');
        expect(actions()).toEqual(['VersionsListResize', 'VersionsListShow']);

        await flush();
        dragFrom($('.aru-splitter'), 250, 252);
        tab.click();
        expect(hidden()).toBe(false);
    });

    it('is resized and hidden with the keyboard, and the focus follows', () => {
        init({ language: 'en' });
        const splitter = $('.aru-splitter');
        const key = (name) => splitter.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
        splitter.focus();

        key('ArrowRight');
        expect(width()).toBe('220px');
        key('ArrowLeft');
        key('ArrowLeft');
        expect(width()).toBe('180px');
        key('Home');
        expect(width()).toBe('160px');
        key('End');
        expect(width()).toBe(Math.floor(window.innerWidth / 2) + 'px');

        key('Enter');
        expect(hidden()).toBe(true);
        expect(document.activeElement).toBe($('.aru-versions-show'));
        $('.aru-versions-show').click();
        expect(hidden()).toBe(false);
        expect(document.activeElement).toBe(splitter);
    });

    it('keeps the width and the hidden list for the next pages', () => {
        window.localStorage.setItem('aruVersionsWidth', '320');
        window.localStorage.setItem('aruVersionsHidden', '1');
        init({ language: 'en' });

        expect(width()).toBe('320px');
        expect(hidden()).toBe(true);
    });

    it.each(['', 'wide', '-50', '1e3', '320px', '99999'])('takes the default width for a stored %p', (value) => {
        window.localStorage.setItem('aruVersionsWidth', value);
        init({ language: 'en' });

        expect(width()).toBe('200px');
    });

    it('works without localStorage', () => {
        const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
        const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
        try {
            init({ language: 'en' });
            dragFrom($('.aru-splitter'), 200, 240);

            expect(width()).toBe('240px');
        } finally {
            getItem.mockRestore();
            setItem.mockRestore();
        }
    });
});

describe('following the replay', () => {
    it('shows the page loaded in the iframe', async () => {
        init({ language: 'en' });
        await flush();

        post({ wb_type: 'load', url: 'http://www.fccn.pt/index_i.html', ts: '19961013171554', title: 'FCCN' });
        await flush();

        expect(document.title).toBe('FCCN - preserved by Arquivo.pt');
        expect($('.aru-url').textContent).toBe('fccn.pt/index_i.html');
        expect($('.aru-date').textContent).toBe('13 October 17h15, 1996');
        expect($('.aru-menu-url').textContent).toBe('http://www.fccn.pt/index_i.html');
        expect(fetchedUrls().map((url) => url.searchParams.get('url'))).toEqual([URL_SHOWN, 'http://www.fccn.pt/index_i.html']);
        expect(events('wayback_view')).toEqual([{
            event: 'wayback_view', wayback_page_title: 'FCCN', wayback_page_location: 'http://www.fccn.pt/index_i.html',
        }]);
    });

    it('selects another version of the same page without loading the list again', async () => {
        init({ language: 'en' });
        await flush();

        post({ wb_type: 'replace-url', url: URL_SHOWN, ts: '19961013171554' });

        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect($('.aru-versions .date-selected a').getAttribute('replay-timestamp')).toBe('19961013171554');
        expect(document.querySelectorAll('.aru-versions .date-selected')).toHaveLength(1);
    });

    it('sends one page view per capture', () => {
        init({ language: 'en' });

        post({ wb_type: 'load', url: URL_SHOWN, ts: TIMESTAMP, title: 'FCCN' });
        post({ wb_type: 'replace-url', url: URL_SHOWN, ts: TIMESTAMP });
        post({ wb_type: 'load', url: URL_SHOWN, ts: '19961013171554' });

        expect(events('wayback_view').map((event) => event.wayback_page_title)).toEqual(['FCCN', '']);
        expect(document.title).toBe('FCCN - preserved by Arquivo.pt');
    });

    it.each([
        ['another origin', { wb_type: 'load', url: 'http://evil.example/', ts: TIMESTAMP }, { origin: 'https://evil.example' }],
        ['another window', { wb_type: 'load', url: 'http://evil.example/', ts: TIMESTAMP }, { source: window }],
        ['a javascript: URL', { wb_type: 'load', url: 'javascript:alert(1)', ts: TIMESTAMP }, {}],
        ['a timestamp that is not a number', { wb_type: 'load', url: 'http://evil.example/', ts: '1"]' }, {}],
        ['another message type', { wb_type: 'cookie', url: 'http://evil.example/', ts: TIMESTAMP }, {}],
        ['a message that is not an object', 'load', {}],
    ])('ignores a message from %s', (_, message, from) => {
        init({ language: 'en' });

        post(message, from);

        expect($('.aru-menu-url').textContent).toBe(URL_SHOWN);
        expect(document.title).toBe('Arquivo.pt');
        expect(events('wayback_view')).toEqual([]);
    });
});

describe('cookie notice', () => {
    it('is shown until it is dismissed, for a day', () => {
        init({ language: 'en' });
        const notice = $('.aru-notice');

        expect(notice.hidden).toBe(false);
        expect(notice.querySelector('a').href).toBe('https://arquivo.pt/cookies-policy');
        byText('.aru-notice button', 'Got it').click();
        expect(notice.hidden).toBe(true);
        expect(document.cookie).toContain('cookieNoticeDismissed=1');

        document.body.innerHTML = '<div id="replay-ui"></div><iframe id="replay_iframe"></iframe>';
        init({ language: 'en' });
        expect($('.aru-notice').hidden).toBe(true);
    });
});

describe('dialogs', () => {
    const openOption = (label) => {
        $('.aru-options-button').click();
        byText('#aru-options-menu button', label).click();
        return [...document.querySelectorAll('dialog')].find((dialog) => dialog.open);
    };
    const actions = () => events('replay_interaction').map((event) => [event.event_category, event.event_action]);

    it('searches the pages and images of the site shown', () => {
        init({ language: 'en' });
        const dialog = openOption('Search on site');
        const form = dialog.querySelector('form');
        const [pages, images] = dialog.querySelectorAll('button[type="submit"]');
        // jsdom has no SubmitEvent, and requestSubmit does not set a submitter.
        const submitWith = (submitter) => {
            const submit = new Event('submit', { cancelable: true });
            Object.defineProperty(submit, 'submitter', { value: submitter });
            form.dispatchEvent(submit);
        };
        let submitted;
        form.addEventListener('submit', (e) => {
            submitted = Object.fromEntries(new FormData(form));
            e.preventDefault();
        });

        expect(document.getElementById(dialog.getAttribute('aria-labelledby')).textContent.trim()).toBe('Search on site fccn.pt');
        expect(pages.disabled).toBe(true);
        expect($('#aru-site-hint').textContent).toBe('Also searches addresses ending in .fccn.pt');

        const terms = $('#aru-site-terms');
        terms.value = '  ronaldo "a&b"  ';
        terms.dispatchEvent(new Event('input'));
        expect(pages.disabled).toBe(false);
        $('#aru-site-subdomains').checked = true;
        submitWith(images);

        expect(submitted).toEqual({ l: 'en', q: 'site:*.fccn.pt ronaldo "a&b"' });
        expect(images.getAttribute('formaction')).toBe(`${WEBAPP}/image/search`);
        expect(actions()).toEqual([['ReplayBarFunctions', 'SearchOnSiteClick'], ['ReplayBarFunctions', 'SearchOnSiteImagesClick']]);

        submitWith(pages);
        expect(submitted.q).toBe('site:*.fccn.pt ronaldo "a&b"');
        expect(actions().pop()).toEqual(['ReplayBarFunctions', 'SearchOnSitePagesClick']);
    });

    it('does not search without terms, and hides subdomains for an IP address', () => {
        init({ language: 'en', url: 'http://192.168.0.1/page' });
        const dialog = openOption('Search on site');
        const form = dialog.querySelector('form');
        const submit = new Event('submit', { cancelable: true });

        form.dispatchEvent(submit);

        expect(submit.defaultPrevented).toBe(true);
        expect($('.aru-site-subdomains').hidden).toBe(true);
        byText('dialog[open] button', 'Cancel').click();
        expect(dialog.open).toBe(false);
        expect(document.activeElement).toBe($('.aru-options-button'));
    });

    it('shows the technical details of the capture', async () => {
        init({ language: 'en' });
        const dialog = openOption('Technical details');
        await flush();

        const url = fetchedUrls().pop();
        expect(url.pathname).toBe('/partials/replay-technical-details');
        expect(Object.fromEntries(url.searchParams)).toEqual({ l: 'en', url: URL_SHOWN, timestamp: TIMESTAMP });
        expect(dialog.querySelector('[data-key="mimeType"]').textContent).toBe('mimeType:text/html');
        expect(dialog.hasAttribute('aria-busy')).toBe(false);
        expect(actions()).toEqual([['ReplayBarFunctions', 'MoreInformationMenuClick']]);
    });

    it('opens a screenshot of the page without the UI', () => {
        init({ language: 'en', screenshotUrl: 'https://shots.example.org/screenshot' });
        const dialog = openOption('Screenshot');

        byText('dialog[open] button', 'OK').click();

        const [url, target] = window.open.mock.calls[0];
        const screenshot = new URL(url);
        expect(screenshot.origin + screenshot.pathname).toBe('https://shots.example.org/screenshot');
        expect(screenshot.searchParams.get('url')).toBe(`${WEBAPP}/noFrame/replay/${TIMESTAMP}/${URL_SHOWN}`);
        expect(screenshot.searchParams.get('download')).toBe('true');
        expect(target).toBe('_blank');
        expect(dialog.open).toBe(false);
        expect(actions()).toEqual([['ReplayBarFunctions', 'ScreenshotMenuClick'], ['ReplayBarFunctions', 'ScreenshotMenuConfirm']]);
    });

    it('prints an image of the page', () => {
        init({ language: 'en' });
        const dialog = openOption('Print');
        const confirm = byText('dialog[open] button', 'OK');

        confirm.click();
        const image = $('.aru-print');
        expect(confirm.disabled).toBe(true);
        expect(new URL(image.src).searchParams.get('download')).toBe('false');
        expect(window.print).not.toHaveBeenCalled();

        image.onload();
        expect(window.print).toHaveBeenCalled();
        expect(dialog.open).toBe(false);

        openOption('Print');
        expect(confirm.disabled).toBe(false);
        byText('dialog[open] button', 'Cancel').click();
        expect(actions().pop()).toEqual(['ReplayBarFunctions', 'PrintMenuCancel']);
    });

    it('closes the print dialog when the image cannot be loaded', () => {
        init({ language: 'en' });
        const dialog = openOption('Print');

        byText('dialog[open] button', 'OK').click();
        $('.aru-print').onerror();

        expect(dialog.open).toBe(false);
        expect(window.print).not.toHaveBeenCalled();
    });

    it('opens the complete page service, after the live web notice', () => {
        init({ language: 'en' });
        const dialog = openOption('Complete the page');

        expect(dialog.querySelector('.aru-dialog-notice strong').textContent).toBe('Live Web Access:');
        byText('dialog[open] button', 'OK').click();

        const url = new URL(window.open.mock.calls[0][0]);
        expect(url.pathname).toBe('/services/complete-page');
        expect(Object.fromEntries(url.searchParams)).toEqual({ l: 'en', url: URL_SHOWN, timestamp: TIMESTAMP });
        expect(actions()).toEqual([['ReplayBarFunctions', 'Complete Page'], ['Complete Page', 'Clicked complete page and confirmed']]);
    });

    it('opens the page without the UI in an old browser', () => {
        init({ language: 'en', oldBrowserUrl: 'https://oldweb.example.org/?browser=ff10' });
        openOption('Replay with old browser');
        byText('dialog[open] button', 'OK').click();

        expect(window.open.mock.calls[0][0]).toBe(`https://oldweb.example.org/?browser=ff10#${WEBAPP}/noFrame/replay/${TIMESTAMP}/${URL_SHOWN}`);
        expect(actions().pop()).toEqual(['Replay with old browser', 'Clicked replay with old browser and confirmed']);
    });

    it('cancels a screenshot', () => {
        init({ language: 'en' });
        const dialog = openOption('Screenshot');

        byText('dialog[open] button', 'Cancel').click();

        expect(dialog.open).toBe(false);
        expect(window.open).not.toHaveBeenCalled();
        expect(actions().pop()).toEqual(['ReplayBarFunctions', 'ScreenshotMenuCancel']);
    });
});

describe('theme', () => {
    const root = () => document.documentElement;
    const themeState = () => ({
        theme: root().getAttribute('data-theme'),
        preference: root().getAttribute('data-theme-pref'),
        stored: window.localStorage.getItem(THEME_KEY),
    });
    // A value that looks like a theme ID but isn't one, as a theme of another version would.
    const OTHER_ID = 'not-a-theme';

    it('applies the stored choice to the page in init', () => {
        window.localStorage.setItem(THEME_KEY, 'dark');
        expect(root().hasAttribute('data-theme')).toBe(false);

        init({ language: 'en' });

        expect(themeState()).toEqual({ theme: 'dark', preference: 'dark', stored: 'dark' });
    });

    it('applies Default when nothing is stored, and stores nothing', () => {
        init({ language: 'en' });

        expect(themeState()).toEqual({ theme: 'default', preference: 'default', stored: null });
    });

    it.each(['__proto__', '"><img src=x onerror=alert(1)>', ' dark', 'DARK', 'dark\n', ''])(
        'shows Default for the stored value %j, which can never be a theme ID, and removes it',
        (value) => {
            window.localStorage.setItem(THEME_KEY, value);

            init({ language: 'en' });

            expect(themeState()).toEqual({ theme: 'default', preference: 'default', stored: null });
            expect(document.querySelector('img[src="x"]')).toBeNull();
        },
    );

    it('shows Default for a stored value that could be a theme ID of another version, and keeps it', () => {
        window.localStorage.setItem(THEME_KEY, OTHER_ID);

        init({ language: 'en' });

        expect(themeState()).toEqual({ theme: 'default', preference: 'default', stored: OTHER_ID });
    });

    it('takes no theme from the init options', () => {
        window.localStorage.setItem(THEME_KEY, OTHER_ID);

        init({
            language: 'en', theme: 'dark', dataTheme: 'dark', themes: { get: () => 'dark', start: () => {} },
            ids: [...THEME_IDS, OTHER_ID], createThemeManager: () => { throw new Error('used'); },
        });

        expect(themeState()).toEqual({ theme: 'default', preference: 'default', stored: OTHER_ID });
    });

    it('renders the UI in Default when the theme cannot be applied', () => {
        window.localStorage.setItem(THEME_KEY, 'system');
        const matchMedia = window.matchMedia;
        window.matchMedia = () => ({
            get matches() { throw new Error('broken'); },
            addEventListener: () => {},
        });
        try {
            init({ language: 'en' });
        } finally {
            window.matchMedia = matchMedia;
        }

        expect($('.aru-options-button').textContent).toBe('Options');
        expect(iframe.classList.contains('aru-frame')).toBe(true);
        // No theme on <html>: the stylesheets show Default.
        expect(root().hasAttribute('data-theme')).toBe(false);
    });

    it('takes no theme from a list of theme IDs added to Object.prototype', () => {
        window.localStorage.setItem(THEME_KEY, OTHER_ID);
        Object.prototype.ids = [...THEME_IDS, OTHER_ID];
        try {
            init({ language: 'en' });
        } finally {
            delete Object.prototype.ids;
        }

        expect(themeState()).toEqual({ theme: 'default', preference: 'default', stored: OTHER_ID });
    });

    it('takes no theme from the messages of the replayed page, or of any other window', () => {
        window.localStorage.setItem(THEME_KEY, 'default');
        init({ language: 'en' });

        for (const message of [
            { wb_type: 'load', url: 'http://www.fccn.pt/other', ts: '20160820130000', title: 'Other', theme: 'dark' },
            { wb_type: 'theme', theme: 'dark' },
            { type: 'aru-themechange', detail: { preference: 'dark', theme: 'dark' } },
            { [THEME_KEY]: 'dark', 'data-theme': 'dark' },
            'dark',
        ]) {
            post(message);
            post(message, { source: window, origin: WEBAPP });
        }

        expect(themeState()).toEqual({ theme: 'default', preference: 'default', stored: 'default' });
        expect($('.aru-date').textContent).toBe('20 August 13h00, 2016');
    });

    it('leaves the document of the replay iframe as it is', () => {
        window.localStorage.setItem(THEME_KEY, 'dark');
        // On the page's origin, as in framed pywb, so that its document can be read.
        iframe.removeAttribute('src');
        const archived = iframe.contentDocument.documentElement;
        const before = archived.outerHTML;

        init({ language: 'en' });
        $('#menu-appearance input[value="default"]').click();

        expect(root().getAttribute('data-theme')).toBe('default');
        expect(archived.hasAttribute('data-theme')).toBe(false);
        expect(archived.hasAttribute('data-theme-pref')).toBe(false);
        expect(archived.outerHTML).toBe(before);
    });

    it('shows the Aparência entry in the main menu, with the stored choice checked', () => {
        init({ language: 'pt' });
        const entry = $('#menu-appearance');
        const radios = [...entry.querySelectorAll('input[name="aru-theme"]')];

        expect(entry.hidden).toBe(false);
        expect(entry.querySelector('button').textContent).toBe('Aparência');
        expect(radios.map((radio) => radio.value)).toEqual(THEME_IDS);
        expect(radios.filter((radio) => radio.checked).map((radio) => radio.value)).toEqual(['default']);
    });

    it('applies and stores the theme chosen under Aparência at once', () => {
        init({ language: 'en' });
        $('.aru-menu-button').click();
        $('#menu-appearance > button').click();

        for (const id of ['dark', 'default']) {
            $(`#menu-appearance input[value="${id}"]`).click();

            expect(themeState()).toEqual({ theme: id, preference: id, stored: id });
            expect([...document.querySelectorAll('#menu-appearance input:checked')].map((radio) => radio.value)).toEqual([id]);
        }
        expect($('#aru-main-menu').hidden).toBe(false);
    });
});

describe('replay-ui.js', () => {
    let files;

    beforeAll(async () => {
        files = await build();
    });

    afterEach(() => {
        delete window.ArquivoReplayUI;
    });

    it('defines only ArquivoReplayUI, whose init renders the UI', () => {
        const before = new Set(Object.keys(window));
        document.body.innerHTML = '<div id="replay-ui"></div><iframe id="replay_iframe"></iframe>';
        global.fetch = jest.fn(() => new Promise(() => {}));

        // Indirect eval runs it in the global scope, as a <script> does.
        (0, eval)(files.js);
        window.ArquivoReplayUI.init({
            container: '#replay-ui', iframe: '#replay_iframe', url: 'http://www.fccn.pt/', timestamp: '19961013145650', language: 'en',
        });

        // Elements with an id are window properties too.
        const added = Object.keys(window).filter((name) => !before.has(name) && !(window[name] instanceof Element));
        expect(added).toEqual(['ArquivoReplayUI']);
        expect(document.querySelector('.aru-options-button').textContent).toBe('Options');
        expect(document.querySelector('.aru-menu-button svg path').getAttribute('d')).toMatch(/^M0 96C0/);
    });

    it('applies the stored theme in init, with the theme manager it bundles', () => {
        document.documentElement.removeAttribute('data-theme');
        window.localStorage.setItem('arquivo.theme', '__proto__');
        document.body.innerHTML = '<div id="replay-ui"></div><iframe id="replay_iframe"></iframe>';
        global.fetch = jest.fn(() => new Promise(() => {}));

        (0, eval)(files.js);
        window.ArquivoReplayUI.init({
            container: '#replay-ui', iframe: '#replay_iframe', url: 'http://www.fccn.pt/', timestamp: '19961013145650', language: 'en', theme: 'dark',
        });

        expect(document.documentElement.getAttribute('data-theme')).toBe('default');
        expect(window.localStorage.getItem('arquivo.theme')).toBeNull();
        expect(document.querySelector('#menu-appearance').hidden).toBe(false);
    });

    it('leaves out comments and indentation', () => {
        const lines = files.js.split('\n').slice(1);

        expect(lines.filter((line) => /^\s|^\/\/|^\/\*/.test(line))).toEqual([]);
        expect(files.css.split('\n').filter((line) => /^\s|^\/\*/.test(line))).toEqual([]);
    });

    it('keeps the strings inside the script', () => {
        expect(files.js).not.toMatch(/<\/?strong>/);
        expect(files.js).toContain('\\u003cstrong>');
    });
});
