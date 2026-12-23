'use strict';

// CitationSaver was discontinued: /services/citationsaver redirects to the short link of
// the page that explains it, in the language of the request.

jest.mock('../../src/apis/page-search-api');
jest.mock('../../src/apis/image-search-api');
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');

const request = require('supertest');
const app = require('../../app');

const PT_TARGET = 'https://arquivo.pt/citationsaver';
const EN_TARGET = 'https://arquivo.pt/citationsaver?l=en';

describe('/services/citationsaver', () => {
    it.each([
        ['', PT_TARGET],
        ['?l=pt', PT_TARGET],
        ['?l=en', EN_TARGET],
    ])('redirects a GET of /services/citationsaver%s', async (query, target) => {
        const res = await request(app).get('/services/citationsaver' + query);

        expect(res.status).toBe(303);
        expect(res.headers.location).toBe(target);
    });

    it.each([
        ['pt_PT', PT_TARGET],
        ['en_GB', EN_TARGET],
    ])('follows the language of the i18n cookie %s', async (locale, target) => {
        const res = await request(app).get('/services/citationsaver').set('Cookie', 'i18n=' + locale);

        expect(res.headers.location).toBe(target);
    });

    it('redirects a form submission with 303, so it is followed with GET', async () => {
        const res = await request(app).post('/services/citationsaver?l=en')
            .type('form')
            .send({ url: 'https://example.com/', email: 'jane.doe@example.pt' });

        expect(res.status).toBe(303);
        expect(res.headers.location).toBe(EN_TARGET);
    });

    it('redirects a multipart upload without reading it', async () => {
        const res = await request(app).post('/services/citationsaver')
            .attach('file', Buffer.from('%PDF-1.4'), 'document.pdf');

        expect(res.status).toBe(303);
        expect(res.headers.location).toBe(PT_TARGET);
    });
});
