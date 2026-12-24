'use strict';

const { test, expect } = require('../../fixtures');
const { THEME_IDS } = require('../../../src/ui/theme');

// The boxes of the date slider (views/templates/fragments/search-tools-date-slider.ejs)
// show a year, and a day and month under it, in a box of a fixed size. A theme changes
// their font (`--aru-font-family-field`), so in every theme each line has to fit its box:
// with a two-digit day and every month, in PT and EN, on the search pages and the
// advanced search. "system" shows one of the others, so it is left out.
const THEMES = THEME_IDS.filter((id) => id !== 'system');

// Start and end dates (from, to) that show every month with its longest day.
const RANGES = [
    ['20010131', '20010228'], ['20020331', '20020430'], ['20030531', '20030630'],
    ['20040731', '20040831'], ['20050930', '20051031'], ['20061130', '20061231'],
];
const PAGES = [
    (from, to, language) => `/page/search?q=fccn&from=${from}&to=${to}&l=${language}`,
    (from, to, language) => `/page/advanced/search?from=${from}&to=${to}&l=${language}`,
];

/**
 * Runs in the page. Each date box line that doesn't fit its box on one line, with its
 * text and why: it wraps onto another line, or it is wider than the box.
 */
function linesThatDontFit() {
    const canvas = document.createElement('canvas').getContext('2d');
    return [...document.querySelectorAll('section#search-tools-date-slider input.calendar-year-input, section#search-tools-date-slider input.calendar-day-month-input')]
        .filter((input) => input.getClientRects().length > 0)
        .flatMap((input) => {
            const style = getComputedStyle(input);
            const height = input.getBoundingClientRect().height;
            const { whiteSpace } = input.style;
            input.style.whiteSpace = 'nowrap';
            const oneLine = input.getBoundingClientRect().height;
            input.style.whiteSpace = whiteSpace;
            canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
            const width = canvas.measureText(input.value).width;
            const room = input.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
            const problems = [];
            if (height > oneLine) problems.push(`wraps (${height}px, one line is ${oneLine}px)`);
            if (width > room) problems.push(`is ${width.toFixed(1)}px wide in ${room}px`);
            return problems.map((problem) => `${input.id} "${input.value}" ${problem}`);
        });
}

for (const theme of THEMES) {
    test.describe(`the ${theme} theme`, () => {
        test.use({ theme });

        for (const language of ['pt', 'en']) {
            test(`fits each line of the date boxes on one line, for every month (${language})`, async ({ page }) => {
                const problems = [];
                for (const [from, to] of RANGES) {
                    for (const path of PAGES) {
                        const url = path(from, to, language);
                        await page.goto(url);
                        await expect(page.locator('#end-day-month')).toBeVisible();
                        problems.push(...(await page.evaluate(linesThatDontFit)).map((problem) => `${url}: ${problem}`));
                    }
                }
                expect(problems).toEqual([]);
            });
        }
    });
}
