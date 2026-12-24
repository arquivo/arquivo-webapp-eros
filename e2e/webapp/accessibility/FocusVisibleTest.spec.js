'use strict';

const { test, expect } = require('../../fixtures');
const { AUDITED_PAGES, SNAPSHOT_PAGES, openAuditedPage } = require('../../audited-pages');
const { parseColour, contrastRatio, hex, layersAt, backdrop } = require('../../contrast');

// Every Tab stop shows a focus indicator (SC 2.4.7): an outline, with at least 3:1
// against what is drawn around it (SC 1.4.11), measured against the backgrounds drawn
// along it, as it is and with the pointer over the control. The audited pages, the 404
// page and the URL search table are Tabbed through as they load, and what opens over
// them from where it opens; a modal dialog or menu keeps the focus while it is open, so
// its walk goes round it without leaving it (SC 2.1.2, 2.4.3). The archived page in the
// replay iframe is not part of it.

const audited = (name) => [...AUDITED_PAGES, ...SNAPSHOT_PAGES].find((candidate) => candidate.name === name);

// /pages and /images are the homepage.
const PAGES = [
    ...AUDITED_PAGES.filter((page) => !page.sameAsHomepage),
    audited('not found'),
    { name: 'URL search table', path: '/url/search?q=fccn.pt&viewMode=table', ready: 'table td a' },
];

