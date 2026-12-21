'use strict';

/*
 * Development only: lets pages served from another origin (for example a replayed page on
 * another port) fetch the partials with AJAX. app.js never registers it in production.
 */
function devCors(req, res, next) {
    res.set({
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': req.get('Access-Control-Request-Headers') || 'Content-Type',
    });
    if (req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
    }
    next();
}

module.exports = devCors;
