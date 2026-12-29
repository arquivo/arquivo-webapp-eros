'use strict';

const { test, expect } = require('../../fixtures');
const { default: AxeBuilder } = require('@axe-core/playwright');

// WCAG 2.1 A and AA rules (axe) on the replay UI (src/replay-ui), with its menus and a
// dialog open. The archived page in the iframe is not part of it.
const WAYBACK_EXAMPLE = '/wayback/19961013145650/http://www.fccn.pt/';

const STATES = [
    { name: 'closed', open: async () => {} },
    { name: 'with the main menu open', open: (replayUi) => replayUi.openMenu() },
    { name: 'with the options menu open', open: (replayUi) => replayUi.openOptions() },
    {
        // The splitter is shown on wide screens only.
        name: 'with the versions list hidden',
        open: async (replayUi) => {
            if (await replayUi.splitter.isVisible()) await replayUi.splitter.press('Enter');
        },
    },
    {
        name: 'with the search on site dialog open',
        open: async (replayUi) => {
            await replayUi.openOptions();
            await replayUi.option('Search on site').click();
        },
    },
];

for (const { name, open } of STATES) {
    test(`the replay UI ${name} has no WCAG 2.1 A/AA violations`, async ({ page, replayUi }) => {
        await replayUi.goto(WAYBACK_EXAMPLE);
        await open(replayUi);

        const results = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .exclude('#replay_iframe')
            .analyze();

        expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
    });
}
