/** @jest-environment jsdom */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const ejs = require('ejs');
const { describeScript, loadScript } = require('./helpers/load-script.cjs');

const ROOT = path.resolve(__dirname, '..', '..');

// The elements functions.js styles, as the views render them. Some start with an inline
// style, to check that it is replaced and not merged.
const PAGE = `
<table id="replay-menu-table" style="color: red"></table>
<div id="replay-menu-list" style="color: red"></div>
<input id="submit-search-input" type="search" style="color: red">
<section id="modal-window-image-technical-details" style="color: red"></section>
<button id="close-modal-tecnhical" style="color: red"></button>
<div id="accordion" style="display: none"></div>
<a id="closeAdvancedSearch" style="display: none"></a>`;

// The inline style each function sets, copied from the jQuery `.attr('style', …)` calls
// that functions.js had.
const STYLE_CASES = [
    ['removeSearchBoxShadow', {
        '#submit-search-input': '-webkit-box-shadow: 0px 0px 0px 0px rgba(255 255 0 / 0%);box-shadow: 0px 0px 0px 0px rgba(255 255 0 / 0%);',
    }],
    ['openImageDetailsModalWindow', {
        '#modal-window-image-technical-details': 'display: block;transition:0.5s',
        '#close-modal-tecnhical': 'display:block; transition:0.5s',
    }],
    ['closeImageDetailsModalWindow', {
        '#modal-window-image-technical-details': 'display:none; transition:0.5s',
        '#close-modal-tecnhical': 'display:none; transition:0.5s',
    }],
];

// The functions.js globals these tests call. It is a strict-mode script, so loadScript only
// puts on window the ones named here (a <script> tag makes them all globals).
const GLOBALS = [
    ...STYLE_CASES.map(([name]) => name),
    'openAdvancedSearchForm', 'closeAdvancedSearch', 'showTable', 'showList',
    'dateFromTimestamp', 'isMobile', 'onSectionLoad',
];

// The inline style an element gets from `setAttribute('style', css)`, which is what
// jQuery's `.attr('style', css)` does. Compared after parsing, as the browser applies it.
function parsedStyle(css) {
    const element = document.createElement('div');
    element.setAttribute('style', css);
    return element.style.cssText;
}

function expectStyles(styles) {
    Object.entries(styles).forEach(([selector, css]) => {
        const elements = document.querySelectorAll(selector);
        expect(elements.length).toBeGreaterThan(0);
        elements.forEach((element) => {
            expect(element.style.cssText).toBe(parsedStyle(css));
            // The old inline style is replaced, not merged.
            expect(element.style.color).toBe('');
        });
    });
}

// Run the jQuery UI datepicker translations of views/templates/translatelibs.ejs the way
// a page does (it sets jQuery.datepicker.regional.pt from translations/libs.yml).
let translateLibsScript;
async function renderTranslateLibs(locale) {
    // The i18n setup of app.js.
    const i18n = require('i18n-node-yaml')({
        translationFolder: path.join(ROOT, 'translations'),
        locales: ['en_GB', 'pt_PT'],
        defaultLocale: 'pt_PT',
    });
    await i18n.ready;
    const html = await ejs.renderFile(path.join(ROOT, 'views/templates/translatelibs.ejs'), i18n.api(locale));
    return html.trim().replace(/^<script>/, '').replace(/<\/script>$/, '');
}

function loadJQueryUI() {
    loadScript('vendor/js/jquery-ui.js');
    // translatelibs.ejs also translates the AnyPicker plugin, which is not under test.
    window.jQuery.AnyPicker = { i18n: {} };
    (0, eval)(translateLibsScript);
}

beforeAll(async () => {
    translateLibsScript = await renderTranslateLibs('pt_PT');
});

// The dates use the month names the jQuery UI datepicker had, without needing jQuery UI.
describe('dateFromTimestamp month names', () => {
    beforeEach(() => {
        delete window.jQuery;
        delete window.$;
        loadScript('vendor/js/jquery-1.12.4.js');
        loadJQueryUI();
    });

    afterEach(() => {
        delete window.jQuery;
        delete window.$;
        delete window.lang;
    });

    it.each(['pt', 'en'])('are the jQuery UI datepicker month names in "%s"', (language) => {
        loadScript('js/functions.js', { globals: GLOBALS });
        window.lang = language;
        const { monthNames, monthNamesShort } = window.jQuery.datepicker.regional[language];

        expect(monthNames).toHaveLength(12);
        expect(monthNamesShort).toHaveLength(12);
        monthNames.forEach((name, i) => {
            const month = String(i + 1).padStart(2, '0');
            expect(window.dateFromTimestamp(`2020${month}10`, 'medium')).toBe(`10 ${name} 2020`);
            expect(window.dateFromTimestamp(`2020${month}10`, 'short')).toBe(`10 ${monthNamesShort[i]}`);
        });
    });
});

