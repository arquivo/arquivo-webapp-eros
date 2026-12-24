'use strict';

const path = require('node:path');
const { devices } = require('@playwright/test');
const { test, expect } = require('../../fixtures');
const { SNAPSHOT_PAGES, openAuditedPage } = require('../../audited-pages');

// The computed styles of every rendered element of the snapshot pages, at a desktop
// and a mobile viewport, compared with the JSON snapshots next to this file. What it
// sees and when the snapshots may be updated: docs/themes.md. With SCREENSHOTS=1 it
// also saves a full-page screenshot of each page in test-results/screenshots/.

// Properties a theme token can affect, directly or through inheritance.
const PROPERTIES = [
    'color', 'background-color', 'background-image',
    ...['top', 'right', 'bottom', 'left'].flatMap((side) => ['color', 'style', 'width'].map((part) => `border-${side}-${part}`)),
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
    'outline-color', 'outline-style', 'outline-width',
    'box-shadow', 'text-shadow', 'text-decoration-color', 'text-decoration-line',
    'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing',
    'opacity', 'fill', 'stroke', 'caret-color', 'accent-color', 'filter',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'display', 'visibility',
];

const pick = (options) => Object.fromEntries(['viewport', 'userAgent', 'deviceScaleFactor', 'isMobile', 'hasTouch']
    .map((option) => [option, options[option]]));

const VIEWPORTS = {
    desktop: pick(devices['Desktop Chrome']),
    mobile: pick(devices['Pixel 7']),
};

// The pages' scripts see this date, so what they derive from today (such as the years
// of the search impact graph) is the same on every run.
const NOW = new Date('2026-06-15T12:00:00Z');

// Inherited properties are recorded where they differ from the parent's value, and
// properties that follow the text colour where they differ from it.
const INHERITED = [
    'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing',
    'visibility', 'caret-color', 'fill', 'stroke', 'text-shadow', 'accent-color',
];
const CURRENT_COLOR = [
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'outline-color', 'text-decoration-color', 'caret-color',
];

/**
 * Runs in the page. Returns { "<element path>": { property: value } } for every
 * rendered element and ::before/::after, in document order, with the values that differ
 * from where they come from: the parent's value for an inherited property, the
 * element's own colour for a property that follows it, and otherwise the browser's
 * default for that kind of element. Margins and paddings are computed values from the
 * Typed OM (`auto`, not the pixels it resolves to), and are left out for
 * ::before/::after, which have no Typed OM. Elements with display: none are left out
 * with their content, and so is the content of iframes.
 */
async function collectStyles({ properties, inherited, currentColor }) {
    // Animations and transitions end where they would stop; endless ones go back to
    // their start.
    for (const animation of document.getAnimations()) {
        if (animation.effect?.getComputedTiming().endTime === Infinity) {
            animation.cancel();
        } else {
            animation.finish();
        }
    }

    const SKIP = new Set(['head', 'script', 'style', 'link', 'meta', 'title', 'noscript', 'template']);
    const BOX = /^(margin|padding)-/;
    // An element's values, or a pseudo-element's when there is no element.
    const read = (style, element) => {
        const typed = element?.computedStyleMap();
        return Object.fromEntries(properties
            .filter((property) => typed || !BOX.test(property))
            .map((property) => [property, typed && BOX.test(property)
                ? typed.get(property).toString()
                : style.getPropertyValue(property).replaceAll(location.origin, '')]));
    };

    const name = (element) => {
        let text = element.localName;
        if (element.id) {
            text += `#${element.id}`;
        }
        for (const className of element.classList) {
            text += `.${className}`;
        }
        const same = [...element.parentElement?.children ?? []].filter((child) => child.localName === element.localName);
        if (same.length > 1) {
            text += `:nth-of-type(${same.indexOf(element) + 1})`;
        }
        return text;
    };

    const found = [];
    const walk = (element, parent) => {
        if (SKIP.has(element.localName)) {
            return;
        }
        const style = getComputedStyle(element);
        if (style.display === 'none') {
            return;
        }
        const item = { key: parent ? `${parent.key} > ${name(element)}` : name(element), element, parent, values: read(style, element) };
        found.push(item);
        for (const pseudo of ['::before', '::after']) {
            const pseudoStyle = getComputedStyle(element, pseudo);
            if (pseudoStyle.content !== 'none' && pseudoStyle.display !== 'none') {
                found.push({ key: item.key + pseudo, parent: item, values: read(pseudoStyle) });
            }
        }
        for (const child of element.children) {
            walk(child, item);
        }
    };
    walk(document.documentElement, null);

    // The defaults: each kind of element in an empty page.
    const frame = document.createElement('iframe');
    frame.srcdoc = '<!doctype html><html><head></head><body></body></html>';
    await new Promise((resolve) => {
        frame.addEventListener('load', resolve, { once: true });
        document.body.append(frame);
    });
    const blank = frame.contentDocument;
    const defaults = new Map();
    const defaultsOf = (element) => {
        const kind = element ? `${element.namespaceURI} ${element.localName}` : 'pseudo';
        if (!defaults.has(kind)) {
            let probe;
            if (element?.localName === 'html') {
                probe = blank.documentElement;
            } else if (element?.localName === 'body') {
                probe = blank.body;
            } else {
                probe = element ? blank.createElementNS(element.namespaceURI, element.localName) : blank.createElement('span');
                blank.body.append(probe);
            }
            defaults.set(kind, read(frame.contentWindow.getComputedStyle(probe), element && probe));
        }
        return defaults.get(kind);
    };

    const result = {};
    for (const { key, element, parent, values } of found) {
        const base = defaultsOf(element);
        result[key] = Object.fromEntries(Object.entries(values).filter(([property, value]) => {
            if (currentColor.includes(property) && value === values.color) {
                return false;
            }
            const from = inherited.includes(property) && parent ? parent.values : base;
            return value !== from[property];
        }));
    }
    frame.remove();
    return result;
}

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'One set of snapshots, taken with the chromium project');
});

for (const [viewportName, options] of Object.entries(VIEWPORTS)) {
    test.describe(viewportName, () => {
        test.use(options);

        for (const audited of SNAPSHOT_PAGES) {
            test(`${audited.name} (${audited.path}) keeps its computed styles`, async ({ page }, testInfo) => {
                const file = `${slug(audited.name)}-${viewportName}`;
                await page.clock.install({ time: NOW });
                await openAuditedPage(page, audited);
                await page.evaluate(() => document.fonts.ready);

                const styles = await page.evaluate(collectStyles,
                    { properties: PROPERTIES, inherited: INHERITED, currentColor: CURRENT_COLOR });

                if (process.env.SCREENSHOTS) {
                    await page.screenshot({
                        path: path.join(testInfo.project.outputDir, 'screenshots', `${file}.png`),
                        fullPage: true,
                        animations: 'disabled',
                        caret: 'hide',
                    });
                }
                expect(JSON.stringify(styles, null, 1)).toMatchSnapshot(`${file}.json`);
            });
        }
    });
}
