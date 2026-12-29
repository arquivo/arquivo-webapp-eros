'use strict';

const urlCalendarData = require('../url-calendar-data');

describe('urlCalendarData', () => {
    it('lists each URL once, in the order they first appear, and each version as [timestamp, URL index]', () => {
        const data = urlCalendarData([
            { url: 'http://example.com/', timestamp: '20050312101112', status: '200', digest: 'A' }, // NOSONAR — fixture data
            { url: 'https://example.com/', timestamp: '20050312231500', status: '200', digest: 'B' },
            { url: 'http://example.com/', timestamp: '20071224080000', status: '301', digest: 'C' }, // NOSONAR — fixture data
        ]);

        expect(data).toEqual({
            urls: ['http://example.com/', 'https://example.com/'], // NOSONAR — fixture data
            captures: [['20050312101112', 0], ['20050312231500', 1], ['20071224080000', 0]],
        });
    });

    it('is empty without versions', () => {
        expect(urlCalendarData([])).toEqual({ urls: [], captures: [] });
    });
});
