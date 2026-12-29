'use strict';

const { test, expect } = require('../../fixtures');

// The versions list of the replay UI on wide screens: the splitter between it and the
// archived page resizes it when dragged and hides it when tapped, and the tab on the left edge shows
// it again. The width and the hidden list are kept for the next replay pages.
const WAYBACK_EXAMPLE = '/wayback/19961013145650/http://www.fccn.pt/';

test.beforeEach(async ({ isMobile }, testInfo) => {
    const narrow = testInfo.title.startsWith('narrow screens');
    test.skip(isMobile !== narrow, narrow ? 'A narrow screen test' : 'The versions list is shown on wide screens only');
});

const left = async (locator) => (await locator.boundingBox()).x;
const width = async (locator) => (await locator.boundingBox()).width;

// Presses the middle of the locator and moves the pointer by dx before releasing it.
async function drag(page, locator, dx) {
    const box = await locator.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 10 });
    await page.mouse.up();
}

test('is 200px wide, and resized by dragging the splitter over the archived page', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await expect(replayUi.splitter).toBeVisible();
    expect(await width(replayUi.versions)).toBe(200);
    expect(await left(replayUi.iframe)).toBe(208);

    await drag(page, replayUi.splitter, 150);

    expect(await width(replayUi.versions)).toBe(350);
    expect(await left(replayUi.iframe)).toBe(358);
    await expect(replayUi.splitter).toHaveAttribute('aria-valuenow', '350');
    expect((await replayUi.events('replay_interaction')).map((event) => event.event_action)).toContain('VersionsListResize');
});

test('takes no more than half of the window', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);

    await drag(page, replayUi.splitter, page.viewportSize().width - 220);

    expect(await width(replayUi.versions)).toBe(page.viewportSize().width / 2);
});

test('is hidden by a tap on the splitter, and shown again by the tab at its width', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await drag(page, replayUi.splitter, 60);

    await replayUi.splitter.click();

    await expect(replayUi.versions).toBeHidden();
    await expect(replayUi.splitter).toBeHidden();
    expect(await left(replayUi.iframe)).toBe(0);
    expect(await width(replayUi.iframe)).toBe(page.viewportSize().width);
    await expect(replayUi.showVersions).toBeVisible();

    await replayUi.showVersions.click();

    await expect(replayUi.versions).toBeVisible();
    expect(await width(replayUi.versions)).toBe(260);
    await expect(replayUi.showVersions).toBeHidden();
});

test('is hidden by dragging the splitter to the left edge', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);

    await drag(page, replayUi.splitter, -150);

    await expect(replayUi.versions).toBeHidden();
    await expect(replayUi.showVersions).toBeVisible();
});

test('is shown and sized at once by dragging the tab', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.splitter.click();

    await drag(page, replayUi.showVersions, 300);

    await expect(replayUi.versions).toBeVisible();
    expect(await width(replayUi.versions)).toBeCloseTo(312, -1);
    await expect(replayUi.showVersions).toBeHidden();
});

test('is resized and hidden with the keyboard', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await replayUi.splitter.focus();

    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await width(replayUi.versions)).toBe(240);

    await page.keyboard.press('Enter');
    await expect(replayUi.versions).toBeHidden();
    await expect(replayUi.showVersions).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(replayUi.versions).toBeVisible();
    await expect(replayUi.splitter).toBeFocused();
});

test('keeps its width and the hidden list on the next replay page', async ({ page, replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);
    await drag(page, replayUi.splitter, 100);
    await page.reload();
    await expect(replayUi.splitter).toBeVisible();
    expect(await width(replayUi.versions)).toBe(300);

    await replayUi.splitter.click();
    await page.reload();

    await expect(replayUi.showVersions).toBeVisible();
    await expect(replayUi.versions).toBeHidden();
});

test('narrow screens: shows no versions list, splitter or tab', async ({ replayUi }) => {
    await replayUi.goto(WAYBACK_EXAMPLE);

    await expect(replayUi.versions).toBeHidden();
    await expect(replayUi.splitter).toBeHidden();
    await expect(replayUi.showVersions).toBeHidden();
    expect(await left(replayUi.iframe)).toBe(0);
});
