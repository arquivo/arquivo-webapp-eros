# Site header

Every page has the same header: a bar with the menu button, the Arquivo.pt logo and,
on some pages, an options button; the main menu (language, Aparência, copy link, page
and image searches, ArchivePageNow, About); and the page's options menu. The replay UI
([replay-ui.md](replay-ui.md)) shows the same header around archived pages.

| File | |
|---|---|
| [`views/partials/site-header.ejs`](../views/partials/site-header.ejs) | The markup |
| [`src/ui/header.js`](../src/ui/header.js) | Opens and closes the menus and keeps the focus in an open one, expands Aparência, Pages and Images, applies the theme chosen under Aparência, copies the link |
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

The header also reads the `themeIds` app local (`THEME_IDS` of `src/ui/theme.js`, set in
`app.js`) for the Aparência entry.

## The Aparência entry

Aparência, next to the language entry, lets the user choose the appearance theme
([themes.md](themes.md#choosing-a-theme)). Like Pages and Images, it is a button that
expands a list below it (`aria-expanded`). The list is a radio group
(`role="radiogroup"`, named by the button) with a native radio for each theme ID of
`THEME_IDS`, in its order (Default and Escuro, the themes of past eras from the oldest,
then Sistema), so a theme added to that list appears in the menu without a change to
the header. Each theme's name is in `translations/menu.yml`, under
`menu.appearance.themes.<id>`, in PT and EN: Predefinido/Default, Escuro/Dark,
Retro 1995/Retro 1995, GeoCities/GeoCities, Retro 2000/Retro 2000,
Retro 2005/Retro 2005, Sistema/System.

**Why native radios.** The main menu is a navigation list of links and disclosure
buttons, which Tab moves through, not an ARIA `menu`: `menuitemradio` is only valid
inside a `menu`, and would need the menu's own keyboard model for every entry. Native
radios in a group give, with no script:
- Tab and Shift+Tab enter the group at the checked theme and leave it, to the next or
  previous entry of the menu;
- the arrow keys move to the next or previous theme and choose it;
- screen readers announce the group's name, each theme's name, its checked state and
  its position in the group;
- the browser draws the radios, also in forced-colours modes. They keep
  `color-scheme: light`: the menu is dark in every theme, so its radios stay white.

**Choosing.** `initHeader` gets a theme manager as its `themes` option
(`createThemeManager(window)`, in `/ui/header.js`):
- a theme applies as soon as it is chosen, by the mouse or the arrow keys, with no
  reload (`themes.set(id)`), and is kept for the next pages; Default is always in the
  list;
- the checked radio is the choice the page shows (`data-theme-pref` on `<html>`), or the
  stored choice when that is not one of the radios; it follows every change made on the
  page (`themes.onChange`, whose event is only a hint:
  [themes.md](themes.md#choosing-a-theme));
- a choice made in another tab applies to this one on its next page load;
- Escape closes the menu from a radio, as from any entry, and gives the focus back to the
  menu button.

Without a `themes` option, `initHeader` hides the entry.

## The menus and the focus

The menu and options buttons say whether their menu is open (`aria-expanded`). Opening a
menu moves the focus to its first entry, its close button. While it is open, the overlay
dims the page behind it and the focus stays in the menu: focus that lands outside it,
with Tab from its last entry or Shift+Tab from its first, goes on to its first or its
last entry. `initHeader` moves it back from wherever it lands (a `focusin` listener)
rather than handling Tab, so this also works in browsers that skip links with Tab. Where
nothing focusable follows the menus, as in the replay UI on narrow screens (its iframe
comes next, and focus that goes into an iframe fires no `focusin` on the page), Tab from
the last entry lands on a focus guard after them (`.aru-focus-guard`, shown while a menu
is open), and goes on from there to the first entry. Escape, the close button and the
overlay close the menu and give the focus back to its button. The other dialogs of the
pages work the same way ([accessibility.md](accessibility.md)).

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
analytics events. It gives `initHeader` its theme manager, so the Aparência entry
works there as on the webapp pages ([replay-ui.md](replay-ui.md#the-theme)).

A change to the header, its menu entries or its styles is made in the files above and
reaches both the webapp pages and the replay UI.
