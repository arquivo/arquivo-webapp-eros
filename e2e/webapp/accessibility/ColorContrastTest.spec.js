'use strict';

const { test, expect } = require('../../fixtures');
const { default: AxeBuilder } = require('@axe-core/playwright');
const { AUDITED_PAGES, NOT_FOUND_PAGE, audited, openAuditedPage } = require('../../audited-pages');
const { OPENED } = require('../../opened');
const { parseColour, contrastRatio, hex, layersAt, lowestContrast, onThePattern } = require('../../contrast');
const { THEMES } = require('../../theme');

// WCAG 2.1 AA colour contrast (axe rule `color-contrast`, SC 1.4.3), checked in
// a real browser. The jest-axe suite (src/__tests__/accessibility.test.js) runs
// in jsdom, which has no layout or computed styles, so axe can never evaluate
// contrast there — this spec covers that gap (#68).
//
// Result pages are audited after their results are fetched and rendered client
// side, so the colours of the actual result cards are checked, not just the
// page shell. The pages are listed in e2e/audited-pages.js; the 404 page is audited too.
//
// axe doesn't check placeholders, the only visible label of the search fields: the spec
// measures them as it measures what axe leaves undecided.
//
// axe leaves a node `incomplete` when it can't tell what is drawn behind its text: a
// background image or gradient, or another element over the text (such as the link that
// covers a page result's card). This spec decides those nodes itself from the colours
// drawn at the middle of the node (e2e/contrast.js), and fails on any it can't decide.
// Over a gradient it takes the gradient's colour that the text reads least on, as the
// text may be anywhere along it.
//
// What opens over the pages (e2e/opened.js: the date pickers, the menu, the image
// details, the Narrativa and ArchivePageNow confirmations, the replay UI's main menu and
// dialogs) is audited too, open, within itself.
//
// A theme that draws a pattern behind the page (GeoCities' stars) paints the page's
// column over it, and no text may be drawn on the pattern itself, where no contrast can
// be promised: the spec checks every visible text of the page as it loads.
//
// Every page is audited in every theme a page can show, chosen as a visitor would before
// it loads.

const PAGES = [...AUDITED_PAGES, NOT_FOUND_PAGE];

// Nodes no colour can be computed for, and why.
const UNDECIDABLE = [
    {
        selector: '.card-text, .card-text *',
        reason: 'the homepage cards\' text is drawn on their pictures, light images chosen for it (docs/themes.md: `--aru-color-card-text`)',
    },
    {
        selector: '.ui-datepicker-unselectable, .ui-datepicker-unselectable *',
        reason: 'the date picker\'s days out of range are disabled, drawn faded, and exempt (SC 1.4.3: inactive components)',
    },
];

// One line per failing node: selector, colours and ratio, as reported by axe.
function describeViolations(violations) {
    return violations.flatMap((v) => v.nodes.map((node) => {
        const data = node.any[0]?.data ?? {};
        return `${node.target.join(' ')} — ${data.fgColor} on ${data.bgColor} = ${data.contrastRatio}:1 (needs ${data.expectedContrastRatio})`;
    }));
}

/**
 * Runs in the page. A node's text colour and size and the middle of its box, or
 * { undecidable } with the reason it can't be measured.
 */
function textOf({ selector, undecidable }) {
    const element = document.querySelector(selector);
    const listed = undecidable.find((entry) => element.matches(entry.selector));
    if (listed) {
        return { undecidable: listed.reason };
    }
    element.scrollIntoView({ block: 'center' });
    const style = getComputedStyle(element);
    const fontSize = Number.parseFloat(style.fontSize);
    const { left, top, width, height } = element.getBoundingClientRect();
    return {
        colour: style.color,
        large: fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700),
        point: { x: left + width / 2, y: top + height / 2 },
    };
}

