# Site header

Every page has the same header: a bar with the menu button, the Arquivo.pt logo and,
on some pages, an options button; the main menu (language, copy link, page and image
searches, ArchivePageNow, About); and the page's options menu. The replay UI
([replay-ui.md](replay-ui.md)) shows the same header around archived pages.

| File | |
|---|---|
| [`views/partials/site-header.ejs`](../views/partials/site-header.ejs) | The markup |
| [`src/ui/header.js`](../src/ui/header.js) | Opens and closes the menus, expands Pages and Images, copies the link |
| [`src/ui/header.css`](../src/ui/header.css) | The styles; every rule is scoped to `aru-` classes, and the colours, fonts and radii come from the theme tokens ([themes.md](themes.md)) |
| [`src/ui/icons.js`](../src/ui/icons.js) | The Font Awesome Free icons, drawn as inline SVG |

## On a webapp page

`views/templates/javascript_and_css_links.ejs` loads `/ui/header.css` and
`/ui/header.js` on every page; the script runs the header of the page, and includes the
theme manager ([themes.md](themes.md#choosing-a-theme)). A page renders
the header with:

```ejs
<%- include('../../partials/site-header', { optionsMenu: 'site-header-export' }) -%>
```

| Local | |
|---|---|
| `optionsMenu` | A partial, next to `site-header.ejs`, with the content of the options menu (`site-header-export`: the search results export), or `true` for an empty one that a script fills in. No options button when it is not set. |
| `capture` | A place in the bar for the URL and date of an archived page: `true` for an empty one that a script fills in (the replay UI), or `{ url, date }`, without the date when `date` is not set. The logo is then at the start of the bar; without it, the logo is in the middle. |
| `barEnd` | A partial, next to `site-header.ejs`, with the page's own items at the end of the bar |

## On the tool pages

ArchivePageNow's recording page and the complete page tool show the page being archived
or completed in an iframe below the header. They pass its URL as `capture` (and the date,
on the complete page), and their status as `barEnd`: `site-header-archivepagenow` (the
recording status and the Conclude button) and `site-header-complete-page`.
`public/css/styles-tool-page.css` puts the iframe below the bar and styles the status,
and `public/js/dynamic-header-url.js` updates the URL and date as the iframe navigates.

## In the replay UI

`replay-ui.js` contains the header rendered in PT and EN (with `optionsMenu: true` and
`capture: true`) and `src/ui/header.js`; `replay-ui.css` contains `src/ui/header.css`,
after the theme tokens ([themes.md](themes.md)).
The replay UI makes the header's links absolute so that they lead to the webapp, fills
in the options menu, and sends the `data-track` names of the main menu entries as
analytics events.

A change to the header, its menu entries or its styles is made in the files above and
reaches both the webapp pages and the replay UI.
