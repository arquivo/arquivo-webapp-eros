'use strict';

jest.mock('../../src/apis/page-search-api');
jest.mock('../../src/apis/image-search-api');
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');

const request = require('supertest');
const app = require('../../app');

describe('Development CORS', () => {
    it('allows any origin on the partials', async () => {
        const res = await request(app).get('/partials/modal-datepicker').set('Origin', 'http://fccn.pt');
        expect(res.headers['access-control-allow-origin']).toBe('*');
    });

    it('answers preflight requests', async () => {
        const res = await request(app)
            .options('/partials/replay-nav')
            .set('Origin', 'http://fccn.pt')
            .set('Access-Control-Request-Method', 'GET');
        expect(res.status).toBe(204);
        expect(res.headers['access-control-allow-origin']).toBe('*');
    });
});
