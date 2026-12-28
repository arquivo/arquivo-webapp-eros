'use strict';

// Characterizes GET /wayback/*/<terms>: the whole path after '/wayback/*/' is the
// query, so a URL with slashes in it goes to the URL search as typed, anything
// else to the page search, and neither reaches the replay route (/wayback/*url).

jest.mock('../../src/apis/page-search-api');
jest.mock('../../src/apis/image-search-api');
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');
jest.mock('../wayback', () => jest.fn((req, res) => res.send('replay')));

const request = require('supertest');
const wayback = require('../wayback');
const app = require('../../app');

// Fail fast instead of hanging Jest if a request never gets a response
const REQUEST_TIMEOUT_MS = 2000;
const get = (path) => request(app).get(path).timeout(REQUEST_TIMEOUT_MS);

describe('GET /wayback/*/<terms>', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it.each([
        ['/wayback/*/example.com', 'example.com'],
        ['/wayback/*/http://example.com/a/b/', 'http://example.com/a/b/'],
    ])('%s redirects to the URL search for the whole URL', async (path, url) => {
        const res = await get(path);

        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/url/search?' + new URLSearchParams({ q: url }));
        expect(wayback).not.toHaveBeenCalled();
    });

    it('renders the page search for terms that are not a URL', async () => {
        const res = await get('/wayback/*/jane%20doe');

        expect(res.status).toBe(200);
        expect(res.text).toContain('jane doe');
        expect(wayback).not.toHaveBeenCalled();
    });

    it('leaves a timestamp path to the replay route', async () => {
        const res = await get('/wayback/20200101000000/http://example.com/');

        expect(res.text).toBe('replay');
        expect(wayback).toHaveBeenCalledTimes(1);
    });
});
