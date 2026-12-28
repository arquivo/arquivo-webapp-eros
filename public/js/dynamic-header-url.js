'use strict';

// dateFromTimestamp: functions.js.
/* global dateFromTimestamp */

(() => {
    const eventMethod = window.addEventListener ? "addEventListener" : "attachEvent";
    const messageEvent = eventMethod == "attachEvent" ? "onmessage" : "message";

    // The pages that load this script replay into #replay_iframe, whose src is on the
    // configured backend (patching.url or services.archivepagenow.url). Only messages
    // posted by that iframe's own window, on that origin, may update the header: not
    // frames nested in the replayed page nor windows it opens. The iframe is looked up
    // on each message because this script runs in <head>, before the body is parsed.
    // The URL and date go in the site header (views/partials/site-header.ejs).
    const replayOrigin = (iframe) => {
        try {
            const src = new URL(iframe.src);
            return ['http:', 'https:'].includes(src.protocol) ? src.origin : null;
        } catch {
            return null;
        }
    };

    // Only http(s) URLs go into the header link.
    const isHttpUrl = (url) => {
        try {
            return typeof url === 'string' && ['http:', 'https:'].includes(new URL(url).protocol);
        } catch {
            return false;
        }
    };
    const displayUrl = (url, text = url) => {
        if (typeof url !== 'string') return text;
        const authority = /^\s*https?:[/\\]*([^/\\?#]*)/i.exec(url);
        if (!authority || !/[^\x00-\x7F]/.test(authority[1])) return text;
        try {
            return '\u2068' + String(text).replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
                + '\u2069 (' + new URL(url).hostname + ')';
        } catch {
            return text;
        }
    };

    window[eventMethod](messageEvent, (e) => {
        const iframe = document.getElementById('replay_iframe');
        if (!iframe || !iframe.contentWindow || e.source !== iframe.contentWindow
            || e.origin !== replayOrigin(iframe)) {
            return;
        }
        const key = e.message ? "message" : "data";
        if (e[key] && e[key].wb_type && isHttpUrl(e[key].url)) {
            if ( ['load', 'replace-url', 'unload'].includes(e[key].wb_type) ) {
                const presentationUrl = e[key].url.replace(/^(http(s)?\:\/\/)?(www\.)?/,'').replace(/\/$/,'');
                const headerUrl = document.querySelector('.aru-url');
                if (headerUrl) {
                    headerUrl.textContent = displayUrl(e[key].url, presentationUrl);
                    headerUrl.setAttribute('href', e[key].url);
                    headerUrl.setAttribute('title', e[key].url);
                }

                const headerTimestamp = document.querySelector('.aru-date');
                if (e[key].ts && headerTimestamp) {
                    headerTimestamp.textContent = dateFromTimestamp(e[key].ts, 'long');
                }
            }
        }
    }, true);
})();
