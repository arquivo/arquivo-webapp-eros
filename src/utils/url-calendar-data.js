'use strict';

/**
 * The versions the calendar view of the URL search draws, in a compact form: a search
 * can return up to 100,000 versions, and most of them share a few URLs (http and https,
 * with and without www).
 *
 * @param {Array<{timestamp: string, url: string}>} apiData - The versions, as filter-cdx returns them
 * @returns {{urls: string[], captures: Array<[string, number]>}} Each URL once, and each
 *     version as its 14-digit timestamp and the index of its URL, in the order given
 */
module.exports = function urlCalendarData(apiData) {
    const urls = [];
    const urlIndexes = new Map();
    const captures = apiData.map(({ timestamp, url }) => {
        if (!urlIndexes.has(url)) {
            urlIndexes.set(url, urls.length);
            urls.push(url);
        }
        return [timestamp, urlIndexes.get(url)];
    });
    return { urls, captures };
};
