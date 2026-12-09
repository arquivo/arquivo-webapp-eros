/** @jest-environment jsdom */
/* global DOMParser */

'use strict';

// The cookie notice of the replay header, rendered with the translations the app uses.
// The template is rendered directly with EJS, so no replay request is made.

const path = require('node:path');
const ejs = require('ejs');
const timestampToText = require('../utils/timestamp-to-text');
const isValidUrl = require('../utils/is-valid-url');

const ROOT = path.join(__dirname, '../..');
const VIEWS = path.join(ROOT, 'views');

// The i18n setup of src/locale.js.
const i18n = require('i18n-node-yaml')({
    translationFolder: path.join(ROOT, 'translations'),
    locales: ['en_GB', 'pt_PT'],
    defaultLocale: 'pt_PT',
});

async function renderNotice(locale) {
    await i18n.ready;
    const url = 'https://example.com/';
    const timestamp = '20230101120000';
    const html = await ejs.renderFile(path.join(VIEWS, 'templates/header/header-replay.ejs'), {
        ...i18n.api(locale),
        utils: { timestampToText, isValidUrl },
        config: { get: () => '' },
        requestedPage: { url, timestamp, fullUrl: `${timestamp}/${url}` },
        apiData: {},
        requestData: new URLSearchParams({ url, timestamp }),
    }, { views: [VIEWS] });
    return new DOMParser().parseFromString(html, 'text/html');
}

describe('replay cookie notice', () => {
    it.each([
        ['pt_PT', 'Está a consultar uma página arquivada. A sua reprodução pode gerar cookies no navegador. Para mais informações, consulte a nossa Política de Cookies.',
            'Política de Cookies', 'https://arquivo.pt/cookies-politica', 'Entendi'],
        ['en_GB', 'You are viewing an archived page. Replaying it may create cookies in your browser. For more information, see our Cookie Policy.',
            'Cookie Policy', 'https://arquivo.pt/cookies-policy', 'Got it'],
    ])('shows the notice, the policy link and the close button in %s', async (locale, text, linkText, linkUrl, close) => {
        const doc = await renderNotice(locale);
        const link = doc.querySelector('#cookie-notice-link');

        expect(doc.querySelector('#cookie-notice-text').textContent).toBe(text);
        expect(link.textContent).toBe(linkText);
        expect(link.getAttribute('href')).toBe(linkUrl);
        expect(doc.querySelector('#cookie-notice-close').textContent).toBe(close);
    });
});
