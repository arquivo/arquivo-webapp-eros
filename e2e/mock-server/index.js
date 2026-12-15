'use strict';

/**
 * Standalone HTTP fixture server used by Playwright's "mocked" mode.
 *
 * The webapp under test (this repo) does all its backend calls (textsearch,
 * imagesearch, cdx, pywb) server-side in Node, so Playwright's page.route()
 * can't intercept them. Instead, playwright.config.js points the app's
 * backend-derived config env vars (BACKEND_URL, WAYBACK_URL, PYWB_URL,
 * TEXT_SEARCH_API_DEFAULT, IMAGE_SEARCH_API, CDX_API) at this
 * process, and it serves deterministic canned data for all of them. See
 * fixtures.js for the exact data contract.
 */
const http = require('http');
const { URL } = require('url');
const {
    buildPageSearchResults,
    buildMetadataResult,
    buildImageSearchResults,
    buildCdxResults,
    MOCK_REPLAY_OTHER_TIMESTAMP,
} = require('./fixtures');

function sendJson(res, statusCode, data) {
    const body = JSON.stringify(data);
    res.writeHead(statusCode, { 'Content-Type': 'application/json' });
    res.end(body);
}

function sendNdjson(res, statusCode, items) {
    const body = items.map((item) => JSON.stringify(item)).join('\n') + '\n';
    res.writeHead(statusCode, { 'Content-Type': 'application/json' });
    res.end(body);
}

function handleTextSearch(query, res) {
    if (query.has('metadata')) {
        sendJson(res, 200, buildMetadataResult(query.get('metadata')));
        return;
    }
    sendJson(res, 200, buildPageSearchResults({
        q: query.get('q'),
        from: query.get('from'),
        to: query.get('to'),
        offset: query.get('offset'),
        maxItems: query.get('maxItems'),
        timeline: query.get('timeline'),
        fields: query.get('fields'),
    }));
}

function handleImageSearch(query, res) {
    sendJson(res, 200, buildImageSearchResults({
        q: query.get('q'),
        offset: query.get('offset'),
        maxItems: query.get('maxItems'),
    }));
}

function handleCdx(query, res) {
    sendNdjson(res, 200, buildCdxResults(query.get('url') ?? ''));
}

// A replayed page, at /noFrame/replay/<timestamp>[<modifier>]/<url>. Like pywb's
// wombat, it posts a 'load' message to the page that frames it; the replay UI
// (src/replay-ui/client.js) follows it. It links to another capture of the same URL.

function handlePywbReplay(pathname, res) {
    const match = /^\/noFrame\/replay\/(\d+)[a-z_]*\/(.*)$/.exec(pathname) || [];
    const [, ts = '', url = ''] = match;
    const title = `Mock replay of ${url}`;
    const message = JSON.stringify({ wb_type: 'load', url, ts, title }).replace(/</g, '\\u003c');
    const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<html><head><title>${escape(title)}</title></head><body>Mock replay OK
<a href="/noFrame/replay/${MOCK_REPLAY_OTHER_TIMESTAMP}/${escape(url)}">Other capture</a>
<script>if (window.parent !== window) window.parent.postMessage(${message}, '*');</script>
</body></html>`);
}

function createMockServer() {
    return http.createServer((req, res) => {
        const url = new URL(req.url, 'http://localhost');

        if (url.pathname === '/textsearch') {
            handleTextSearch(url.searchParams, res);
        } else if (url.pathname === '/imagesearch') {
            handleImageSearch(url.searchParams, res);
        } else if (url.pathname === '/wayback/cdx') {
            handleCdx(url.searchParams, res);
        } else if (url.pathname.startsWith('/noFrame/replay')) {
            handlePywbReplay(decodeURIComponent(url.pathname), res);
        } else {
            // Fire-and-forget endpoints (e.g. archivepagenow logging) and
            // anything else unmocked: just acknowledge so the app doesn't
            // hang waiting on a response.
            res.writeHead(200, { 'Content-Type': 'text/plain' });
            res.end('OK');
        }
    });
}

if (require.main === module) {
    const port = process.env.MOCK_SERVER_PORT || 4100;
    const server = createMockServer();
    server.listen(port, () => {
        console.log(`e2e mock server listening on http://localhost:${port}`);
    });
}

module.exports = { createMockServer };
