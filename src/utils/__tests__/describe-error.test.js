'use strict';

const describeError = require('../describe-error');

describe('describeError', () => {
    it('gives the name and codes of an error, never its message', () => {
        const err = Object.assign(new Error('request to https://example.com/?email=jane.doe@example.pt failed'),
            { name: 'FetchError', type: 'system', code: 'ECONNREFUSED', errno: 'ECONNREFUSED' });

        expect(describeError(err)).toBe('name: "FetchError", type: "system", code: "ECONNREFUSED", errno: "ECONNREFUSED"');
    });

    it('gives the syscall and HTTP status when there are', () => {
        const err = Object.assign(new TypeError('x'), { syscall: 'open', status: 400 });

        expect(describeError(err)).toBe('name: "TypeError", syscall: "open", status: "400"');
    });

    it('gives the response status of an error that keeps the response, e.g. a Google Sheets one', () => {
        // Shaped like ky's HTTPError, which google-spreadsheet throws
        const err = Object.assign(new Error('Request failed with status code 403 Forbidden: POST https://sheets.example/…'),
            { name: 'HTTPError', response: { status: 403, url: 'https://sheets.example/…' }, request: {}, options: {} });

        expect(describeError(err)).toBe('name: "HTTPError", response status: 403');
    });

    it('ignores a response status that is not a number', () => {
        const err = Object.assign(new Error('x'), { response: { status: 'jane.doe@example.pt' } });

        expect(describeError(err)).toBe('name: "Error"');
    });

    it('gives the type of an object without any of the fields', () => {
        expect(describeError({})).toBe('type: object');
        expect(describeError({ message: 'jane.doe@example.pt' })).toBe('type: object');
    });

    it('describes the cause, where fetch keeps the reason it failed', () => {
        // Shaped like what fetch rejects with when the connection is refused
        const err = new TypeError('fetch failed', {
            cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:1'),
                { code: 'ECONNREFUSED', errno: -111, syscall: 'connect', address: '127.0.0.1', port: 1 })
        });

        expect(describeError(err)).toBe('name: "TypeError", '
            + 'cause: (name: "Error", code: "ECONNREFUSED", errno: "-111", syscall: "connect")');
    });

    it('describes a cause that is not an error by its type', () => {
        expect(describeError(new Error('x', { cause: 'jane.doe@example.pt' })))
            .toBe('name: "Error", cause: (type: string)');
    });

    it('stops following a cause chain that loops', () => {
        const err = new Error('x');
        err.cause = err;

        expect(describeError(err)).toBe('name: "Error", cause: (name: "Error", cause: (name: "Error", '
            + 'cause: (name: "Error")))');
    });

    it('escapes control characters in the fields', () => {
        const err = Object.assign(new Error('x'), { code: 'A\r\nB' });

        expect(describeError(err)).toBe('name: "Error", code: "A\\u000d\\u000aB"');
    });

    it('gives only the type of a value that is not an object', () => {
        expect(describeError('jane.doe@example.pt')).toBe('type: string');
        expect(describeError(undefined)).toBe('type: undefined');
        expect(describeError(null)).toBe('type: object');
    });
});
