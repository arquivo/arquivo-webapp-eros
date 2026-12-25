'use strict';

/*
 * The site's origin (scheme, host and port), for the URLs a page has to give in full,
 * such as the og:image of a shared link. The site is served on the backend.url host
 * (README, /switchlang), so it is backend.url's origin: never backend.url itself, which
 * may hold credentials and a path. When backend.url is not an http(s) URL, it is an
 * empty string, so that those URLs stay root-relative, and a warning is logged without
 * the value.
 */
function siteOrigin(backendUrl, logger) {
    let url;
    try {
        url = new URL(backendUrl);
    } catch {
        url = null;
    }
    if (url?.protocol === 'http:' || url?.protocol === 'https:') {
        return url.origin;
    }
    logger.warn('backend.url is not an http(s) URL: the URLs that need the site\'s origin are root-relative');
    return '';
}

module.exports = { siteOrigin };