describeScript('js/functions.js', { html: PAGE, globals: GLOBALS }, ({ setup }) => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it.each(STYLE_CASES)('%s replaces the inline style', (name, styles) => {
        setup();

        window[name]();

        expectStyles(styles);
    });

    it.each(STYLE_CASES)('%s does nothing when its elements are missing', (name) => {
        setup('<p id="other" style="color: red"></p>');

        expect(() => window[name]()).not.toThrow();

        expect(document.getElementById('other').getAttribute('style')).toBe('color: red');
    });

    it('styles only the first element when an id is repeated, as jQuery did', () => {
        setup('<input id="submit-search-input" style="color: red"><input id="submit-search-input" style="color: red">');

        window.removeSearchBoxShadow();

        const [first, second] = document.querySelectorAll('input');
        expect(first.style.color).toBe('');
        expect(second.getAttribute('style')).toBe('color: red');
    });

    // views/partials/modal-image-details.ejs, reduced to what the technical details cover.
    const IMAGE_DETAILS = `
<section class="modal-image-details-container">
  <button class="close cancel">close</button>
  <button id="close-modal-tecnhical" class="close cancel">close the technical details</button>
  <button class="image-navigation-button">next</button>
  <section class="image-container"></section>
  <section class="image-details-navigation"><button id="image-details-button">Details</button></section>
  <section class="image-details-description"></section>
  <section id="modal-window-image-technical-details" tabindex="-1"></section>
</section>`;

    it('moves the focus to the technical details, and makes what they cover inert until they close', () => {
        setup(IMAGE_DETAILS);
        const inert = () => [...document.querySelectorAll('[inert]')].map((element) => element.className || element.id);

        window.openImageDetailsModalWindow();
        expect(document.activeElement.id).toBe('modal-window-image-technical-details');
        expect(inert()).toEqual(['close cancel', 'image-container', 'image-details-navigation', 'image-details-description']);

        window.closeImageDetailsModalWindow();
        expect(document.activeElement.id).toBe('image-details-button');
        expect(inert()).toEqual([]);
    });

    describe('showTable and showList', () => {
        afterEach(() => {
            delete window.urlParam;
        });

        it.each([
            ['showTable', 'show-table', { '#replay-menu-table': 'display: block', '#replay-menu-list': 'display: none' }],
            ['showList', 'show-list', { '#replay-menu-list': 'display: block', '#replay-menu-table': 'display: none' }],
        ])('%s shows its view when table-results is "%s"', (name, value, styles) => {
            setup();
            window.urlParam = jest.fn(() => value);

            window[name]();

            expect(window.urlParam).toHaveBeenCalledWith('table-results');
            expectStyles(styles);
        });

        it.each([
            ['showTable', 'show-list'],
            ['showList', 'show-table'],
            ['showTable', null],
            ['showList', null],
        ])('%s changes nothing when table-results is %p', (name, value) => {
            setup();
            const before = document.body.innerHTML;
            window.urlParam = () => value;

            window[name]();

            expect(document.body.innerHTML).toBe(before);
        });

        it.each(['showTable', 'showList'])('%s does nothing when its elements are missing', (name) => {
            setup('');
            window.urlParam = () => (name === 'showTable' ? 'show-table' : 'show-list');

            expect(() => window[name]()).not.toThrow();
        });

        // No page defines urlParam; this is unchanged by the move away from jQuery.
        it.each(['showTable', 'showList'])('%s throws when urlParam is not defined', (name) => {
            setup();

            expect(() => window[name]()).toThrow(ReferenceError);
        });
    });

    it('openAdvancedSearchForm and closeAdvancedSearch show and hide the accordion', () => {
        setup();

        expect(window.openAdvancedSearchForm()).toBe(false);
        expect(document.getElementById('accordion').style.display).toBe('block');
        expect(document.getElementById('closeAdvancedSearch').style.display).toBe('block');

        expect(window.closeAdvancedSearch()).toBe(false);
        expect(document.getElementById('accordion').style.display).toBe('none');
    });

    describe('dateFromTimestamp', () => {
        afterEach(() => {
            delete window.lang;
        });

        it.each([
            ['pt', '20200102030405', 'long', '2 Janeiro 03h04, 2020'],
            ['pt', '20200102030405', 'medium', '2 Janeiro 2020'],
            ['pt', '20200102030405', 'short', '2 Jan'],
            ['pt', '19991231', 'long', '31 Dezembro 1999'],
            ['pt', '202003150859', 'long', '15 Março 08h59, 2020'],
            ['pt', '202003150859', 'unknown', '15 Março 08h59, 2020'],
            ['en', '20200102030405', 'long', '2 January 03h04, 2020'],
            ['en', '20200102030405', 'medium', '2 January 2020'],
            ['en', '20200102030405', 'short', '2 Jan'],
            ['en', '19991231', 'long', '31 December 1999'],
        ])('in "%s", formats %s as %s: %s', (language, timestamp, format, expected) => {
            setup('');
            window.lang = language;

            expect(window.dateFromTimestamp(timestamp, format)).toBe(expected);
        });

        it('uses the long format by default', () => {
            setup('');
            window.lang = 'pt';

            expect(window.dateFromTimestamp('20200102030405')).toBe('2 Janeiro 03h04, 2020');
        });

        it('shows the replayed date in the complete-page header (dynamic-header-url.js)', () => {
            setup('<a class="aru-url" href="https://start.pt/">start.pt</a><span class="aru-date"></span>'
                + '<iframe id="replay_iframe" src="https://backend.example.org/noFrame/patching/record/20000101000000/https://start.pt/"></iframe>');
            window.lang = 'pt';
            jest.spyOn(console, 'log').mockImplementation(() => {});
            loadScript('js/dynamic-header-url.js');

            // dynamic-header-url.js only accepts messages from the replay iframe.
            window.dispatchEvent(new MessageEvent('message', {
                data: { wb_type: 'load', url: 'https://example.com/', ts: '20200102030405' },
                origin: 'https://backend.example.org',
                source: document.getElementById('replay_iframe').contentWindow,
            }));

            expect(document.querySelector('.aru-date').textContent).toBe('2 Janeiro 03h04, 2020');
        });
    });

    it('isMobile is true for a mobile user agent or a narrow window', () => {
        setup('');
        const matches = { value: false };
        window.matchMedia = jest.fn(() => ({ matches: matches.value }));
        const userAgent = jest.spyOn(window.navigator, 'userAgent', 'get');

        try {
            userAgent.mockReturnValue('Mozilla/5.0 (X11; Linux x86_64)');
            expect(window.isMobile()).toBe(false);
            expect(window.matchMedia).toHaveBeenCalledWith('(max-width: 767px)');

            matches.value = true;
            expect(window.isMobile()).toBe(true);

            matches.value = false;
            userAgent.mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
            expect(window.isMobile()).toBe(true);
        } finally {
            delete window.matchMedia;
        }
    });

    it('onSectionLoad runs the callback when that section has loaded', () => {
        setup('');
        const callback = jest.fn();
        window.onSectionLoad('url-results-table', callback);
        const post = (data) => window.dispatchEvent(new MessageEvent('message', { data }));

        post({ arquivo_type: 'section-loaded', message: 'other-section' });
        post({ arquivo_type: 'other', message: 'url-results-table' });
        post('url-results-table');
        expect(callback).not.toHaveBeenCalled();

        post({ arquivo_type: 'section-loaded', message: 'url-results-table' });
        expect(callback).toHaveBeenCalledTimes(1);
    });

    // A top-level const or let in a classic script throws a SyntaxError when the script
    // runs a second time on the same page.
    it('can be included twice on a page', () => {
        const code = fs.readFileSync(path.join(ROOT, 'public/js/functions.js'), 'utf8');

        [1, 2].forEach(() => {
            const script = document.createElement('script');
            script.textContent = code;
            document.body.append(script);
        });

        // describeScript fails the test on any uncaught error, such as that SyntaxError.
        expect(typeof window.dateFromTimestamp).toBe('function');
    });
});
