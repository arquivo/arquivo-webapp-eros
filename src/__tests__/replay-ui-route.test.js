'use strict';

// GET /replay-ui/replay-ui.js and replay-ui.css (src/replay-ui/index.js), the files
// framed pywb and /wayback load, and /ui/header.js and header.css (src/ui/index.js), the
// webapp pages' header. What they do is in replay-ui-client.test.js and site-header.test.js.

jest.mock('../../src/apis/page-search-api');
jest.mock('../../src/apis/image-search-api');
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');

const request = require('supertest');
const app = require('../../app');

describe('GET /replay-ui/replay-ui.js', () => {
    it('sends the script, revalidated on each load', async () => {
        const response = await request(app).get('/replay-ui/replay-ui.js');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toMatch(/^application\/javascript/);
        expect(response.headers['cache-control']).toBe('no-cache');
        expect(response.headers.etag).toBeDefined();
        expect(response.text).toMatch(/^\/\*! Arquivo\.pt replay UI\. Icons: Font Awesome Free .* CC BY 4\.0\) \*\//);
    });

    it('answers 304 when the script did not change', async () => {
        const first = await request(app).get('/replay-ui/replay-ui.js');
        const second = await request(app).get('/replay-ui/replay-ui.js').set('If-None-Match', first.headers.etag);

        expect(second.status).toBe(304);
    });

    it('sends the stylesheet', async () => {
        const response = await request(app).get('/replay-ui/replay-ui.css');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toMatch(/^text\/css/);
        expect(response.headers['cache-control']).toBe('no-cache');
        expect(response.text).toContain('.aru-frame');
    });
});

describe('GET /ui/header.js and header.css', () => {
    it.each([
        ['/ui/header.js', /^application\/javascript/, 'initHeader'],
        ['/ui/header.css', /^text\/css/, '.aru-menu'],
    ])('sends %s, revalidated on each load', async (url, type, content) => {
        const response = await request(app).get(url);

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toMatch(type);
        expect(response.headers['cache-control']).toBe('no-cache');
        expect(response.text).toContain(content);
    });
});
