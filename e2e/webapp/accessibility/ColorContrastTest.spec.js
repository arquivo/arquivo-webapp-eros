'use strict';

const { test, expect } = require('../../fixtures');
const { default: AxeBuilder } = require('@axe-core/playwright');
const { AUDITED_PAGES, openAuditedPage } = require('../../audited-pages');

// WCAG 2.1 AA colour contrast (axe rule `color-contrast`, SC 1.4.3), checked in
// a real browser. The jest-axe suite (src/__tests__/accessibility.test.js) runs
// in jsdom, which has no layout or computed styles, so axe can never evaluate
// contrast there — this spec covers that gap (#68).
//
// Result pages are audited after their results are fetched and rendered client
// side, so the colours of the actual result cards are checked, not just the
// page shell. The pages are listed in e2e/audited-pages.js.

// One line per failing node: selector, colours and ratio, as reported by axe.
function describeViolations(violations) {
    return violations.flatMap((v) => v.nodes.map((node) => {
        const data = node.any[0]?.data ?? {};
        return `${node.target.join(' ')} — ${data.fgColor} on ${data.bgColor} = ${data.contrastRatio}:1 (needs ${data.expectedContrastRatio})`;
    }));
}

for (const audited of AUDITED_PAGES) {
    test(`${audited.name} (${audited.path}) meets WCAG 2.1 AA colour contrast`, async ({ page }) => {
        await openAuditedPage(page, audited);

        const results = await new AxeBuilder({ page })
            .withRules(['color-contrast'])
            .analyze();

        expect(describeViolations(results.violations)).toEqual([]);
    });
}
