'use strict';

const express = require('express');
const config = require('config');
const session = require('cookie-session');
const cookies = require('cookie-parser');
const path = require('path');
const router = require('./src/router');
const trafficLogger = require('./src/logger/traffic-logger');
const errorLogger = require('./src/logger')('UnhandledException');
const { validateSessionSecret } = require('./src/utils/session-secret-validator');
const { parseTrustProxy } = require('./src/utils/trust-proxy');
const { localeMiddleware } = require('./src/locale');
const { siteOrigin } = require('./src/utils/site-origin');

validateSessionSecret(config.get('session.secret'), process.env.NODE_ENV);

const app = express();

app.disable('x-powered-by');
// Which proxies may set the client IP (req.ip) with X-Forwarded-For. Off by default.
app.set('trust proxy', parseTrustProxy(config.get('express.trust.proxy')));

app.use(session({
    secret: config.get('session.secret'),
    saveUninitialized: true,
    cookie: { maxAge: config.get('session.length') },
    resave: false,
}));

app.use((req, res, next) => {
    res.locals.session = req.session;
    next();
});

app.use(cookies());

if (app.get('env') !== 'production') {
    app.use(require('./src/utils/dev-cors'));
}

app.use(localeMiddleware({ debug: app.get('env') !== 'production' }));

app.locals.config = config;
// The site's origin, without backend.url's credentials or path, for the URLs a page
// gives in full (src/utils/site-origin.js)
app.locals.siteOrigin = siteOrigin(config.get('backend.url'), require('./src/logger')('SiteOrigin'));
// Icons as inline SVG in the views: <%- icon('menu') %> (src/ui/icons.js)
app.locals.icon = require('./src/ui/icons').svg;
// The early theme script that views/templates/theme-script.ejs inlines (src/ui/index.js)
app.locals.themeScript = require('./src/ui').themeScript();
// The early theme script of the reference replay page (views/pages/replay.ejs)
app.locals.replayThemeScript = require('./src/ui').replayThemeScript();
// The themes of the site header's Aparência entry (views/partials/site-header.ejs)
app.locals.themeIds = require('./src/ui/theme').THEME_IDS;

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');
app.use(express.static('./public'));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const utils = require('./src/utils/utils-middleware');
app.use(utils);

app.use(trafficLogger);

app.use((req, res, next) => {
    res.locals.originalUrl = req.url;
    next();
});

app.use(router);

// Error handler: must be registered after every route so it receives their
// errors (#56). It replies with the generic status text itself, so the body never
// depends on NODE_ENV and never includes a stack or err.message. Client errors
// with a 4xx status (e.g. a malformed JSON body) keep it and are logged at warn
// without message or stack, since some messages quote the raw request body.
app.use((err, req, res, _next) => { // Express needs all four parameters
    const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
    let line;
    try {
        line = status < 500 ? `Client error ${status} ${err.name}` : err.stack || String(err);
    } catch {
        line = '[non-Error value]'; // e.g. an object without toString passed to next()
    }
    if (status < 500) {
        errorLogger.warn(line);
    } else {
        errorLogger.error(line);
    }
    if (res.headersSent) {
        // Too late for an error reply: drop the connection, as Express's default
        // handler would, without logging the error a second time.
        res.destroy();
        return;
    }
    res.sendStatus(status);
});

module.exports = app;