// What opens over the pages: only its own Tab stops are checked. Those that keep the
// focus (trapped) are checked to: their walk never leaves them and ends back at a stop.
const OPENED = [
    {
        name: 'the date picker',
        within: '.jquery-modal',
        trapped: true,
        // Mobile projects open the AnyPicker wheels instead, a touch widget.
        desktopOnly: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('homepage'));
            await page.locator('#start-year').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the date picker in a narrow window',
        within: '.jquery-modal',
        trapped: true,
        desktopOnly: true,
        open: async ({ page }) => {
            // A desktop window at 400% zoom, without a touch screen.
            await page.setViewportSize({ width: 320, height: 180 });
            await openAuditedPage(page, audited('homepage'));
            await page.locator('#end-day-month').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the date picker on a month with today',
        within: '.jquery-modal',
        trapped: true,
        desktopOnly: true,
        open: async ({ page }) => {
            // Today in the start date's month (August 1991), so the picker shows today's
            // day, highlighted, beside the selected one.
            await page.clock.setFixedTime(new Date('1991-08-20T12:00:00Z'));
            await openAuditedPage(page, audited('homepage'));
            await page.locator('#start-year').click();
        },
    },
    {
        name: 'the main menu',
        within: '#aru-main-menu',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('homepage'));
            await page.locator('.aru-menu-button').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the main menu with its Aparência entry expanded',
        within: '#aru-main-menu',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('homepage'));
            await page.locator('.aru-menu-button').focus();
            await page.keyboard.press('Enter');
            await page.locator('#menu-appearance > button').focus();
            await page.keyboard.press('Enter');
            await page.locator('#aru-appearance-menu').waitFor();
        },
    },
    {
        name: 'the image details',
        within: '.jquery-modal',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('image search results'));
            await page.locator('.image-card a.results-image').first().focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the image technical details',
        // What they cover is inert: Tab goes round them, their close button and the
        // arrows beside the modal.
        within: '#modal-window-image-technical-details, #close-modal-tecnhical, .image-navigation-button',
        trapped: true,
        open: async ({ page }) => {
            await openAuditedPage(page, audited('image search results'));
            await page.locator('.image-card a.results-image').nth(1).focus();
            await page.keyboard.press('Enter');
            await page.locator('#image-details-button').focus();
            await page.keyboard.press('Enter');
        },
    },
    {
        name: 'the main menu of the replay page with its Aparência entry expanded',
        within: '#aru-main-menu',
        trapped: true,
        open: async ({ replayUi }) => {
            await replayUi.goto(audited('replay').path);
            await replayUi.menuButton.focus();
            await replayUi.page.keyboard.press('Enter');
            await replayUi.page.locator('#menu-appearance > button').focus();
            await replayUi.page.keyboard.press('Enter');
            await replayUi.page.locator('#aru-appearance-menu').waitFor();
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

/**
 * Runs in the page. The focused element's outline and box, or { end } once focus has
 * left the page or come back to an element it was on (unless `again`, to read the same
 * element once more). An element outside `within`, or the iframe of the replay page
 * while focus is in the archived page, gives { skip: true }.
 */
function focusedControl({ within, again = false }) {
    const element = document.activeElement;
    window.focusStops ??= new WeakSet();
    if (!element || element === document.body) {
        return { end: 'left the page' };
    }
    if (!again && element.tagName !== 'IFRAME') {
        if (window.focusStops.has(element)) {
            return { end: 'back at a stop' };
        }
        window.focusStops.add(element);
    }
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
    // fixed element is only cut by the viewport; the root's overflow is the viewport's;
    // overflow doesn't apply to inline boxes and to the rows and row groups of a table.
    const NO_OVERFLOW = /^(inline|table-row|table-row-group|table-header-group|table-footer-group)$/;
    const shown = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    let position = style.position;
    for (let node = element.parentElement; node !== document.documentElement && position !== 'fixed'; node = node.parentElement) {
        const nodeStyle = getComputedStyle(node);
        const positioned = nodeStyle.position !== 'static' || nodeStyle.transform !== 'none';
        if (position === 'absolute' && !positioned) {
            continue;
        }
        if (nodeStyle.overflow !== 'visible' && !NO_OVERFLOW.test(nodeStyle.display)) {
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

/**
 * Runs in the page, after the walk. The page's last control in document order, and
 * whether Tab stopped on it: a walk that ends before it was held back (SC 2.1.2). Links
 * count only where the browser stopped on some (Safari doesn't by default).
 */
function lastControl() {
    const stops = window.focusStops ?? new WeakSet();
    const controls = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
        .filter((element) => element.tabIndex >= 0 && !element.disabled && element.type !== 'hidden'
            && element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible');
    const links = controls.some((element) => element.tagName === 'A' && stops.has(element));
    const last = controls.filter((element) => links || element.tagName !== 'A').at(-1);
    return { name: last?.outerHTML.slice(0, 80), reached: !last || stops.has(last) };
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

// What is wrong with a Tab stop's indicator, or null. No point of the outline may be cut
// off by an ancestor that clips its overflow. Three quarters of its points at least
// need 3:1: SC 1.4.11 asks for 3:1 against the adjacent colours where the indicator is
// needed to see the focus, and an outline that crosses a thin line (the date slider's
// range runs through the handles) still shows all around the control.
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
    const cut = points.filter((point) => point.cut).length;
    if (cut > 0) {
        return `has ${cut} of ${points.length} points of its outline cut off by an ancestor that clips its overflow`;
    }
    const low = [];
    const layers = await page.evaluate(layersAt, points);
    for (const [index, point] of points.entries()) {
        const behind = backdrop(layers[index]);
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

// Tabs through the page from where focus is, and returns how many Tab stops it found,
// what is wrong with their indicators, with and without the pointer over them, how many
// were outside `within`, and why the walk ended.
async function tabThrough(page, within = null) {
    const problems = [];
    let stops = 0;
    let outside = 0;
    // The element focused before the first Tab, such as a field a dialog focuses.
    let stop = await page.evaluate(focusedControl, { within });
    if (stop.end) {
        stop = { skip: true };
    }
    for (let press = 0; press < MAX_TAB_STOPS && !stop.end; press++) {
        if (!stop.skip) {
            stops++;
            const problem = await indicatorProblem(page, stop);
            if (problem) {
                problems.push(`${stop.name} ${problem}`);
            }
            await page.mouse.move((stop.box.left + stop.box.right) / 2, (stop.box.top + stop.box.bottom) / 2);
            const hovered = await page.evaluate(focusedControl, { within, again: true });
            const hoverProblem = !hovered.skip && !hovered.end && await indicatorProblem(page, hovered);
            if (hoverProblem) {
                problems.push(`${stop.name} while hovered ${hoverProblem}`);
            }
            await page.mouse.move(0, 0);
        }
        await page.keyboard.press('Tab');
        stop = await page.evaluate(focusedControl, { within });
        if (stop.skip) {
            outside++;
        }
    }
    return { stops, problems, outside, end: stop.end };
}

for (const shown of PAGES) {
    test(`every Tab stop of the ${shown.name} (${shown.path}) shows a focus indicator with 3:1 contrast`, async ({ page }) => {
        await openAuditedPage(page, shown);

        const { stops, problems } = await tabThrough(page);

        expect(stops).toBeGreaterThan(1);
        expect(problems).toEqual([]);
        expect(await page.evaluate(lastControl)).toMatchObject({ reached: true });
    });
}

for (const { name, within, trapped, open, desktopOnly } of OPENED) {
    test(`every Tab stop of ${name} shows a focus indicator with 3:1 contrast`, async ({ page, replayUi, isMobile }) => {
        test.skip(desktopOnly && isMobile, 'opens a touch widget on mobile');
        await open({ page, replayUi });
        await page.locator(within).first().waitFor();

        const { stops, problems, outside, end } = await tabThrough(page, within);

        expect(stops).toBeGreaterThan(0);
        expect(problems).toEqual([]);
        if (trapped) {
            expect({ outside, end }).toEqual({ outside: 0, end: 'back at a stop' });
        }
    });
}
