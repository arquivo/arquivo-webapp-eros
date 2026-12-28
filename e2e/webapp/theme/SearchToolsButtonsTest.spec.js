'use strict';

const { test, expect } = require('../../fixtures');
const { THEMES } = require('../../theme');

// The search tools buttons under the search field (Páginas, Imagens, Narrativa and
// Pesquisa avançada, views/templates/fragments/search-tools-buttons.ejs) share a row. A
// theme changes their font (`--aru-font-family-base`), so in every theme, on the
// narrowest screens, none may cover another or go past the row: the ones that don't fit
// wrap. The relevance annotation mode (?annotate=true, public/js/annotate.js) puts its
// own buttons in the row, before the advanced search.

const PAGES = [
    (language) => `/?l=${language}`,
    (language) => `/page/search?q=fccn&l=${language}`,
    (language) => `/image/search?q=fccn&l=${language}`,
    (language) => `/url/search?q=fccn.pt&l=${language}`,
];
const WIDTHS = [280, 320, 360];
const ANNOTATION_PAGES = ['/page/search?q=fccn&annotate=true', '/image/search?q=fccn&annotate=true'];
const ANNOTATION_WIDTHS = [280, 320, 360, 768];

/**
 * Runs in the page. Each visible button of the row that covers another or goes past the
 * row's sides, and by how much.
 */
function buttonsOutOfPlace() {
    const row = document.querySelector('section#search-tools-buttons');
    const bounds = row.getBoundingClientRect();
    const buttons = [...row.querySelectorAll('button')]
        .filter((button) => button.getClientRects().length > 0)
        .map((button) => ({ name: button.textContent.trim(), box: button.getBoundingClientRect() }));
    const problems = [];
    for (const { name, box } of buttons) {
        if (box.left < bounds.left - 0.5 || box.right > bounds.right + 0.5) {
            problems.push(`"${name}" goes past the row (${box.left.toFixed(1)}–${box.right.toFixed(1)} in ${bounds.left.toFixed(1)}–${bounds.right.toFixed(1)})`);
        }
    }
    for (const [index, first] of buttons.entries()) {
        for (const second of buttons.slice(index + 1)) {
            const across = Math.min(first.box.right, second.box.right) - Math.max(first.box.left, second.box.left);
            const down = Math.min(first.box.bottom, second.box.bottom) - Math.max(first.box.top, second.box.top);
            if (across > 0.5 && down > 0.5) {
                problems.push(`"${first.name}" and "${second.name}" overlap by ${across.toFixed(1)}px`);
            }
        }
    }
    return problems;
}

for (const theme of THEMES) {
    test.describe(`the ${theme} theme`, () => {
        test.use({ theme });

        for (const language of ['pt', 'en']) {
            test(`keeps the search tools buttons apart and in their row on narrow screens (${language})`, async ({ page }) => {
                const problems = [];
                for (const width of WIDTHS) {
                    await page.setViewportSize({ width, height: 653 });
                    for (const path of PAGES) {
                        const url = path(language);
                        await page.goto(url);
                        await expect(page.locator('section#search-tools-buttons button').first()).toBeVisible();
                        problems.push(...(await page.evaluate(buttonsOutOfPlace)).map((problem) => `${width}px ${url}: ${problem}`));
                    }
                }
                expect(problems).toEqual([]);
            });
        }

        test('keeps the search tools buttons apart and in their row in the annotation mode', async ({ page }) => {
            const problems = [];
            for (const width of ANNOTATION_WIDTHS) {
                await page.setViewportSize({ width, height: 653 });
                for (const url of ANNOTATION_PAGES) {
                    await page.goto(url);
                    await expect(page.locator('#clearAnnotationsButton button')).toBeVisible();
                    problems.push(...(await page.evaluate(buttonsOutOfPlace)).map((problem) => `${width}px ${url}: ${problem}`));
                }
            }
            expect(problems).toEqual([]);
        });
    });
}
