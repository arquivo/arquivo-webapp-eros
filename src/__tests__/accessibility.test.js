/**
 * @jest-environment jsdom
 */
/* global DOMParser */

'use strict';

// jsdom does not ship TextEncoder/TextDecoder or setImmediate (used by express/serve-static);
// polyfill before any require that needs them
const { TextEncoder, TextDecoder } = require('util');
global.TextEncoder = TextEncoder;
global.TextDecoder = TextDecoder;
global.setImmediate = global.setImmediate || ((fn, ...args) => setTimeout(fn, 0, ...args));

const request = require('supertest');
const { axe, toHaveNoViolations } = require('jest-axe');

// Mock API modules before app is loaded (jest.mock is hoisted automatically)
jest.mock('../../src/apis/page-search-api');
jest.mock('../../src/apis/image-search-api');
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');

const PageSearchApiRequest = require('../../src/apis/page-search-api');
const ImageSearchApiRequest = require('../../src/apis/image-search-api');
const CDXSearchApiRequest = require('../../src/apis/cdx-api');
const SuggestionApi = require('../../src/apis/suggestion-api');

const pageSearchFixture = {
    response_items: [
        {
            tstamp: '20200315120000',
            originalURL: 'http://example.com/artigo',
            linkToArchive: 'https://arquivo.pt/wayback/20200315120000/http://example.com/artigo',
            linkToScreenshot: 'https://arquivo.pt/screenshot/20200315120000/http://example.com/artigo',
            linkToExtractedText: 'https://arquivo.pt/text/20200315120000/http://example.com/artigo',
            collection: 'test-collection',
            mimeType: 'text/html',
            title: 'Artigo de Teste',
            snippet: 'Este é um excerto de teste da página arquivada.',
        },
    ],
};

const imageSearchFixture = {
    responseItems: [
        {
            imgSrc: 'https://arquivo.pt/image/20200101120000/http://example.com/img.jpg',
            imgTitle: 'Imagem de Teste',
            imgAlt: 'Imagem de exemplo arquivada',
            imgLinkToArchive: 'https://arquivo.pt/wayback/20200101120000/http://example.com/img.jpg',
            pageLinkToArchive: 'https://arquivo.pt/wayback/20200101120000/http://example.com/',
            imgMimeType: 'image/jpeg',
            imgHeight: 200,
            imgWidth: 300,
            imgTstamp: '20200101120000',
            pageTstamp: '20200101120000',
            pageURL: 'http://example.com/',
            pageTitle: 'Página de Teste',
            collection: 'test-collection',
            imgDigest: 'sha1:ABCDEF1234567890',
            pageHost: 'example.com',
            pageImages: 1,
            safe: 'on',
        },
    ],
};

// Timestamps must be older than 1 year to pass the embargo filter in cdxFilter
const cdxSearchFixture = [
    {
        url: 'http://arquivo.pt/', // NOSONAR — fixture data, not a real request
        timestamp: '20200101120000',
        status: '200',
        digest: 'sha1:ABCDEF1234567890ABCDEF',
        mimetype: 'text/html',
    },
    {
        url: 'http://arquivo.pt/sobre', // NOSONAR — fixture data, not a real request
        timestamp: '20210601080000',
        status: '200',
        digest: 'sha1:BCDEF1234567890ABCDEF0',
        mimetype: 'text/html',
    },
];

// Return a suggestion that differs from the query so the "did you mean" block is rendered and audited
PageSearchApiRequest.mockImplementation(() => ({
    get: (requestData, callback) => callback(pageSearchFixture),
    withSpellcheck: (data) => data,
    getSuggestion: (apiData, requestData) => `${requestData.get('q')} sugestão`,
    suggest: (requestData, callback) => callback(`${requestData.get('q')} sugestão`),
    sanitizeRequestData: (data) => data,
}));

ImageSearchApiRequest.mockImplementation(() => ({
    get: (requestData, callback) => callback(imageSearchFixture),
    sanitizeRequestData: (data) => data,
}));

CDXSearchApiRequest.mockImplementation(() => ({
    get: (requestData, callback) => callback(cdxSearchFixture),
}));

