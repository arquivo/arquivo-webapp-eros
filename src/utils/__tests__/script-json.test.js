'use strict';

const scriptJson = require('../script-json');

describe('scriptJson', () => {
    it('escapes what could end the <script> element or open a comment in it', () => {
        const json = scriptJson({ url: 'http://example.com/</script><!--&' }); // NOSONAR — fixture data

        expect(json).not.toMatch(/[<>&]/);
        expect(json).toContain(String.raw`\u003c/script\u003e\u003c!--\u0026`);
    });

    it('escapes the line and paragraph separators', () => {
        expect(scriptJson('a\u2028b\u2029c')).toBe(String.raw`"a\u2028b\u2029c"`);
    });

    it('is read back as the same value', () => {
        const value = { urls: ['http://example.com/?a=1&b=<2>'], captures: [['20050312101112', 0]], text: 'Março\u2028' }; // NOSONAR — fixture data

        expect(JSON.parse(scriptJson(value))).toEqual(value);
    });
});
