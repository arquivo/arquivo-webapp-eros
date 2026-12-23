'use strict';

// The pages audited by the colour-contrast spec (e2e/webapp/accessibility) and the
// computed-style snapshot (e2e/webapp/visual). Result pages are audited after their
// results are fetched and rendered client side: `ready` is an element that is there
// once they are, in the given `readyState` (visible by default).
const AUDITED_PAGES = [
    { name: 'homepage', path: '/' },
    { name: 'page search landing', path: '/pages' },
    { name: 'image search landing', path: '/images' },
    { name: 'page search results', path: '/page/search?q=fccn', ready: '.page-search-result' },
    { name: 'image search results', path: '/image/search?q=fccn', ready: '.image-card' },
    { name: 'URL search results', path: '/url/search?q=fccn.pt', ready: '.menu-pages-replay-year' },
    { name: 'advanced page search', path: '/page/advanced/search' },
    { name: 'advanced image search', path: '/image/advanced/search' },
    { name: 'archive page now', path: '/services/archivepagenow' },
    // The versions list is hidden on narrow screens.
    { name: 'replay', path: '/wayback/20150615120000/http://www.fccn.pt/', ready: '.aru-versions .date-selected', readyState: 'attached' },
];

// Opens an audited page and waits until it is ready.
async function openAuditedPage(page, { path, ready, readyState = 'visible' }) {
    await page.goto(path);
    if (ready) {
        await page.locator(ready).first().waitFor({ state: readyState });
    }
}

module.exports = { AUDITED_PAGES, openAuditedPage };