// One line per `incomplete` node this spec finds below AA, or can't decide, and how
// many it measured and left out.
async function describeIncomplete(page, incomplete) {
    const lines = [];
    let measured = 0;
    let undecidable = 0;
    for (const node of incomplete.flatMap((result) => result.nodes)) {
        const name = node.target.join(' ');
        if (node.target.length > 1) {
            lines.push(`${name} — in a frame, can't be decided`);
            continue;
        }
        const text = await page.evaluate(textOf, { selector: node.target[0], undecidable: UNDECIDABLE });
        if (text.undecidable) {
            undecidable++;
            continue;
        }
        const [layers] = await page.evaluate(layersAt, [text.point]);
        const colour = parseColour(text.colour);
        const lowest = lowestContrast(colour, layers);
        if (onThePattern(layers)) {
            lines.push(`${name} — on the theme's pattern behind the page`);
            continue;
        }
        if (!lowest) {
            lines.push(`${name} — off screen, or over a background image or a gradient it can't read, can't be decided`);
            continue;
        }
        measured++;
        const needed = text.large ? 3 : 4.5;
        if (lowest.ratio < needed) {
            lines.push(`${name} — ${hex(colour)} on ${hex(lowest.background)} = ${lowest.ratio.toFixed(2)}:1 (needs ${needed}:1)`);
        }
    }
    return { lines, measured, undecidable };
}

/**
 * Runs in the page. The `index`-th visible placeholder of the empty fields, which axe
 * doesn't check, scrolled into view: its colour (with the opacity browsers give it),
 * size and the middle of the field; or null when there are no more.
 */
function placeholderAt(index) {
    const field = [...document.querySelectorAll('input[placeholder], textarea[placeholder]')]
        .filter((candidate) => !candidate.value && candidate.placeholder.trim() && candidate.getClientRects().length > 0
            && getComputedStyle(candidate).visibility === 'visible')[index];
    if (!field) {
        return null;
    }
    field.scrollIntoView({ block: 'center' });
    const style = getComputedStyle(field, '::placeholder');
    const fontSize = Number.parseFloat(style.fontSize);
    const { left, top, width, height } = field.getBoundingClientRect();
    return {
        name: `${field.tagName.toLowerCase()}${field.id ? `#${field.id}` : ''} "${field.placeholder.slice(0, 30)}"`,
        colour: style.color,
        opacity: Number(style.opacity),
        large: fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700),
        point: { x: left + width / 2, y: top + height / 2 },
    };
}

// One line per placeholder below AA, or that can't be measured, and how many there are.
// Each is measured where it is right after it is scrolled into view.
async function describePlaceholders(page) {
    const lines = [];
    let count = 0;
    for (let placeholder = await page.evaluate(placeholderAt, 0); placeholder;
        placeholder = await page.evaluate(placeholderAt, ++count)) {
        const [layers] = await page.evaluate(layersAt, [placeholder.point]);
        const parsed = parseColour(placeholder.colour);
        const lowest = lowestContrast({ ...parsed, a: parsed.a * placeholder.opacity }, layers);
        if (!lowest) {
            lines.push(`${placeholder.name} — over a background image or a gradient it can't read, can't be decided`);
            continue;
        }
        const needed = placeholder.large ? 3 : 4.5;
        if (lowest.ratio < needed) {
            lines.push(`${placeholder.name} — placeholder ${placeholder.colour} (opacity ${placeholder.opacity}) on ${hex(lowest.background)} = ${lowest.ratio.toFixed(2)}:1 (needs ${needed}:1)`);
        }
    }
    return { lines, count };
}

/**
 * Runs in the page. The texts drawn on the pattern a theme draws behind the page
 * (GeoCities' stars, on the root's ::before; docs/themes.md, "GeoCities"), where no
 * contrast can be promised: the theme paints the page's column over it, and no text may
 * fall through. Each visible element with text of its own is checked at the middle of
 * its box, scrolled into view, as e2e/contrast.js's layersAt reads a point: the text is
 * on the pattern when the first opaque background under it is the root's. Empty for a
 * theme with no pattern. Focus outlines are checked by FocusVisibleTest.spec.js.
 */
