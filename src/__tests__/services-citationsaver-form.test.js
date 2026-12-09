'use strict';

// GET /services/citationsaver renders the form with an information notice and no
// checkbox to tick before submitting.

jest.mock('../../src/apis/page-search-api');
jest.mock('../../src/apis/image-search-api');
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');
jest.mock('../spreadsheet-client');

const request = require('supertest');
const app = require('../../app');
const { translationsLoaded } = require('./helpers/citationsaver-app.cjs');

describe('GET /services/citationsaver (the form)', () => {
    beforeAll(() => translationsLoaded(app));

    it.each([
        ['pt', 'Os dados submetidos são tratados para permitir a identificação e preservação das ligações no Arquivo.pt. Caso o utilizador forneça o seu endereço de correio eletrónico, este poderá ser utilizado para comunicar o resultado da preservação dos conteúdos submetidos.',
            'Mais informações nos <a class="learn-more" href="https://arquivo.pt/citationsaver-privacidade" target="_blank" rel="noopener">termos da proteção de dados</a>.'],
        ['en', 'The submitted data are processed to identify and preserve the links on Arquivo.pt. If you provide your email address, it may be used to inform you of the outcome of the preservation of the submitted content.',
            'More information in the <a class="learn-more" href="https://arquivo.pt/citationsaver-privacy" target="_blank" rel="noopener">data protection terms</a>.'],
    ])('shows the information notice and the privacy link in "%s"', async (language, processing, privacy) => {
        const res = await request(app).get(`/services/citationsaver?l=${language}`);

        expect(res.status).toBe(200);
        expect(res.text).toContain('<div id="citation-saver-notice" class="citation-saver-notice">');
        expect(res.text).toContain(`<p>${processing}</p>`);
        expect(res.text).toContain(`<p>${privacy}</p>`);
    });

    it('describes the URL, file and text fields with the notice', async () => {
        const res = await request(app).get('/services/citationsaver');

        expect(res.text).toContain('<input type="text" name="url" id="input-url-url" aria-describedby="citation-saver-notice">');
        expect(res.text).toContain('<button id="input-file-button" class="button" type="button" aria-describedby="citation-saver-notice">');
        expect(res.text).toContain('<textarea id="input-text-text" name="text" aria-describedby="citation-saver-notice"></textarea>');
    });

    it('has no checkbox to tick before submitting', async () => {
        const res = await request(app).get('/services/citationsaver');

        expect(res.text).not.toContain('type="checkbox"');
        expect(res.text).not.toContain('required');
    });
});
