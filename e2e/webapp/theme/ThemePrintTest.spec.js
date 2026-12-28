'use strict';

const { test, expect } = require('../../fixtures');
const { NOT_FOUND_PAGE, audited, openAuditedPage } = require('../../audited-pages');
const { parseColour, contrastRatio, hex } = require('../../contrast');
const { THEMES, storeChoice } = require('../../theme');

// The themes apply to the screen only (docs/themes.md, "Printing"): printed, a page in
// any theme is printed as in Default, with the browser's colour scheme, and its text and
// links read on white paper. The site header's bar is left out: it is drawn for its
// blue background, which browsers don't print by default.

const PAGES = [audited('homepage'), audited('page search results'), audited('archive page now'), NOT_FOUND_PAGE];
const WHITE = parseColour('rgb(255, 255, 255)');

/**
 * Runs in the page. The colour scheme of <html> and the colours of the text the page
 * prints, each once, outside the site header's bar.
 */
function printedColours() {
    const colours = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const element = node.parentElement;
        if (node.textContent.trim() && !element.closest('.aru-top, script, style, noscript, template')
            && element.checkVisibility({ visibilityProperty: true })) {
            colours.add(getComputedStyle(element).color);
        }
    }
    return { scheme: getComputedStyle(document.documentElement).colorScheme, colours: [...colours].sort() };
}

// Opens a page in a theme, as printed, and returns what printedColours reads.
async function printed(page, shown, theme) {
    await storeChoice(page, theme);
    await page.emulateMedia({ media: 'print' });
    await openAuditedPage(page, shown);
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    return page.evaluate(printedColours);
}

for (const theme of THEMES) {
    test.describe(`the ${theme} theme, printed`, () => {
        for (const shown of PAGES) {
            const title = theme === 'default' ? 'with text and links' : 'as Default does, with text and links';
            test(`prints the ${shown.name} (${shown.path}) ${title} that read on white`, async ({ page }) => {
                const inTheme = await printed(page, shown, theme);

                if (theme !== 'default') {
                    expect(inTheme).toEqual(await printed(page, shown, 'default'));
                }
                expect(inTheme.scheme).toBe('normal');
                expect(inTheme.colours.length).toBeGreaterThan(0);
                const below = inTheme.colours.map(parseColour)
                    .map((colour) => ({ colour, ratio: contrastRatio(colour, WHITE) }))
                    .filter(({ ratio }) => ratio < 4.5)
                    .map(({ colour, ratio }) => `${hex(colour)} on white = ${ratio.toFixed(2)}:1`);
                expect(below).toEqual([]);
            });
        }

        test('prints the logo for a light page on the not-found page', async ({ page }) => {
            await storeChoice(page, theme);
            await page.emulateMedia({ media: 'print' });
            await openAuditedPage(page, NOT_FOUND_PAGE);

            await expect(page.locator('#logo-arquivo')).toBeVisible();
            await expect(page.locator('#logo-arquivo')).toHaveAttribute('src', '/img/arquivo-ai2-logo.svg');
            await expect(page.locator('#logo-arquivo-white')).toBeHidden();
        });
    });
}
