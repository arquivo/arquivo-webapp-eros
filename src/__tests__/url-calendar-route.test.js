'use strict';

const request = require('supertest');

// Mock API modules before app is loaded
jest.mock('../../src/apis/cdx-api');
jest.mock('../../src/apis/suggestion-api');

const CDXSearchApiRequest = require('../../src/apis/cdx-api');
const SuggestionApi = require('../../src/apis/suggestion-api');

// An archived URL is text from outside: this one tries to end the data's <script> element
const HOSTILE_URL = 'http://example.com/</script><script>alert(1)</script>'; // NOSONAR — fixture data, not a real request

// Timestamps older than 1 year, so they pass the embargo in filter-cdx
let cdxReply;
const CAPTURES = [
    { url: 'http://example.com/', timestamp: '20050312101112', status: '200', digest: 'A' }, // NOSONAR — fixture data
    { url: 'https://example.com/', timestamp: '20050312231500', status: '200', digest: 'B' },
    { url: 'http://example.com/', timestamp: '20071224080000', status: '200', digest: 'C' }, // NOSONAR — fixture data
];

CDXSearchApiRequest.mockImplementation(() => ({
    get: (_data, cb) => cb(cdxReply),
}));

SuggestionApi.mockImplementation(() => ({
    getSuggestion: (query, _lang, cb) => cb(query),
}));

const app = require('../../app');

function calendarData(html) {
    const doc = new (require('jsdom').JSDOM)(html).window.document;
    return JSON.parse(doc.getElementById('url-calendar-data').textContent);
}

describe('GET /partials/url-search-results?viewMode=calendar', () => {
    beforeEach(() => {
        cdxReply = CAPTURES.map((capture) => ({ ...capture }));
    });

    it('renders the calendar partial with the Calendar button selected', async () => {
        const res = await request(app).get('/partials/url-search-results?q=example.com&viewMode=calendar');

        expect(res.status).toBe(200);
        expect(res.text).toContain('id="calendar-results-container"');
        expect(res.text).toMatch(/id="replay-calendar-button" type="submit"\s+disabled/);
        expect(res.text).toMatch(/id="replay-list-button" type="submit"\s+>/);
    });

    it('writes each URL once and every version as [timestamp, URL index], oldest first', async () => {
        const res = await request(app).get('/partials/url-search-results?q=example.com&viewMode=calendar');
        const data = calendarData(res.text);

        expect(data.urls).toEqual(['http://example.com/', 'https://example.com/']); // NOSONAR — fixture data
        expect(data.captures).toEqual([['20050312101112', 0], ['20050312231500', 1], ['20071224080000', 0]]);
    });

    it('writes the labels in the language of the request', async () => {
        const pt = calendarData((await request(app).get('/partials/url-search-results?q=example.com&viewMode=calendar&l=pt')).text);
        const en = calendarData((await request(app).get('/partials/url-search-results?q=example.com&viewMode=calendar&l=en')).text);

        expect(pt.labels.months).toHaveLength(12);
        expect(pt.labels.months[2]).toBe('Março');
        expect(en.labels.months[2]).toBe('March');
        expect(pt.labels.weekdays).toEqual(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']);
        expect(en.labels.weekdaysLong[0]).toBe('Monday');
        expect(en.labels.versions).toBe('versions');
    });

    it('keeps an archived URL holding </script> inside the data', async () => {
        cdxReply.push({ url: HOSTILE_URL, timestamp: '20080101000000', status: '200', digest: 'D' });

        const res = await request(app).get('/partials/url-search-results?q=example.com&viewMode=calendar');

        expect(res.text).not.toContain('<script>alert(1)');
        expect(calendarData(res.text).urls).toContain(HOSTILE_URL);
    });

    it('shows the not-found message when there are no versions', async () => {
        cdxReply = [];

        const res = await request(app).get('/partials/url-search-results?q=example.com&viewMode=calendar');

        expect(res.status).toBe(200);
        expect(res.text).not.toContain('url-calendar-data');
    });
});

// The form of the Calendar button: where it goes and what it sends
function calendarForm(html, selector) {
    const doc = new (require('jsdom').JSDOM)(html).window.document;
    const form = doc.querySelector(selector);
    return {
        action: form.getAttribute('action'),
        fields: Object.fromEntries([...form.querySelectorAll('input[type="hidden"]')].map((input) => [input.name, input.value])),
        label: form.querySelector('button').textContent.trim(),
        disabled: form.querySelector('button').disabled,
        icon: form.querySelector('button .fa-calendar-days') !== null,
    };
}

describe('Calendar button of the list and table views', () => {
    beforeEach(() => {
        cdxReply = CAPTURES.map((capture) => ({ ...capture }));
    });

    it.each(['list', 'table'])('the %s view has an enabled Calendar button that searches the same URL as a calendar', async (viewMode) => {
        const res = await request(app).get(`/partials/url-search-results?q=example.com&viewMode=${viewMode}&l=en`);

        const form = calendarForm(res.text, 'form#replay-calendar');
        expect(form).toMatchObject({ action: '/url/search', label: 'Calendar', disabled: false, icon: true });
        expect(form.fields).toMatchObject({ q: 'example.com', viewMode: 'calendar', l: 'en' });
    });

    it('names the button in Portuguese', async () => {
        const res = await request(app).get('/partials/url-search-results?q=example.com&viewMode=list&l=pt');

        expect(calendarForm(res.text, 'form#replay-calendar').label).toBe('Calendário');
    });
});

describe('GET /partials/replay-nav: the Calendar entry of the replay versions list', () => {
    beforeEach(() => {
        cdxReply = CAPTURES.map((capture) => ({ ...capture }));
    });

    it.each([['en', 'Calendar'], ['pt', 'Calendário']])('in %s, sends the page URL to the URL search as a calendar, after the Table entry', async (language, label) => {
        const res = await request(app)
            .get(`/partials/replay-nav?url=${encodeURIComponent('http://example.com/')}&timestamp=20050312101112&l=${language}`); // NOSONAR — fixture data

        expect(res.status).toBe(200);
        const form = calendarForm(res.text, '#replay-calendar form');
        expect(form).toMatchObject({ action: '/url/search', label, icon: true });
        expect(form.fields).toEqual({ q: 'http://example.com/', viewMode: 'calendar' }); // NOSONAR — fixture data
        expect(res.text.indexOf('id="replay-table"')).toBeLessThan(res.text.indexOf('id="replay-calendar"'));
    });
});