SuggestionApi.mockImplementation(() => ({
    getSuggestion: (query, lang, callback) => callback(`${query} sugestão`),
}));

// The ArchivePageNow backend logging request never leaves the test
global.fetch = jest.fn().mockResolvedValue({});

expect.extend(toHaveNoViolations);

const app = require('../../app');

const WCAG_OPTIONS = {
    runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
    },
};

async function getHtml(url) {
    const res = await request(app).get(url);
    // Otherwise an error page (e.g. from a stale API mock) would be audited instead
    expect(res.status).toBe(200);
    return res.text;
}

async function testA11y(url) {
    const results = await axe(await getHtml(url), WCAG_OPTIONS);
    expect(results).toHaveNoViolations();
}

describe('Accessibility – WCAG 2.1 AA', () => {
    describe('Pages (no API dependency)', () => {
        it('/ – homepage',                          () => testA11y('/'));
        it('/pages – page search landing',           () => testA11y('/pages'));
        it('/images – image search landing',         () => testA11y('/images'));
        it('/page/search – results page shell',      () => testA11y('/page/search?q=portugal'));
        it('/image/search – results page shell',     () => testA11y('/image/search?q=portugal'));
        it('/url/search – URL history page shell',   () => testA11y('/url/search?q=arquivo.pt'));
        it('/page/advanced/search – advanced page search',  () => testA11y('/page/advanced/search'));
        it('/image/advanced/search – advanced image search', () => testA11y('/image/advanced/search'));
        it('/services/archivepagenow – archive page now form', () => testA11y('/services/archivepagenow'));
        it('/services/archivepagenow/save – form with an invalid URL error', () => testA11y('/services/archivepagenow/save?url=not%20a%20url'));
    });

    describe('Site header', () => {
        // The main menu and its submenus are hidden when a page loads, and axe leaves out
        // what is hidden: they are shown for the audit.
        it('/ – the main menu, with the Aparência, Pages and Images entries expanded', async () => {
            const doc = new DOMParser().parseFromString(await getHtml('/'), 'text/html');
            const menu = doc.querySelector('#aru-main-menu');
            [menu, ...menu.querySelectorAll('[hidden]')].forEach((element) => { element.hidden = false; });
            menu.querySelectorAll('[aria-expanded]').forEach((button) => button.setAttribute('aria-expanded', 'true'));
            expect(menu.querySelectorAll('#aru-appearance-menu input[type="radio"]').length).toBeGreaterThan(0);

            const results = await axe(doc.documentElement.outerHTML, WCAG_OPTIONS);
            expect(results).toHaveNoViolations();
        });
    });

    describe('Dialogs (the partials public/js loads into the modal)', () => {
        it('/partials/modal-image-details – the image details, with its technical details', () => testA11y('/partials/modal-image-details?l=pt'));
        // public/js/datepicker.js writes the title, which names the date field, when it opens the picker.
        it('/partials/modal-datepicker – the date picker', async () => {
            const doc = new DOMParser().parseFromString(await getHtml('/partials/modal-datepicker?l=pt'), 'text/html');
            doc.querySelector('#modal-datepicker-title').textContent = 'Desde:';

            const results = await axe(doc.documentElement.outerHTML, WCAG_OPTIONS);
            expect(results).toHaveNoViolations();
        });
    });

    describe('Partials (mocked API responses)', () => {
        it('/partials/pages-search-results – page search results',  () => testA11y('/partials/pages-search-results?q=portugal'));
        it('/partials/images-search-results – image search results', () => testA11y('/partials/images-search-results?q=portugal'));
        it('/partials/url-search-results – URL search results',      () => testA11y('/partials/url-search-results?q=arquivo.pt'));
        it('/partials/url-search-results – URL search results, as a table', () => testA11y('/partials/url-search-results?q=arquivo.pt&viewMode=table'));
        it('/partials/url-search-results – URL search results, as a calendar', () => testA11y('/partials/url-search-results?q=arquivo.pt&viewMode=calendar'));
    });
});
