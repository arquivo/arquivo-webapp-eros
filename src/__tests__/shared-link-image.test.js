'use strict';

// The og:image of a shared link is an absolute URL on the site's origin: backend.url's
// scheme, host and port only, never its credentials or path (src/utils/site-origin.js).

jest.mock('../../src/apis/page-search-api');
jest.mock('../../src/apis/image-search-api');
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');

const mockLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
jest.mock('../logger', () => jest.fn(() => mockLogger));

const request = require('supertest');
const { siteOrigin } = require('../utils/site-origin');

const IMAGE_PATH = '/img/arquivo-ai2-logo.png';

// The app, loaded with the given backend.url.
const appWith = (backendUrl) => {
    let app;
    jest.isolateModules(() => {
        require('config').set('backend.url', backendUrl);
        app = require('../../app');
    });
    return app;
};

const ogImage = (html) => /<meta property="og:image" content="([^"]*)"/.exec(html)[1];

describe('siteOrigin', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it.each([
        ['https://arquivo.pt', 'https://arquivo.pt'],
        ['https://arquivo.pt/', 'https://arquivo.pt'],
        ['http://localhost:4100/some/path?q=1#x', 'http://localhost:4100'],
        ['https://user:secret@arquivo.example:8443/private/path', 'https://arquivo.example:8443'],
    ])('gives the origin of %s', (backendUrl, origin) => {
        expect(siteOrigin(backendUrl, mockLogger)).toBe(origin);
        expect(mockLogger.warn).not.toHaveBeenCalled();
    });

    it.each([
        ['malformed', 'not a url:secret'],
        ['not http(s)', 'ftp://user:secret@arquivo.example/'],
        ['empty', ''],
        ['undefined', undefined],
    ])('is empty and warns without the value when backend.url is %s', (_name, backendUrl) => {
        expect(siteOrigin(backendUrl, mockLogger)).toBe('');
        expect(mockLogger.warn).toHaveBeenCalledTimes(1);
        expect(mockLogger.warn.mock.calls[0].join(' ')).not.toContain('secret');
    });
});

describe('the image of a shared link', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        // Each app loads its translations asynchronously and the pages are requested
        // before they have loaded: i18n-node-yaml warns of every missing one.
        jest.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('is the Arquivo.pt + AI² lockup, on the origin of backend.url only', async () => {
        const app = appWith('https://user:secret@arquivo.example:8443/private/path');

        for (const path of ['/services/archivepagenow', '/no-such-page']) {
            const page = await request(app).get(path);

            expect(ogImage(page.text)).toBe(`https://arquivo.example:8443${IMAGE_PATH}`);
            expect(page.text).not.toContain('secret');
            expect(page.text).not.toContain('user:');
            expect(page.text).not.toContain('/private/path');
        }

        const image = await request(app).get(IMAGE_PATH);
        expect(image.status).toBe(200);
        expect(image.headers['content-type']).toBe('image/png');
    });

    it('is root-relative when backend.url is malformed, and the app still starts', async () => {
        const app = appWith('not a url:secret');

        const page = await request(app).get('/no-such-page');

        expect(ogImage(page.text)).toBe(IMAGE_PATH);
        expect(page.text).not.toContain('secret');
        expect(mockLogger.warn).toHaveBeenCalledWith(expect.stringContaining('backend.url'));
        expect(JSON.stringify(mockLogger.warn.mock.calls)).not.toContain('secret');
    });
});