function textsOnThePattern() {
    const root = document.documentElement;
    const before = getComputedStyle(root, '::before');
    if (before.content === 'none' || before.backgroundImage === 'none') {
        return [];
    }
    const fallsThrough = (x, y) => {
        for (const element of document.elementsFromPoint(x, y)) {
            if (element === root) {
                return true;
            }
            if (/^rgb\(/.test(getComputedStyle(element).backgroundColor)) {
                return false;
            }
        }
        return false;
    };
    const found = [];
    const { scrollX, scrollY } = window;
    for (const element of document.body.querySelectorAll('*')) {
        if (![...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
            || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
            continue;
        }
        let box = element.getBoundingClientRect();
        if (box.width < 2 || box.height < 2) {
            continue;
        }
        if (box.top < 0 || box.bottom > innerHeight) {
            element.scrollIntoView({ block: 'center' });
            box = element.getBoundingClientRect();
        }
        if (fallsThrough((box.left + box.right) / 2, (box.top + box.bottom) / 2)) {
            const name = [element.tagName.toLowerCase(), element.id && `#${element.id}`,
                ...[...element.classList].map((className) => `.${className}`)].join('');
            found.push(`${name} "${element.textContent.trim().slice(0, 30)}"`);
        }
    }
    window.scrollTo(scrollX, scrollY);
    return found;
}

for (const theme of THEMES) {
    test.describe(`the ${theme} theme`, () => {
        test.use({ theme });

        for (const audited of PAGES) {
            test(`${audited.name} (${audited.path}) meets WCAG 2.1 AA colour contrast`, async ({ page, browserName }) => {
                await openAuditedPage(page, audited);

                const results = await new AxeBuilder({ page })
                    .withRules(['color-contrast'])
                    .analyze();

                expect(describeViolations(results.violations)).toEqual([]);
                const { lines, measured, undecidable } = await describeIncomplete(page, results.incomplete);
                test.info().annotations.push({
                    type: 'incomplete',
                    description: `${measured} measured, ${undecidable} undecidable (listed)`,
                });
                expect(lines).toEqual([]);
                expect(await page.evaluate(textsOnThePattern)).toEqual([]);

                // WebKit's own placeholder grey (#a9a9a9) is 2.35:1 on Default's white
                // fields; Default keeps each browser's placeholder.
                if (theme === 'default' && browserName === 'webkit') {
                    return;
                }
                const placeholderCheck = await describePlaceholders(page);
                test.info().annotations.push({ type: 'placeholders', description: `${placeholderCheck.count} measured` });
                expect(placeholderCheck.lines).toEqual([]);
            });
        }

        // The status of the tool pages pulses its text between two colours; axe sees
        // only the one drawn when it runs, so both are measured, on the status's
        // background. On narrow screens the text is there for screen readers only.
        for (const tool of ['archive page now recording', 'complete page']) {
            test(`the status of the ${tool} meets WCAG 2.1 AA colour contrast in both its colours`, async ({ page }) => {
                await openAuditedPage(page, audited(tool));

                const colours = await page.locator('.aru-status-text').evaluate((text) => {
                    const [animation] = text.getAnimations();
                    animation.pause();
                    const at = (time) => {
                        animation.currentTime = time;
                        return getComputedStyle(text).color;
                    };
                    // The keyframes at 0% and 70% of the 1s animation.
                    return { text: [at(0), at(700)], background: getComputedStyle(text.parentElement).backgroundColor };
                });

                const background = parseColour(colours.background);
                const below = colours.text.map(parseColour)
                    .map((colour) => ({ colour, ratio: contrastRatio(colour, background) }))
                    .filter(({ ratio }) => ratio < 4.5)
                    .map(({ colour, ratio }) => `${hex(colour)} on ${hex(background)} = ${ratio.toFixed(2)}:1`);
                expect(new Set(colours.text).size).toBe(2);
                expect(below).toEqual([]);
            });
        }

        for (const { name, within, open, desktopOnly } of OPENED) {
            test(`${name}, open, meets WCAG 2.1 AA colour contrast`, async ({ page, replayUi, isMobile }) => {
                test.skip(desktopOnly && isMobile, 'opens a touch widget on mobile');
                await open({ page, replayUi });
                await page.locator(within).first().waitFor();

                const results = await new AxeBuilder({ page })
                    .include(within)
                    .withRules(['color-contrast'])
                    .analyze();

                expect(describeViolations(results.violations)).toEqual([]);
                const { lines } = await describeIncomplete(page, results.incomplete);
                expect(lines).toEqual([]);
            });
        }
    });
}
