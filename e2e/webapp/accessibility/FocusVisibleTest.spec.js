'use strict';

const { test, expect } = require('../../fixtures');
const { AUDITED_PAGES, openAuditedPage } = require('../../audited-pages');
const { parseColour, contrastRatio, hex, layersAt, backdrop } = require('../../contrast');

// Every Tab stop shows a focus indicator (SC 2.4.7): an outline, with at least 3:1
// against what is drawn around it (SC 1.4.11), measured against the backgrounds drawn
// along it. The audited pages are Tabbed through as they load, and what opens over
// them from where it opens. The archived page in the replay iframe is not part of it.

// /pages and /images are the homepage.
const PAGES = AUDITED_PAGES.filter((audited) => !audited.sameAsHomepage);
const audited = (name) => AUDITED_PAGES.find((candidate) => candidate.name === name);

// What opens over the pages: only its own Tab stops are checked.
const OPENED = [
    {
        name: 'the date picker',
        within: '.jquery-modal',
        // Mobile projects open the AnyPicker wheels instead, a touch widget.
        desktopOnly: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('homepage'));
            await page.locator('#start-year').click();
        },
    },
    {
        name: 'the main menu',
        within: '#aru-main-menu',
        open: async ({ page }) => {
            await openAuditedPage(page, audited('homepage'));
            await page.locator('.aru-menu-button').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the image details',
        within: '.jquery-modal',
        open: async ({ page }) => {
            await openAuditedPage(page, audited('image search results'));
            await page.locator('.image-card a.results-image').first().click();
        },
    },
    {
        name: 'the search on site dialog of the replay page',
        within: 'dialog[open]',
        open: async ({ replayUi }) => {
            await replayUi.goto(audited('replay').path);
            await replayUi.openOptions();
            await replayUi.option('Search on site').click();
        },
    },
];

// More than any of these pages has.
const MAX_TAB_STOPS = 200;

// Background images, by the colour drawn where an outline is: the date slider's boxes
// are calendar.svg, filled with one blue; the search field's magnifier.svg is an icon
// at its left end, away from every outline, over the field's own background colour.
const IMAGES = { 'calendar.svg': '#1c73ba', 'magnifier.svg': null };

/**
 * Runs in the page. The focused element's outline and box, or null once focus has left
 * the page or come back to an element it was on. An element outside `within`, or the
 * iframe of the replay page while focus is in the archived page, gives { skip: true }.
 */
function focusedControl(within) {
    const element = document.activeElement;
    window.focusStops ??= new WeakSet();
    if (!element || element === document.body || window.focusStops.has(element)) {
        return null;
    }
    window.focusStops.add(element);
    if (element.tagName === 'IFRAME' || (within && !element.closest(within))) {
        return { skip: true };
    }
    element.scrollIntoView({ block: 'center' });
    for (const animation of element.getAnimations()) {
        animation.finish();
    }
    const style = getComputedStyle(element);
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const name = [element.tagName.toLowerCase(), element.id && `#${element.id}`,
        ...[...element.classList].map((name) => `.${name}`)].join('');
    const text = (element.getAttribute('aria-label') || element.textContent || element.value || '').trim().slice(0, 30);
    // The area the outline can be drawn in: the viewport, cut by every ancestor that
    // clips what overflows it and that the element's containing blocks go through. A
    // fixed element is only cut by the viewport; the root's overflow is the viewport's.
    const shown = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    let position = style.position;
    for (let node = element.parentElement; node !== document.documentElement && position !== 'fixed'; node = node.parentElement) {
        const nodeStyle = getComputedStyle(node);
        const positioned = nodeStyle.position !== 'static' || nodeStyle.transform !== 'none';
        if (position === 'absolute' && !positioned) {
            continue;
        }
        if (nodeStyle.overflow !== 'visible') {
            const edges = node.getBoundingClientRect();
            const clipLeft = edges.left + node.clientLeft;
            const clipTop = edges.top + node.clientTop;
            shown.left = Math.max(shown.left, clipLeft);
            shown.top = Math.max(shown.top, clipTop);
            shown.right = Math.min(shown.right, clipLeft + node.clientWidth);
            shown.bottom = Math.min(shown.bottom, clipTop + node.clientHeight);
        }
        position = nodeStyle.position;
    }
    return {
        name: `${name}${text ? ` "${text}"` : ''}`,
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
        outlineOffset: Number.parseFloat(style.outlineOffset),
        outlineColour: style.outlineColor,
        box: { left, top, right, bottom },
        viewport: { width: innerWidth, height: innerHeight },
        shown,
    };
}

