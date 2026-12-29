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
  right of the versions list on wide screens ([The versions list](#the-versions-list)).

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

## The versions list

On screens 960px wide and wider, the versions list is a column left of the archived
page, 200px wide by default. The user sizes it and hides it:

- **The splitter**, the column between the list and the archived page with a grip of
  three dots in its middle (a WAI-ARIA window splitter, `role="separator"`), resizes the
  list when dragged, from 160px up to half of the window. A tap or click on it hides the
  list, and so does dragging it to the left edge of the window. From the keyboard, ←/→
  resize the list by 20px, Home and End take it to its narrowest and widest, and Enter
  hides it.
- **The tab** on the left edge of the window, with a `›`, is shown while the list is
  hidden. A tap, click or Enter shows the list at the width it had; dragging the tab
  shows the list and sizes it in the same gesture.
- The width and whether the list is hidden are kept in the `localStorage` of the replay
  page's origin (`aruVersionsWidth`, `aruVersionsHidden`), and the next replay pages
  show the list as the user left it. A stored width that is not a whole number of
  pixels is ignored.
- Resizing, hiding and showing the list push `replay_interaction` events
  (`VersionsListResize`, `VersionsListHide`, `VersionsListShow`).

On narrower screens the list, the splitter and the tab are not shown.

## The theme

The replay UI follows the appearance theme the user chose
([themes.md](themes.md#choosing-a-theme)), and the archived page keeps its own look. The
choice is kept in the `localStorage` of the replay page's origin, so the replay UI shares
it with the webapp where both are on the same origin, as they are on `arquivo.pt`:

- `init` applies the stored choice to the replay page's `<html>`, with the theme manager
  `replay-ui.js` bundles (`src/ui/theme.js`), so the UI takes the theme's values of the
  tokens in `replay-ui.css`. A stored value that is not a theme ID shows Default.
- The Aparência entry of the main menu changes the theme at once and stores the choice,
  which the webapp pages and the next replay pages show.
- Only the stored choice counts. No `init` option sets the theme, nor do the messages of
  the replayed page. The address of a replay page is the archived page's, so a
  `theme=default` in it resets nothing and is left in it
  ([themes.md](themes.md#choosing-a-theme), **Replay pages**).
- The archived page in the iframe is never themed: nothing sets an attribute on its
  document or adds a style to it, also when it is on the replay page's origin, as in
  framed pywb.

`/wayback` applies the choice before its first paint: `views/pages/replay.ejs` inlines
the early theme script (`views/templates/theme-script.ejs`, with the
`replayThemeScript` app local) in `<head>`, before the stylesheets. A replay page
without that script shows Default until `init` runs, and the theme from then on.
[arquivo/pwa-technologies#1706](https://github.com/arquivo/pwa-technologies/issues/1706)
tracks adding the early script to framed pywb's `frame_insert_mobile.html`.

That script is the webapp's: `replayThemeScript()` in `src/ui/index.js`, built from
`src/ui/theme.js`. pywb-arquivo takes it from there and refreshes its copy whenever
`src/ui/theme.js` changes: its theme IDs, how it checks a stored value, and the hash a
Content-Security-Policy allows it by. A stale copy shows Default until `init` runs for a
theme it doesn't know.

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
- `src/__tests__/replay-theme.test.js`: the theme of a replay page as it loads
- `src/__tests__/site-header.test.js`: the site header
- `e2e/webapp/replay/`: the reference page in the browsers
- `e2e/webapp/theme/ReplayThemeTest.spec.js`: the reference page in each theme, and the
  archived page in it
