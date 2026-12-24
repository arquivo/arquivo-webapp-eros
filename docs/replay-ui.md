# Replay UI

The replay UI is the site header with its main and options menus, the versions list,
the cookie notice and the dialogs (search on site, technical details, screenshot, print,
complete the page) shown around an archived page. The webapp publishes it as two
files, and any replay page loads them:

| File | Content |
|---|---|
| `/replay-ui/replay-ui.js` | [`src/replay-ui/client.js`](../src/replay-ui/client.js), the site header ([site-header.md](site-header.md)) and the theme manager ([themes.md](themes.md#choosing-a-theme)), with the PT and EN strings (from `translations/`) and its icons |
| `/replay-ui/replay-ui.css` | The theme tokens ([themes.md](themes.md)), the site header's styles and [`src/replay-ui/replay-ui.css`](../src/replay-ui/replay-ui.css); every rule is scoped to `aru-` classes and the colours, fonts and radii come from the theme tokens |

Framed pywb ([pywb-arquivo](https://github.com/arquivo/pywb-arquivo),
`framed/templates/frame_insert_mobile.html`) is the replay users get. The webapp's
`/wayback` ([`views/pages/replay.ejs`](../views/pages/replay.ejs)) is the reference
page, used for development and the tests in `e2e/webapp/replay/`.

## Loading it

```html
<head>
  <link rel="stylesheet" href="https://arquivo.pt/replay-ui/replay-ui.css">
  <script src="https://arquivo.pt/replay-ui/replay-ui.js"></script>
</head>
<body>
  <div id="replay-ui">
    <!-- A plain header (logo, URL, date), shown when replay-ui.js can't be loaded. -->
  </div>
  <iframe id="replay_iframe" title="..." src="..."></iframe>
  <script>
    if (window.ArquivoReplayUI) {
      ArquivoReplayUI.init({ container: '#replay-ui', iframe: '#replay_iframe', url: '...', timestamp: '...' });
    }
  </script>
</body>
```

- Load `replay-ui.js` in `<head>` and call `init` in a script right after the iframe.
  The UI follows the replayed page from its messages, and misses the first one if
  `init` runs later.
- `init` replaces the content of the container, so the plain header inside it stays
  only when the script can't be loaded.
- `init` positions the iframe (it adds the `aru-frame` class) below the header, and
  right of the versions list on wide screens.

## `init` options

| Option | Default | |
|---|---|---|
| `container` | required | Element or selector the UI is rendered into |
| `iframe` | required | Element or selector of the replay iframe |
| `url`, `timestamp` | required | The capture shown first |
| `language` | the `i18n` cookie, else `pt` | `pt` or `en` |
| `webappUrl` | the origin `replay-ui.js` was loaded from | Menus, searches, services and the partials below |
| `waybackPrefix` | `webappUrl + '/wayback/'` | Replay with this UI: versions list and copy link |
| `noFrameUrl` | `webappUrl + '/noFrame/replay/'` | Replay without this UI: fullscreen, screenshot, print |
| `screenshotUrl` | `webappUrl + '/screenshot/'` | Screenshot service |
| `oldBrowserUrl` | none | oldweb.today URL; "Replay with old browser" is shown only when set |

The webapp and the replay pages are deployed separately: new options get a default,
and existing options keep their meaning.

## Framed pywb

In `frame_insert_mobile.html`, the page keeps what pywb needs to frame the archived
page (`wbinfo`, `wb_frame.js`, `ContentFrame`, the iframe) and the Google Tag Manager
loader, and loads the two files from `metadata.arquivoweb_app_url`:

```html
{% set replay_ui = metadata.arquivoweb_app_url ~ '/replay-ui/' %}
<head>
  <!-- wbinfo, Google Tag Manager, meta tags -->
  <link rel="stylesheet" href="{{ replay_ui }}replay-ui.css">
  <script src="{{ replay_ui }}replay-ui.js"></script>
  <script src="{{ static_prefix }}/wb_frame.js"></script>
  <script>
    var cframe = new ContentFrame({"url": wbinfo.capture_url + window.location.hash,
                                   "prefix": {{ wb_prefix | tojson }},
                                   "request_ts": {{ wb_url.timestamp | tojson }},
                                   "iframe": "#replay_iframe"});
  </script>
</head>
<body>
  <!-- Google Tag Manager noscript -->
  <div id="replay-ui">
    <header class="replay-fallback">
      <a href="{{ metadata.arquivoweb_app_url }}/"><img src="{{ metadata.arquivoweb_app_url }}/img/arquivo-ai2-logo-white.svg" alt="Arquivo.pt" width="200"></a>
      <span>{{ url }}</span> <span>{{ wb_url.timestamp }}</span>
    </header>
  </div>
  <iframe id="replay_iframe" name="replay_iframe" title="{{ url }}" src="{{ wb_prefix + embed_url }}"></iframe>
  <script>
    if (window.ArquivoReplayUI) {
      ArquivoReplayUI.init({
        container: '#replay-ui',
        iframe: '#replay_iframe',
        url: wbinfo.capture_url,
        timestamp: wbinfo.timestamp,
        waybackPrefix: wbinfo.prefix,
        screenshotUrl: {{ metadata.screenshot_endpoint | tojson }}
      });
    }
  </script>
</body>
```

`language` is left out, so the UI reads the webapp's `i18n` cookie. `webappUrl`
defaults to `arquivoweb_app_url`, the origin the script was loaded from.

## What the UI relies on

- **Messages from the replayed page.** It follows pywb's `wb_type` `load` and
  `replace-url` messages, and only accepts them from the iframe's window, on the
  origin of the iframe's `src`. Wombat posts them only to pywb's own host, so the UI
  follows the navigation when it runs on framed pywb. On the webapp's `/wayback`, a
  different origin from pywb, it shows the first capture only.
- **Partials of the webapp.** It fetches `/partials/replay-nav` (versions list) and
  `/partials/replay-technical-details` from `webappUrl`. These need the replay page
  and the webapp on the same origin, as they are on `arquivo.pt`; the webapp sends no
  CORS headers.
- **Analytics.** It pushes to `window.dataLayer`: `wayback_view` once per capture
  shown, and `replay_interaction` for the menu entries and dialogs. The page loads
  Google Tag Manager.

## Caching

Both files are built on the first request and kept in memory. They are sent with an
ETag and `Cache-Control: no-cache`: browsers revalidate them on each load (an
unchanged file is a `304`), so a replay page picks up a deploy of the webapp without
a version suffix in its URL.

## Development

`/wayback/<timestamp>/<url>` renders the reference page around the replay without
the UI (`pywb.url`). To run it against the e2e mock backend:

```bash
node e2e/mock-server/index.js &
M=http://localhost:4100
BACKEND_URL=$M WAYBACK_URL=$M/wayback PYWB_URL=$M/noFrame/replay \
  TEXT_SEARCH_API_DEFAULT=$M/textsearch IMAGE_SEARCH_API=$M/imagesearch CDX_API=$M/wayback/cdx \
  npm start
```

Then open <http://localhost:3000/wayback/20150615120000/http://www.fccn.pt/>. The
mock's replayed pages post the same `load` message as pywb, and link to another
capture.

Tests:

- `src/__tests__/replay-ui-client.test.js`: the client in jsdom, and the built `replay-ui.js`
- `src/__tests__/replay-ui-route.test.js`: the routes
- `src/__tests__/site-header.test.js`: the site header
- `e2e/webapp/replay/`: the reference page in the browsers