// Points along the middle of the outline's band, at a quarter, half and three
// quarters of each side, leaving out those off screen. A point an ancestor cuts off
// (overflow: hidden) is { cut: true }.
function outlinePoints({ box, outlineOffset, outlineWidth, viewport, shown }) {
    const out = outlineOffset + outlineWidth / 2;
    const [left, top, right, bottom] = [box.left - out, box.top - out, box.right + out, box.bottom + out];
    const along = (from, to) => [0.25, 0.5, 0.75].map((share) => from + (to - from) * share);
    const within = (area) => ({ x, y }) => x >= area.left && y >= area.top && x < area.right && y < area.bottom;
    const onScreen = within({ left: 0, top: 0, right: viewport.width, bottom: viewport.height });
    const drawn = within(shown);
    return [
        ...along(top, bottom).flatMap((y) => [{ x: left, y }, { x: right, y }]),
        ...along(left, right).flatMap((x) => [{ x, y: top }, { x, y: bottom }]),
    ].filter(onScreen).map((point) => (drawn(point) ? point : { ...point, cut: true }));
}

// What is wrong with a Tab stop's indicator, or null. Three quarters of the outline's
// points at least have to be drawn with 3:1: an outline may cross a thin line, such as
// the date slider's range, or lose one side to an edge that clips it, but not more.
async function indicatorProblem(page, stop) {
    if (stop.box.right <= stop.box.left || stop.box.bottom <= stop.box.top) {
        return 'is not rendered';
    }
    if (stop.outlineStyle === 'none' || stop.outlineWidth < 1) {
        return `has no outline (outline: ${stop.outlineStyle} ${stop.outlineWidth}px)`;
    }
    const outline = parseColour(stop.outlineColour);
    const points = outlinePoints(stop);
    if (points.length === 0) {
        return 'has its outline off screen';
    }
    const low = [];
    for (const point of points) {
        if (point.cut) {
            low.push('cut off by an ancestor that clips its overflow');
            continue;
        }
        const behind = backdrop(await page.evaluate(layersAt, point), IMAGES);
        if (!behind) {
            return `has an outline over a background image at ${point.x},${point.y}`;
        }
        const ratio = contrastRatio(outline, behind);
        if (ratio < 3) {
            low.push(`${hex(outline)} on ${hex(behind)} = ${ratio.toFixed(2)}:1`);
        }
    }
    return low.length * 4 > points.length
        ? `has ${low.length} of ${points.length} points of its outline below 3:1 (${[...new Set(low)].join('; ')})`
        : null;
}

// Tabs through the page from where focus is, and returns how many Tab stops it found
// and what is wrong with their indicators.
async function tabThrough(page, within = null) {
    const problems = [];
    let stops = 0;
    // The element focused before the first Tab, such as a field a dialog focuses.
    let stop = await page.evaluate(focusedControl, within);
    for (let press = 0; press < MAX_TAB_STOPS; press++) {
        if (stop && !stop.skip) {
            stops++;
            const problem = await indicatorProblem(page, stop);
            if (problem) {
                problems.push(`${stop.name} ${problem}`);
            }
        }
        await page.keyboard.press('Tab');
        stop = await page.evaluate(focusedControl, within);
        if (!stop) {
            break;
        }
    }
    return { stops, problems };
}

for (const shown of PAGES) {
    test(`every Tab stop of the ${shown.name} (${shown.path}) shows a focus indicator with 3:1 contrast`, async ({ page }) => {
        await openAuditedPage(page, shown);

        const { stops, problems } = await tabThrough(page);

        expect(stops).toBeGreaterThan(1);
        expect(problems).toEqual([]);
    });
}

for (const { name, within, open, desktopOnly } of OPENED) {
    test(`every Tab stop of ${name} shows a focus indicator with 3:1 contrast`, async ({ page, replayUi, isMobile }) => {
        test.skip(desktopOnly && isMobile, 'opens a touch widget on mobile');
        await open({ page, replayUi });
        await page.locator(within).first().waitFor();

        const { stops, problems } = await tabThrough(page, within);

        expect(stops).toBeGreaterThan(0);
        expect(problems).toEqual([]);
    });
}
