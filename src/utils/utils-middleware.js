'use strict';

const { asciiHost, displayUrl } = require('./display-url');
const { emphasizedHtml, snippetHtml } = require('./result-html');

const utils = {
    isValidUrl: require('./is-valid-url'),
    asciiHost,
    displayUrl,
    emphasizedHtml,
    snippetHtml,
    sanitizeInputs: require('./sanitize-search-params'),
    dateToTimestamp: require('./date-to-timestamp'),
    timestampToText: require('./timestamp-to-text'),
    scriptJson: require('./script-json'),
    urlCalendarData: require('./url-calendar-data'),
}
module.exports = function (req, res, next) {
    req.utils = utils;
    res.locals.utils = utils;
    next();
}