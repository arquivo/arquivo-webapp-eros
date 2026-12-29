'use strict';

// The pages audited by the accessibility specs (e2e/webapp/accessibility) in every
// theme. Result pages are audited after their results are fetched and rendered client
// side: `ready` is an element that is there once they are, in the given `readyState`
// (visible by default).
const AUDITED_PAGES = [
    { name: 'homepage', path: '/' },
    // /pages and /images render the homepage.
    { name: 'page search landing', path: '/pages', sameAsHomepage: true },
    { name: 'image search landing', path: '/images', sameAsHomepage: true },
    { name: 'page search results', path: '/page/search?q=fccn', ready: '.page-search-result' },
    { name: 'image search results', path: '/image/search?q=fccn', ready: '.image-card' },
    { name: 'URL search results', path: '/url/search?q=fccn.pt', ready: '.menu-pages-replay-year' },
    { name: 'URL search calendar', path: '/url/search?q=fccn.pt&viewMode=calendar', ready: '.url-calendar-day-button' },
    { name: 'advanced page search', path: '/page/advanced/search' },
    { name: 'advanced image search', path: '/image/advanced/search' },
    { name: 'archive page now', path: '/services/archivepagenow' },
    // The tool pages, with the status in the site header and the archived page in an
    // iframe.
    { name: 'archive page now recording', path: '/services/archivepagenow/save?url=http://www.fccn.pt/', ready: '.aru-status' },
    { name: 'complete page', path: '/services/complete-page?url=http://www.fccn.pt/&timestamp=20150615120000', ready: '.aru-status' },
    // The versions list is hidden on narrow screens.
    { name: 'replay', path: '/wayback/20150615120000/http://www.fccn.pt/', ready: '.aru-versions .date-selected', readyState: 'attached' },
];

// The not-found page, which the colour-contrast spec audits too.
const NOT_FOUND_PAGE = { name: 'not found', path: '/no-such-page' };

// The pages of the style snapshots (e2e/webapp/visual): the audited pages, once each,
// and the not-found page.
const SNAPSHOT_PAGES = [...AUDITED_PAGES.filter((page) => !page.sameAsHomepage), NOT_FOUND_PAGE];

// An audited page, or the not-found page, by its name.
const audited = (name) => [...AUDITED_PAGES, NOT_FOUND_PAGE].find((candidate) => candidate.name === name);

// Opens a page and waits until it is ready.
async function openAuditedPage(page, { path, ready, readyState = 'visible' }) {
    await page.goto(path);
    if (ready) {
        await page.locator(ready).first().waitFor({ state: readyState });
    }
}

// Runs in the page: the focused element, named by its tag, id and classes, as the
// accessibility specs report it.
function focusedName() {
    const element = document.activeElement;
    return [element.tagName.toLowerCase(), element.id && `#${element.id}`,
        ...[...element.classList].map((name) => `.${name}`)].join('');
}

module.exports = { AUDITED_PAGES, NOT_FOUND_PAGE, SNAPSHOT_PAGES, audited, openAuditedPage, focusedName };
