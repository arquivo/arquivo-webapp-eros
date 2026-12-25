'use strict';

const { test, expect } = require('../../fixtures');
const { THEMES } = require('../../theme');

// The site header is fixed at the top of the window, and below 768px the advanced
// searches start under it: their forms leave room for it above their first label
// (public/css/styles-advanced-search.css), so that the label is drawn below the header,
// not hidden under it, in every theme and at every width.

const PAGES = ['/page/advanced/search', '/image/advanced/search'];
const WIDTHS = [320, 412, 416, 600, 767, 768, 1280];

/**
 * Runs in the page. The form's first label, if the element at the middle of its first
 * line, as drawn, isn't the label or inside it: what covers it there.
 */
function firstLabelCovered() {
    const label = document.querySelector('form.advanced-search-form label');
    const line = label.getClientRects()[0];
    const top = document.elementFromPoint(line.left + Math.min(10, line.width / 2), line.top + line.height / 2);
    return label.contains(top) ? null : `covered by ${top?.tagName.toLowerCase()}${top?.className ? `.${top.className}` : ''}`;
}

for (const theme of THEMES) {
    test.describe(`the ${theme} theme`, () => {
        test.use({ theme });

        for (const path of PAGES) {
            test(`the first label of ${path} is below the site header at every width`, async ({ page }) => {
                const covered = [];
                for (const width of WIDTHS) {
                    await page.setViewportSize({ width, height: 700 });
                    await page.goto(path);
                    const problem = await page.evaluate(firstLabelCovered);
                    if (problem) {
                        covered.push(`${width}px: ${problem}`);
                    }
                }

                expect(covered).toEqual([]);
            });
        }
    });
}
