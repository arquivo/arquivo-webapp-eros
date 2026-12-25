# Appearance themes

A theme is a set of values for the theme tokens: the `--aru-*` custom properties that
hold every colour, font family and corner radius of the interface, and the bevels and
gradients a theme may draw on its buttons, fields and header bar. The stylesheets use
the tokens instead of hard-coded values, so a theme changes the look of every page and
of the replay UI by setting the tokens and nothing else. Archived pages, shown in the
replay iframe, are never themed.

| File | |
|---|---|
| [`src/ui/tokens.css`](../src/ui/tokens.css) | The tokens: Default's values on `:root`, each theme's on `:root[data-theme=…]` |
| [`src/ui/theme.js`](../src/ui/theme.js) | The theme IDs, and the script that reads, applies and changes the choice |
| [`views/templates/theme-script.ejs`](../views/templates/theme-script.ejs) | The early theme script in each page's `<head>` |
| [`e2e/webapp/visual/ComputedStyles.spec.js`](../e2e/webapp/visual/ComputedStyles.spec.js) | The computed-style snapshot |
| [`e2e/webapp/visual/StylesheetRules.spec.js`](../e2e/webapp/visual/StylesheetRules.spec.js) | The stylesheet-rules snapshot |
| [`e2e/audited-pages.js`](../e2e/audited-pages.js) | The pages of the accessibility specs and of the snapshots |

## Where the tokens are loaded

| Page | |
|---|---|
| Webapp pages | `views/templates/javascript_and_css_links.ejs` links `/ui/tokens.css`. Every page in `views/pages/` except `replay.ejs` includes it through `views/templates/head.ejs`. |
| Replay UI (`/wayback` and framed pywb) | `/replay-ui/replay-ui.css` starts with the tokens ([replay-ui.md](replay-ui.md)). |

`/ui/tokens.css` is built and served like `/ui/header.css` (`src/ui/index.js`): without
comments or indentation, with an ETag and `Cache-Control: no-cache`. It only sets
`--aru-*` custom properties, Default's on `:root` and each theme's, with its
`color-scheme`, on `:root[data-theme=…]`, so loading it changes nothing by itself,
also on the pywb pages that load `replay-ui.css`. The archived page is a separate
document in the iframe and does not see the tokens.

## How a theme sets the tokens

`:root` has the Default theme's values. Another theme sets its own values on
`:root[data-theme="<name>"]`, in `src/ui/tokens.css`, inside the `@media screen` block
(see [Printing](#printing)):

```css
@media screen {
  :root[data-theme="dark"] {
    color-scheme: dark;
    --aru-color-background: …;
    --aru-color-text: …;
  }
}
```

The theme is chosen with the `data-theme` attribute of `<html>` (see
[Choosing a theme](#choosing-a-theme)). Without the attribute, or with
`data-theme="default"`, the page uses the Default values. A selector with the attribute
is more specific than `:root` alone, so a theme's values win wherever its rules are. A
token the theme does not set keeps its Default value. A token whose Default is another
token (`var(--aru-color-header-bg)`) follows that token in every theme, unless the theme
sets it too.

A theme other than Default also sets `color-scheme` (`light` or `dark`), which colours
what has no token (see [What is a token](#what-is-a-token)). Default sets none: an
iframe's `color-scheme` decides, in Firefox, which colour scheme the archived page in it
prefers, so setting one would change archived pages (see
[Archived pages](#archived-pages)).

`styles.css` paints the page's canvas with `--aru-color-background`
(`html { background-color: … }`), in every theme. Without it the canvas takes the
browser's colour for the `color-scheme` (`#121212` in Chromium's dark scheme), not the
token's; in Default the two are the same white. The colour-contrast spec relies on the
page being painted: axe takes a canvas that no rule paints as white.

A stylesheet uses a token with `var()` and no fallback value. `var()` is resolved when
the browser computes the styles, so the order of the stylesheets doesn't matter; what
matters is that every page loads the tokens. The one exception is
`.aru-dialog::backdrop` in `src/replay-ui/replay-ui.css`, which gives the Default value
as a fallback: older browsers (Chrome before 122, Firefox before 120, Safari before
17.4) don't let `::backdrop` inherit custom properties from its dialog.

```css
footer {
  background-color: var(--aru-color-footer-bg);
}
```

## Printing

The themes apply to the screen only: a page prints as it does in Default, whatever the
theme. The webapp's own page stylesheets, in `public/css/`, are linked with
`media="screen"`, except `jquery.modal.override.css`, which uses only tokens. So a
printed page is drawn in the browser's own colours, black text and its link colours on
white paper, and the rules that name a theme don't print. The stylesheets that also
print keep Default there: `jquery.modal.override.css`, some vendor stylesheets
(`public/vendor/`), which name no theme, and the tokens and the site header's
stylesheet (`/ui/tokens.css` and `/ui/header.css`, and `replay-ui.css`, which starts
with the tokens). The themes' blocks of `tokens.css` are inside `@media screen`, so in
print the Default values apply and `color-scheme` is the browser's. A dark
`color-scheme` in print would draw the text in its light colour on the paper. The
replay page prints only the screenshot of the Print option (`@media print` in
`replay-ui.css`), so its rules that name a theme don't print either.

`e2e/webapp/theme/ThemePrintTest.spec.js` prints pages in every theme (emulated print
media): their text and links have the colours they have in Default, at least 4.5:1 on
white, and the 404 page prints the logo for a light page.

## Choosing a theme

The user's choice is kept in the browser, in `localStorage` under the key
`arquivo.theme`, with no account and no cookie. Nothing is stored until the user
chooses a theme, so a new visitor sees Default.

**The theme IDs.** `THEME_IDS` in [`src/ui/theme.js`](../src/ui/theme.js) is the one
list of theme IDs: the early script and the theme manager check every choice against
it, in the webapp pages and in the replay UI. A theme ID is added to it together with
the theme's values in `tokens.css` (and `system` together with `dark`), so only a theme
that exists can be chosen, and with its name in `translations/menu.yml`, which the
Aparência entry shows.

**Stored values are untrusted.** Any script on the site's origin, an extension or the
user can write to `localStorage`, so the value is checked on every read, not only when
it is written. `isThemeId(value)` accepts a string that is exactly one of the IDs,
compared with `===` in a loop over the list by index: never a property lookup, so names
like `__proto__` or `toString` don't pass, and no `Array.prototype` method another
script could replace. A stored value that is not an ID shows Default. It is kept if it
looks like a theme ID (`^[a-z][a-z0-9-]{0,31}$`), because another version of the site
may know it: after a rollback, or while two versions are live during a deploy, a choice
made on the newer version isn't lost. Any other value is removed. When storage is
blocked or missing, or reading it throws, the page shows Default; the theme manager then
applies a choice to the open page only.

**The attributes.** The choice is applied to `<html>` through its `dataset`, never
written into markup, CSS or a selector:

| Attribute | |
|---|---|
| `data-theme` | The theme the page shows, the one the stylesheets select |
| `data-theme-pref` | The user's choice |

They differ for the `system` choice (Sistema) only: `data-theme` is then `dark` or
`default`, following the operating system's setting
(`matchMedia('(prefers-color-scheme: dark)')`), and changes when that setting does. So
the stylesheets only ever select an actual theme, and the dark values are written once.

A theme changes at once, without a reload: every value is a `var()` of a token, and
animations whose keyframes use a token (the recording indicator of the tool pages) take
the new value while they run, in Chromium, Firefox and WebKit.

**Before the first paint.**
[`views/templates/theme-script.ejs`](../views/templates/theme-script.ejs),
included by `views/templates/head.ejs` before any stylesheet or other script, inlines
`src/ui/theme.js` and runs `startTheme(window)`, so the page is painted in the chosen
theme from the start. Any error in the script leaves the page in Default. The reference
replay page (`views/pages/replay.ejs`) does not include `head.ejs`: it includes the
partial with a script of its own, `app.locals.replayThemeScript` (see **Replay pages**
below).

The script's text is built when the app starts (`themeScript()` and
`replayThemeScript()` in `src/ui/index.js`, the `themeScript` and `replayThemeScript`
app locals) and has nothing from the request in it: it is the same on every page of a
kind, so a Content-Security-Policy can allow it by hash or by nonce. A hash is computed
from the app local when the app starts, since it changes with `theme.js`; a nonce needs
only `nonce="<%= cspNonce %>"` on the one `<script>` of the partial. The replay page
also has an inline `init` script, which carries values of the request, and an inline
`<style>`, so it needs a nonce anyway.

**The theme manager.** `/ui/header.js` and `replay-ui.js` bundle `src/ui/theme.js` too.
`createThemeManager(window)` returns:

| | |
|---|---|
| `get()` | The stored choice, checked; Default when there is none |
| `set(id)` | Stores the choice and applies it at once; `false`, with nothing changed, when `id` is not a theme ID |
| `reset()` | Removes the stored choice and applies Default |
| `available()` | The theme IDs |
| `onChange(listener)` | Calls `listener({ preference, theme })` after each change, from any copy of the script on the page (an `aru-themechange` event on `<html>`); returns a function that stops it |
| `start()` | Applies the stored choice, as a page loads |

None of them throws when storage fails. Copies of the script on the same page agree,
since each reads the current choice from `data-theme-pref`.

**The Aparência entry.** Users choose a theme in the site header's main menu, under
Aparência: a radio group with a radio for each ID of `THEME_IDS`, in its order, named
in `translations/menu.yml`, that applies a theme through `set(id)` as soon as it is
chosen ([site-header.md](site-header.md#the-aparência-entry)).

Any script on the page can fire an `aru-themechange` event, so a listener treats its
`detail` as a hint: it checks the values with `isThemeId`, or reads `get()`, and never
writes them into markup.

**Resetting with `?theme=default`.** A page address with the query pair
`theme=default` (exactly that text) resets the choice: the early script removes the
stored value instead of reading it, and shows Default. Any other `theme=` value is
ignored. The pair is then removed from the address with `history.replaceState`, keeping
the rest of it, so a reload, a bookmark or a link built from the address (such as the
language switch) doesn't reset a choice made afterwards. It is handled in the browser
only. The server never acts on `theme`, and the search pages drop it from the
parameters they carry into their links, forms and result requests
(`src/utils/sanitize-search-params.js`), for the same reason.

**Replay pages.** The replay UI follows the choice as the webapp pages do
([replay-ui.md](replay-ui.md#the-theme)): `replay-ui.js` applies it in `init`, with the
theme manager it bundles, and its Aparência entry changes it. The address of a replay
page is the archived page's, query included (`/wayback/<timestamp>/<url>`), so there
`theme=default` belongs to the archived page: it resets nothing and stays in the address.
A replay page applies the stored choice only, with `startReplayTheme(window)`: in the
reference replay page's early script (`replayThemeScript()` in `src/ui/index.js`, the
`replayThemeScript` app local, which `views/pages/replay.ejs` gives `theme-script.ejs`
as its `themeScript`), and in `init`. Nothing else chooses the theme of a replay page:
not the `init` options, the messages of the replayed page or its address. The archived
page in the replay iframe is a document of its own, and the theme never reaches it: no
script sets an attribute on it or adds a style to it.

## The tokens

Each table says what the token's colour is drawn on (the On column), so a theme that
changes a background knows which colours have to change with it. The backgrounds come
in groups:

- **light**: the page background and the light surfaces (`--aru-color-background`,
  `--aru-color-surface` and the others in Surfaces). A dark theme darkens them, and
  lightens what is drawn on them;
- **dark**: the site header and its menus, the footer, the versions lists, the bar of
  the tool pages and its status, and the message shown after copying a link
  (`--aru-color-header-bg`, `--aru-color-footer-bg`, `--aru-color-status-bg`,
  `--aru-color-toast-bg`). They stay dark in every theme: several of the colours drawn
  on them are translucent whites, which only work on a dark colour. The header bar may
  also carry a gradient (`--aru-gradient-header`): what is drawn on it has to pass at
  every colour of the gradient;
- **accent**: the accent colours (`--aru-color-accent`, `--aru-color-accent-strong`,
  `--aru-color-accent-pressed`): buttons and selected or pressed controls, drawn on the
  light backgrounds;
- **overlay**: the overlays behind the menus, dialogs, modals and the AnyPicker date
  picker (`--aru-color-overlay`, `--aru-color-overlay-strong`), dark in every theme;
- **card images**: the images of the homepage cards, the same light pictures in every
  theme;
- **date box**: the boxes of the date slider (`--aru-color-date-box`,
  `--aru-color-date-box-pressed`), `calendar.svg` used as a mask and filled with the
  token. On hover the box is only an outline, and the year and day take
  `--aru-color-accent` on the page.

In the On column:

- a background is in brackets with its group: `(light)` is one of the light
  backgrounds, `(dark)`, `(accent)` and `(overlay)` likewise. A background that belongs
  to no group gives what it is drawn on, `(on dark)`, and the colours drawn on it name
  it;
- a group without brackets is what the colour is drawn on: a dark theme lightens the
  colours marked `light`;
- a token name is the one background the colour is drawn on;
- **any** marks shadows, fonts and radii, which work under any theme as they are.

A translucent colour (an alpha below 1) is composited over the background its On column
gives: for `dark`, `--aru-color-header-bg` (`--aru-color-footer-bg` in the footer). A
translucent background says what it is drawn over. Its contrast is that of the
composited colour.

### Core

The tokens a personalised theme may edit.
([#282](https://github.com/arquivo/arquivo-webapp-eros/issues/282) decides how a
personalised theme edits them and how the other tokens follow.)

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-background` | `#fff` | (light) | The page and content background; fields (through `--aru-color-field-bg`), table headings, dialogs; the background of buttons on hover (through `--aru-color-button-hover-bg`) |
| `--aru-color-surface` | `#f5f5f5` | (light) | Cards, modals, tables, date pickers, image cards, scrollbar tracks |
| `--aru-color-text` | `#000` | light | Text; the border of the date picker input when focused |
| `--aru-color-text-muted` | `#595959` | light | Secondary text, such as the ASCII form of a host |
| `--aru-color-link` | `#1c73bd` | light | Links; the Cancel and Set buttons of the AnyPicker date picker |
| `--aru-color-link-visited` | `#83077d` | light | Visited result titles |
| `--aru-color-accent` | `#1c75c0` | (accent) | Buttons (through `--aru-color-button-bg`) and their text on hover (through `--aru-color-button-hover-text`), selected and active controls, the date slider's handles and its year and day on hover, the tooltip of the search impact graph |
| `--aru-color-on-accent` | `#fff` | accent; date box | Text and icons on the accent colour; the year and day of the date slider; the focus outline inside a date picker day and a date slider box |
| `--aru-color-border` | `#8e8e8e` | light | Borders of inputs and selects |
| `--aru-color-focus` | `#1c75c0` | light | The focus outline of every control on the light backgrounds, and of a button or date picker day while hovered. On the dark backgrounds and the overlay the outline is `--aru-color-header-focus`; inside a button it is `--aru-color-button-text`; inside a date picker day and a date slider box, `--aru-color-on-accent` |
| `--aru-color-header-bg` | `#033f72` | (dark) | The site header, its menus, the replay UI and URL search versions lists |
| `--aru-color-header-text` | `#fff` | dark | Text and icons on the header background; links on dark backgrounds; the ring of the recording indicator, on `--aru-color-status-bg` |
| `--aru-font-family-base` | `Arial, sans-serif, Helvetica` | any | Text of the webapp pages |
| `--aru-radius` | `4px` | any | Corners of buttons, inputs, header buttons and the days of the date picker, and of the message shown after copying a link |

### Surfaces

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-surface-muted` | `#f0f0f0` | (light) | Homepage cards, the footer's institutional strip |
| `--aru-color-surface-hover` | `#e9e9e9d1` | (light) | An image card on hover, over `--aru-color-background` |
| `--aru-color-surface-translucent` | `#f5f5f57a` | (light) | The close button of the modals, over the modal (`--aru-color-surface`) |
| `--aru-color-surface-message` | `#f6f6f6` | (light) | The lists in the no-results and suggestion messages |
| `--aru-color-input-hover-bg` | `rgb(239, 249, 252)` | (light) | The date picker input on hover and focus |
| `--aru-color-track` | `darkgray` | light | The date slider's track, the bars of the search impact graph |

### Text

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-text-emphasis` | `#333` | light | The number in the estimated results |
| `--aru-color-text-hint` | `#555` | light | Hints in the modals and the replay UI dialogs |
| `--aru-color-link-hover` | `#00294c` | light | Links in the advanced search hints, on hover and focus |
| `--aru-color-link-pressed` | `#1a6eb5` | `--aru-color-surface` | The recording URL of ArchivePageNow, pressed, in its modal |

### Accent states

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-accent-strong` | `#033f72` | (accent) | The slider handle on hover, the selected day of the date picker, pressed years, the preloader, the titles of the replay UI dialogs |
| `--aru-color-accent-pressed` | `#00101e` | (accent) | A button while pressed (through `--aru-color-button-pressed-bg`) |
| `--aru-color-on-accent-pressed` | `#f9fcff` | `--aru-color-accent-pressed`, `--aru-color-accent-strong` | Text on a pressed button (through `--aru-color-button-pressed-text`) and on the selected day |

### Buttons and fields

The buttons and fields have tokens of their own, whose Default is the token they take in
Default, so that a theme can draw them unlike the controls of its accent colour and its
page. The shadows draw a bevel inside the border, and change no size, and the gradient a
gloss over the button's colour (see [What is a token](#what-is-a-token) for shadows and
gradients). The windows' edge has a token too, the buttons' raised bevel unless a theme
gives the windows an edge of their own. A button's states are drawn alike in its
families: the page's buttons and the Visitar link of the image details (`public/css`),
the bar buttons of the site header (`src/ui/header.css`), and the replay UI's buttons,
which are the cookie notice's, the link to the versions table and the dialogs'
(`src/replay-ui/replay-ui.css`). In Default, pressing a bar button or a replay UI button
only removes its raised look, and the dialogs' buttons don't change on hover; in the
other themes they take the hover and pressed tokens too.

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-field-bg` | `var(--aru-color-background)` | (light) | Text fields, and selects in the themes other than Default |
| `--aru-color-button-bg` | `var(--aru-color-accent)` | (accent) | Buttons at rest: the page's buttons, the bar buttons of the site header, the buttons of the replay cookie notice and the replay UI dialogs' first button, the link to the versions table of the replay UI, the Visitar link of the image details |
| `--aru-color-button-text` | `var(--aru-color-on-accent)` | `--aru-color-button-bg` | Their text, and the focus outline inside them, also while pressed |
| `--aru-color-button-border` | `var(--aru-color-button-bg)` | light | Their border, at rest and on hover; it frames a button whose face stands out little from the page |
| `--aru-color-button-hover-bg` | `var(--aru-color-background)` | (light) | Those buttons on hover; in the themes other than Default, also the replay UI dialogs' buttons |
| `--aru-color-button-hover-text` | `var(--aru-color-accent)` | `--aru-color-button-hover-bg` | Their text on hover |
| `--aru-color-button-pressed-bg` | `var(--aru-color-accent-pressed)` | (accent) | A page button and the Visitar link while pressed; in the themes other than Default, also the bar buttons and the replay UI's buttons |
| `--aru-color-button-pressed-text` | `var(--aru-color-on-accent-pressed)` | `--aru-color-button-pressed-bg` | Their text; in the themes other than Default, their focus outline while pressed with the keyboard under the pointer |
| `--aru-color-button-pressed-border` | `var(--aru-color-button-pressed-bg)` | light | Their border while pressed; a theme whose pressed colour doesn't frame the button on the page or the bar keeps the button's edge (`var(--aru-color-button-border)`) |
| `--aru-shadow-raised` | `none` | any | Those buttons at rest and on hover, and the replay UI dialogs' other buttons |
| `--aru-shadow-sunken` | `none` | any | A pressed button, the text fields and selects of the forms, the month and year of the date picker, the date picker input and the search field of the replay UI dialogs; the search field in Retro 1995, Retro 2000, Retro 2005 and GeoCities |
| `--aru-shadow-window` | `var(--aru-shadow-raised)` | any | The edge of the windows: the replay UI dialogs, and the modals in Retro 1995, Retro 2000 and GeoCities |
| `--aru-gradient-button` | `none` | `--aru-color-button-bg` | A gradient drawn over the colour of every button that takes `--aru-shadow-raised`, at rest, on hover and pressed, and of the replay UI dialogs' other buttons; the menus' entries and the close buttons have none |

### Borders

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-border-input` | `#949494` | light | The search field and its button |
| `--aru-color-border-card` | `#e7e7e7` | light | Page search result cards |
| `--aru-color-line` | `#ccc` | light | Dividers: above the navigation of the search results, below the ArchivePageNow recording title |

### Tables

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-table-border` | `#b3b3b34d` | `--aru-color-surface` | The left border of every table cell: the URL search table and the days of the jQuery UI date picker |
| `--aru-color-table-text` | `#00294c` | light | Text of every table: the URL search versions table, the format list of the advanced searches and the cells of the jQuery UI date picker |
| `--aru-color-table-link-bg` | `#e3ecf3` | (light) | A link in a table cell: a version in the URL search table (the date picker's days set their own) |
| `--aru-color-table-link-outline` | `#cccccc8a` | `--aru-color-surface` | Its outline |

### Messages and states

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-danger` | `#ee0000` | light | Errors (ArchivePageNow) |
| `--aru-color-notice-text` | `#c73676` | `--aru-color-notice-bg` | The no-results message |
| `--aru-color-notice-bg` | `#fbf2f2` | (light) | The no-results message |
| `--aru-color-success-bg` | `#f2fbf6` | (light) | The search suggestion message |
| `--aru-color-message-text` | `#70757a` | light | Text around the no-results and suggestion messages, inherited only by their visually hidden headings, so it has no pair to check |

### Overlays and shadows

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-overlay` | `rgba(0, 0, 0, 0.65)` | (overlay) | Behind the menus, dialogs and modals, over the page |
| `--aru-color-overlay-strong` | `rgba(0, 0, 0, 0.75)` | (overlay) | Behind the AnyPicker date picker, over the page |
| `--aru-color-shadow-header` | `rgba(0, 0, 0, 0.3)` | any | Below the header bar |
| `--aru-color-shadow-raised-hover` | `rgba(0, 0, 0, 0.25)` | any | The search field and page result cards on hover |
| `--aru-color-shadow-image-card-hover` | `rgb(0 0 0 / 20%)` | any | An image card on hover |
| `--aru-color-shadow-image-hover` | `rgb(0 0 0 / 60%)` | any | The picture of an image result on hover |
| `--aru-color-shadow-modal` | `#000` | any | Around the modals |
| `--aru-color-overlay-icon` | `#ccc` | overlay | The arrows beside the image details modal, on the overlay |
| `--aru-color-overlay-icon-hover` | `#fff` | overlay | Those arrows on hover |

### Site header, menus and replay UI

| Token | Default | On | For |
|---|---|---|---|
| `--aru-gradient-header` | `none` | (dark) | A gradient drawn over `--aru-color-header-bg` on the site header's bar, which holds the replay UI's cookie notice too; its menus and the versions lists stay `--aru-color-header-bg` (see [What is a token](#what-is-a-token) for gradients) |
| `--aru-color-header-focus` | `var(--aru-color-header-text)` | dark | The focus outline on the dark backgrounds: the header and its menus, the versions lists, the footer except its institutional strip, and the arrows of the image details on the overlay |
| `--aru-color-header-line` | `rgba(227, 227, 227, 0.18)` | dark | Dividers in the menus and the replay versions list |
| `--aru-color-header-notice-line` | `#3b668b` | dark | The line above the replay cookie notice |
| `--aru-color-menu-hover-bg` | `var(--aru-color-header-text)` | (on dark) | A menu entry or version on hover, the selected version |
| `--aru-color-menu-hover-text` | `var(--aru-color-header-bg)` | `--aru-color-menu-hover-bg` | Its text, and its focus outline |
| `--aru-color-toast-bg` | `#011b31` | (dark) | The message shown after copying a link |
| `--aru-color-dialog-text` | `#222` | light | Text of the replay UI dialogs |
| `--aru-color-dialog-input-border` | `#888` | light | The search field of the replay UI dialogs |
| `--aru-color-dialog-button-border` | `var(--aru-color-button-border)` | light | The border of the replay UI dialogs' other buttons, which are drawn in `--aru-color-background` with `--aru-color-accent` text |
| `--aru-font-family-ui` | `Roboto, Arial, Helvetica, sans-serif` | any | The site header and the replay UI |

### Footer

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-footer-bg` | `var(--aru-color-header-bg)` | (dark) | The footer |
| `--aru-color-footer-text` | `#444` | dark | The footer's base text colour, inherited only by its visually hidden headings, so it has no pair to check |
| `--aru-color-footer-heading` | `#ffffffeb` | dark | The footer's headings |
| `--aru-color-footer-link` | `#ffffffc4` | dark | The footer's links |
| `--aru-color-footer-link-hover` | `var(--aru-color-header-text)` | dark | The footer's links on hover and pressed |

### Search fields and the date slider

| Token | Default | On | For |
|---|---|---|---|
| `--aru-font-family-field` | `Arial, sans-serif` | any | The search fields and the date slider's inputs; in [the retro themes](#the-themes), every text field and select |
| `--aru-color-date-box` | `#1c73ba` | (date box) | The date slider's boxes, and their outline on hover |
| `--aru-color-date-box-pressed` | `#184171` | (date box) | A pressed date slider box |
| `--aru-color-date-day-line` | `#ffffff6b` | date box | The line above the day and month of the date slider |
| `--aru-color-slider-handle-ring` | `#eef9ffed` | `--aru-color-accent-strong` | The ring of the slider handle while dragged |
| `--aru-color-slider-handle-glow` | `rgb(255 255 255 / 30%)` | any | The shadow of the slider handle while dragged |
| `--aru-color-form-hint` | `#777676` | light | Hints of the advanced search forms |

### Date pickers (jQuery UI and AnyPicker)

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-datepicker-today-bg` | `#c9e9ff` | (light) | Today in the jQuery UI date picker |
| `--aru-color-datepicker-today-text` | `#3f3f3f` | `--aru-color-datepicker-today-bg` | Its text, and its focus outline |
| `--aru-color-datepicker-prompt` | `#707070` | light | The prompt under the date picker input (not `::placeholder`) |
| `--aru-color-datepicker-border` | `#d7d7d7` | light | The border of the AnyPicker date picker, and the lines of its header and selected row |
| `--aru-color-datepicker-bg` | `#fff` | (light) | The AnyPicker date picker, the vendor's white |
| `--aru-color-datepicker-fade` | `rgba(255, 255, 255, 0.7)` | (light) | The fade over the AnyPicker rows above and below the selected one, over `--aru-color-datepicker-bg` |

### Search results

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-result-title` | `#1a0dab` | light | Page result titles |
| `--aru-color-result-url` | `#008579` | light | Page result URLs |
| `--aru-color-result-text` | `#4d5156` | light | Page result snippets and dates |
| `--aru-color-result-count` | `#535353` | light | The estimated results |
| `--aru-color-image-link` | `#007878` | light | Links of the image results |
| `--aru-color-image-details-label` | `#707070` | light | Labels of the image technical details |
| `--aru-color-image-details-value` | `#646464` | light | Values of the image technical details |
| `--aru-color-image-details-caption` | `#707070` | light | Secondary text of the image details |
| `--aru-color-image-details-line` | `#cccccc69` | `--aru-color-surface` | Dividers in the image details |
| `--aru-color-image-details-scrollbar` | `#bdbdbd` | `--aru-color-surface` | The scrollbar of the image details |
| `--aru-color-modal-scrollbar` | `#d6d6d6` | `--aru-color-surface` | The scrollbar of the modals |

### URL search

| Token | Default | On | For |
|---|---|---|---|
| `--aru-color-versions-year-line` | `#ffffff2b` | dark | Dividers between the years of the versions list |
| `--aru-color-versions-hour-line` | `#cccccc47` | dark | Dividers between the versions of a day, in the versions list and the table's navigation |
| `--aru-color-versions-count-border` | `#ffffff7d` | dark | The border of the number of versions |
| `--aru-color-versions-hover-text` | `#224d75` | `--aru-color-menu-hover-bg` | A year or month on hover |
| `--aru-color-versions-pressed-bg` | `#00294c` | (dark); `--aru-color-menu-hover-bg` as a border | A month or version link while pressed; the number of versions' border on hover |

### Homepage cards, ArchivePageNow and the tool pages

| Token | Default | On | For |
|---|---|---|---|
| `--aru-font-family-card` | `Roboto, sans-serif` | any | Homepage card text, the ArchivePageNow notice |
| `--aru-font-family-status` | `Arial, Helvetica, sans-serif` | any | The text of the preloader |
| `--aru-color-tool-title` | `#002849` | light | The ArchivePageNow title |
| `--aru-color-example-text` | `#767676` | light | The ArchivePageNow example |
| `--aru-color-status-bg` | `#04252f` | (dark) | The status in the bar of the tool pages |
| `--aru-color-status-text` | `bisque` | `--aru-color-status-bg` | Its text |
| `--aru-color-pulse` | `rgba(255, 255, 255, 0.5)` | `--aru-color-status-bg` | The start of the recording indicator's pulse |
| `--aru-color-card-text` | `#000` | card images | Homepage card text, on the card images |
| `--aru-color-card-image-bg` | `#f0f0f0` | (card images) | Behind each card image, so that the card text reads while the image loads or if it fails to |
| `--aru-color-status-alert` | `#ff3a3a` | `--aru-color-status-bg` | The recording indicator and the alternating status text, on the status |

### Corner radii

| Token | Default | On | For |
|---|---|---|---|
| `--aru-radius-small` | `3px` | any | Messages, tags, homepage card corners, image results and the image in their details, the tooltip of the search impact graph, the date picker input when focused |
| `--aru-radius-large` | `5px` | any | Cards, modals and their close button, the search field, the fields of the advanced searches, the preloader |
| `--aru-radius-dialog` | `6px` | any | The replay UI dialogs |
| `--aru-radius-slider-handle` | `10px` | any | The slider handle |
| `--aru-radius-preloader-dot` | `10px` | any | The preloader's dots |
| `--aru-radius-slider-handle-dragged` | `20px` | any | The slider handle while dragged |
| `--aru-radius-pill` | `50px` | any | The status in the bar of the tool pages |

## The themes

| ID | Name (PT / EN) | |
|---|---|---|
| `default` | Predefinido / Default | The `:root` values: the site as it always looked |
| `dark` | Escuro / Dark | [A calm dark palette](#escuro-the-dark-theme) |
| `retro-1995` | Retro 1995 | [The Web of 1995](#retro-1995): a grey page, Times type, blue links and bevelled buttons |
| `geocities` | GeoCities | [The personal homepages of the late 1990s](#geocities): a starry sky, Comic Sans, yellow buttons and a rainbow |
| `retro-2000` | Retro 2000 | [The Web of 2000](#retro-2000): Verdana type, blue links, orange buttons and a gradient header |
| `retro-2005` | Retro 2005 | [The Web 2.0 of 2005](#retro-2005): a sky-blue page, round corners, a glossy blue bar and glossy lime buttons |
| `system` | Sistema / System | Shows `dark` or `default`, following the operating system's setting; never another theme |

The table and the Aparência entry list the themes in the order of `THEME_IDS`: Default
and Escuro, the themes of past eras from the oldest, then Sistema. The retro themes are
those whose ID starts with `retro-` (Retro 1995, Retro 2000 and Retro 2005), which some
rules name by that prefix; GeoCities isn't one.

### The logos

A logo is drawn for a light or a dark background, so each place shows the version for
the colour behind it in the theme, not for the theme's name:

| Where | Behind it | Shows |
|---|---|---|
| The site header | `--aru-color-header-bg`, dark in every theme | `arquivo-ai2-logo-white.svg` |
| The footer's institutional strip | `--aru-color-surface-muted`: dark in Escuro, light in the other themes | `ai2-logo.svg` on a light strip, `ai2-logo-white.svg` on a dark one |
| The 404 page | `--aru-color-background`: dark in Escuro, light in the other themes | `arquivo-ai2-logo.svg` on a light page, `arquivo-ai2-logo-white.svg` on a dark one |
| A shared link (`og:image`) | Chosen by the social network, light or dark | `arquivo-ai2-logo.png`, the PNG of `arquivo-ai2-logo.svg`, transparent, in every theme |

The version for a dark background is a second `<img>`, `hidden` in the markup and
`loading="lazy"`, so that a page that never shows it, in another theme or in print,
doesn't load it. The swap rules (`styles-footer.css`, `styles-arquivo-404.css`) name the
themes whose strip or page is dark: a theme with a dark one adds itself there.

### What every theme other than Default changes

Besides its tokens, every theme other than Default changes these, in rules for every
theme but Default (`:not([data-theme="default"])`), all in `public/css` unless noted.
Each theme's section lists what it changes besides them.

| | |
|---|---|
| Selects | The same colours as text fields, `--aru-color-field-bg` and `--aru-color-text`: Default keeps the browser's own select (a light grey in Chromium once a border is set, which no single value gives in every browser) |
| Placeholders | `--aru-color-text-muted`: Chromium's grey (`#757575`) reads on Default's white fields (4.61:1), not on the dark ones (3.81:1), and WebKit's (`#a9a9a9`) on no white field (2.35:1). Default keeps each browser's own placeholder |
| The selected date picker day | A 2px ring inside it, in its text colour: its lighter blue is close to the other days' |
| A focused date picker day | Its outline, inside it in its text colour, is dashed, so that it isn't taken for the selected day's ring |
| Buttons on hover and pressed | The bar buttons of the site header and the replay UI's buttons take `--aru-color-button-pressed-bg` and `--aru-color-button-pressed-text` while pressed, and the replay UI dialogs' buttons `--aru-color-button-hover-bg` and `--aru-color-button-hover-text` on hover, as the page's buttons do (`src/ui/header.css`, `src/replay-ui/replay-ui.css`). Escuro's pressed buttons are its light `#e6f2fc` with dark text, 15.77:1 |
| Checkboxes | `accent-color: var(--aru-color-accent)`, instead of the browser's blue, also in the replay UI dialogs (`src/replay-ui/replay-ui.css`). The Aparência entry's radios keep the browser's, on the header's colour |
| A pressed button's focus | A button or the Visitar link pressed with the keyboard while the pointer is over it draws its outline in `--aru-color-button-pressed-text`: `--aru-color-focus` is 1.43:1 on the dark theme's pressed colour. The theme condition is in `:where()`, so the rule weighs as much as the own rules of the buttons whose outline is drawn on something else (the header and its menus, the close buttons), which come after it (`header.css` loads after `styles.css`) or weigh more; the image arrows are left out |
| Iframes | Every iframe keeps Default's `color-scheme`: see [Archived pages](#archived-pages) |

Except in Escuro, `--aru-color-datepicker-bg` stays Default's white, so the disabled
rows of the AnyPicker date picker keep the vendor's grey at Default's 2.68:1 (inactive,
so exempt from SC 1.4.3).

## Escuro, the dark theme

`dark` (Escuro) is a calm, low-glare palette for long reading: a deep blue-grey page
(`--aru-color-background` `#121a22`), surfaces a step lighter for each level of
elevation, off-white text (`#e2e7ec`) and the Arquivo.pt blues lightened to read on the
page. Pressed and selected states go lighter, further from the page, as Default's go
darker. Its values are the `:root[data-theme="dark"]` block of `tokens.css`, with
`color-scheme: dark`.

- **What keeps its Default value:** the dark backgrounds and what is drawn on them (the
  header and its menus, the footer, the versions lists, the bar and status of the tool
  pages, the copy-link message), the overlays and shadows, the homepage cards' text and
  pictures, the fonts and the radii. The header keeps its `#033f72`, the site's
  identity, distinct from the page in hue. Only a hovered menu entry or version is
  softer, `--aru-color-menu-hover-bg` `#dcebf8` instead of white, the brightest flash
  on a dark page.
- **Contrast:** every text pair of the theme is at least 6.7:1 (placeholders
  6.86:1), input borders 3.67:1 on the surface and the focus outline 9.8:1. The status
  alert, a dark-group token, keeps Default's 4.51:1.

What it changes besides the tokens and [what every theme other than Default
changes](#what-every-theme-other-than-default-changes), all in `public/css` unless
noted:

| | |
|---|---|
| The page's canvas | `--aru-color-background`, in every theme (`styles.css`) |
| Text fields | A rule of no specificity gives text inputs and text areas `--aru-color-field-bg` and `--aru-color-text` in every theme, the browser's own white and black in Default; under a dark `color-scheme` the browser draws them grey |
| The search field's magnifier | `magnifier.svg` is drawn in black: from 768px up, where the field shows it, the dark theme shows `magnifier-mobile.svg`, the same icon in white |
| The date slider's boxes | `calendar.svg` used as a mask on a `::before`, filled with `--aru-color-date-box`, in every theme |
| The AI² logo of the footer | The version for a dark strip, `ai2-logo-white.svg` (AI²'s own, white with the same teal and green squares), from the `footer.institutional.ai2-logo.src-white` translation ([The logos](#the-logos)). In forced colours, which paint the strip in the system's background, every theme shows `ai2-logo.svg` on a white plate |
| The 404 page's logo | The version for a dark page, the header's own `arquivo-ai2-logo-white.svg` ([The logos](#the-logos)). In forced colours, which paint the page in the system's background, every theme shows `arquivo-ai2-logo.svg` on a white plate |
| The homepage cards | The pictures are drawn for dark text and stay. `--aru-color-card-image-bg`, behind each, keeps the text readable while a picture loads or if it fails to |
| Vendor colours | AnyPicker sets white backgrounds, black rows, grey lines and a white fade, and jquery.modal a white `div.modal`: each takes the token whose Default is the vendor's value (`--aru-color-datepicker-bg`, `--aru-color-text`, `--aru-color-datepicker-border`, `--aru-color-datepicker-fade`; `--aru-color-background` for the modal), in every theme. Disabled AnyPicker rows keep the vendor's grey, which reads on either background. jQuery UI's own colours never show: `styles.css` sets, with tokens, those of every part of the date picker and the slider that is drawn |
| The Aparência entry's radios | `color-scheme: light` (`src/ui/header.css`): the menu is dark in every theme, so its radios stay white |

## Retro 1995

`retro-1995` (Retro 1995) is the Web of 1995 as Netscape Navigator drew it on Windows
95: a grey page (`#c0c0c0`) with black text in Times New Roman, the browsers' own link
blue (`#0000ee`) and visited purple (`#551a8b`), square corners, the header and footer as
a navy title bar (`#000080`), grey buttons with a raised bevel, sunken while pressed,
and white fields with a sunken bevel. A selected control is navy with white text, the
selected day and a pressed date box Windows 95's purple (`#800080`), and messages its
tooltip yellow (`#ffffe1`). Its values are the `:root[data-theme="retro-1995"]` block of
`tokens.css`, with `color-scheme: light`.

- **Colours of the era that don't meet AA** take the nearest value that does: the
  "active link" red `#ff0000` (2.20:1 on the grey) is `#990000` (4.90:1), for links on
  hover and pressed and for errors; the desktop teal `#008080` (2.62:1) is `#004f4f`
  (5.17:1), for result URLs; the `#808080` border grey (2.17:1) is `#404040` (5.70:1)
  on the borders of fields, and stays only where no 3:1 is needed (card lines,
  dividers, the slider's track, scrollbars).
- **Fonts** are the system's, with no web font: Times New Roman for the page,
  "Microsoft Sans Serif" (Windows 95's interface font) with Arial and Helvetica after it
  for the header and the replay UI, and Courier New, Netscape's fixed-width form text,
  for the text fields, the selects, the date boxes and the preloader.
- **What keeps its Default value:** the dark backgrounds' colours drawn on the navy (the
  menus' hover, the footer's links, the lines of the versions lists), the status of the
  tool pages, the overlays and shadows, and the homepage cards' text and pictures. In
  the versions lists, a year or month on hover is the navy (`#000080`, 16.01:1 on white)
  and a pressed month or version Windows 95's purple (`#800080`, white on it 9.42:1).
  The copy-link message is the navy too (white on it 16.01:1), and the line above the
  replay cookie notice the border grey (`#808080`).
- **The logos:** the header is navy and the footer's strip (`#dfdfdf`) and the 404 page
  light, so they show the same logos as Default ([The logos](#the-logos)).
- **Contrast:** every text pair is at least 4.90:1 on the page and more on the
  surfaces, except the status alert of the tool pages, a dark-group token that keeps
  Default's 4.51:1. Placeholders are `--aru-color-text-muted`, 10.4:1 on the white
  fields. Borders of fields are 5.70:1 on the page; the focus outline is black, 11.5:1
  on the page and inside a grey button, and white inside a navy control (16:1).

What it changes besides the tokens and [what every theme other than Default
changes](#what-every-theme-other-than-default-changes), all in `public/css` unless
noted:

| | |
|---|---|
| Buttons | Grey (`--aru-color-button-bg`), with black text and a raised bevel (`--aru-shadow-raised`), and still grey with black text but sunken while pressed (`--aru-color-button-pressed-bg`, `--aru-shadow-sunken`): the page's buttons, the Visitar link of the image details, the header's Menu and Opções (`src/ui/header.css`), and the replay UI's buttons (`src/replay-ui/replay-ui.css`). On hover they keep Default's tokens: the page's background with accent text, the replay UI dialogs' buttons too. The close buttons of the modals keep the bevel, as Windows 95's close box; the menus' entries and the arrows of the image details have none |
| Fields | White (`--aru-color-field-bg`) with a sunken bevel, also the replay UI dialogs' search field. The search field's bevel, `!important` at rest because `public/js/functions.js` sets an inline shadow when the pointer leaves it, is a rule that names the themes that draw one on it, Retro 1995, Retro 2000, Retro 2005 and GeoCities ([What is a token](#what-is-a-token)) |
| The fields' font | Every text field and select is drawn in `--aru-font-family-field`, in a rule for the themes whose ID starts with `retro-`, with no specificity, so a field's own font wins: themes whose ID doesn't start with `retro-` keep the browser's own. The search field keeps its height, and the date boxes and search tools buttons their fit (`DateBoxTest.spec.js`, `SearchToolsButtonsTest.spec.js`) |
| Windows | The replay UI dialogs and the modals take the raised bevel (`--aru-shadow-window`); the modals keep their own shadow too, in a rule that names the themes that draw an edge on them, Retro 1995, Retro 2000 and GeoCities |
| The date boxes | Courier New is wider than Default's field font: the day and month take 10px instead of 11px, so a two-digit day and its month fit on one line (`e2e/webapp/theme/DateBoxTest.spec.js` checks every theme) |

## Retro 2000

`retro-2000` (Retro 2000) is the Web around 2000 as Internet Explorer 5 showed it on
Windows 98 and 2000, on the portals of the time: white pages (`#fff`) with black text in
Verdana, Internet Explorer's own link blue (`#0000ff`) and visited purple (`#800080`),
pale blue boxes (`#e6eef7`) for the cards, modals, date pickers and messages, as the
portals tinted their table cells, green result URLs, square corners, and orange buttons
(`#ff9900`) with a one-line outset edge. The header is a Windows 2000 title bar: navy
(`#0a246a`) with the title bar's gradient to a lighter blue; the footer, the menus and
the versions lists are the solid navy. A selected control is web-safe steel blue
(`#336699`) with white text, the selected day and a pressed date box web-safe navy
(`#003366`), and today, a version in the URL table and the no-results message web-safe
cream (`#ffffcc`). Its values are the `:root[data-theme="retro-2000"]` block of
`tokens.css`, with `color-scheme: light`.

| | |
|---|---|
| PT | A Web por volta de 2000, como o Internet Explorer 5 a mostrava no Windows 98 e 2000: páginas brancas em Verdana, ligações azuis, as caixas azul-claras e os botões cor de laranja dos portais da época, e um cabeçalho azul-escuro com o gradiente da barra de título do Windows. |
| EN | The Web around 2000, as Internet Explorer 5 showed it on Windows 98 and 2000: white pages in Verdana, blue links, the pale blue boxes and orange buttons of the portals of the time, and a navy header with the title-bar gradient of Windows. |

- **Colours of the era that don't meet AA** take the nearest value that does: the
  web-safe hover orange-red `#cc3300` (4.44:1 on the boxes) is `#b82e00` (5.23:1), for
  the links of the advanced search hints on hover and focus and the ArchivePageNow
  recording URL while pressed (`--aru-color-link-hover`, `--aru-color-link-pressed`; the
  other links keep their blue on hover); the green `#008000` (4.39:1 on the boxes) is
  the web-safe `#006600` (6.18:1), for result URLs; the title bar's light blue
  `#a6caf0`, which white text doesn't read on (1.70:1), ends the header's gradient as
  `#2a5a96` (7.00:1). `#99b3cc`, a light steel blue below 3:1, is used only where no 3:1
  is needed (card lines, dividers, table lines, the slider's track, scrollbars).
- **Fonts** are the system's, with no web font: Verdana for the page and the homepage
  cards, Tahoma (Windows 2000's interface font) for the header, the replay UI, the
  preloader and the date boxes and search-tools fields. Where they aren't installed,
  each stack names a font of the same proportions before its generic family: DejaVu
  Sans, the family of Bitstream Vera, drawn like Verdana, and DejaVu Sans Condensed for
  Tahoma; the fields' stack, also that of every text field and select, has Arial,
  Default's field font, after them and not Verdana, which is too wide for the date
  boxes. Verdana's width also makes the search tools buttons wrap sooner: below about
  370px the advanced search moves to a row of its own, as it does in every theme once
  the row is full (`e2e/webapp/theme/SearchToolsButtonsTest.spec.js`).
- **What keeps its Default value:** the colours drawn on the navy (the menus' hover, the
  footer's links and headings, the lines of the versions lists), the status of the tool
  pages, the overlays and shadows, the homepage cards' text and pictures, and
  AnyPicker's white background. In the versions lists, a year or month on hover and a
  pressed month or version are web-safe navy (`#003366`, 12.61:1). The copy-link message
  is the title bar's navy (`#0a246a`, white on it 14.25:1), and the line above the
  replay cookie notice a lighter blue (`#5b8fd0`), which shows along the gradient.
- **The logos:** the header is navy, and the footer's strip (`#e6eef7`) and the 404 page
  light, so they show the same logos as Default ([The logos](#the-logos)).
- **Contrast:** every text pair is at least 5.89:1 on the page and 5.03:1 on the boxes,
  except the status alert of the tool pages, a dark-group token that keeps Default's
  4.51:1. Text on the header is at least 7.00:1 along its gradient (the replay date, at
  opacity 0.85, 5.58:1), and the bar buttons' orange stands out from it by 6.66:1 to
  3.27:1. Placeholders are `--aru-color-text-muted`, 7.46:1 on the white fields. Borders
  of fields are 6.00:1 on the page and 5.12:1 on the boxes; the focus outline is black,
  21:1 on the page and 9.81:1 inside an orange button (14.08:1 hovered, 7.15:1 pressed),
  and white inside a steel-blue or navy control (6.00:1 or more). An orange button's
  face is 2.14:1 against the white page: its label identifies it.

What it changes besides the tokens, [what every theme other than Default
changes](#what-every-theme-other-than-default-changes) and Retro 1995's bevel and field
font rules, all in `public/css` unless noted:

| | |
|---|---|
| The header bar | The title bar's gradient, `--aru-gradient-header`, over `--aru-color-header-bg` (`src/ui/header.css`). Forced colours drop it |
| Buttons | Orange (`--aru-color-button-bg`) with black text and a one-line raised edge (`--aru-shadow-raised`, translucent shades of the face): the page's buttons, the Visitar link, the header's Menu and Opções and the replay UI's buttons. On hover they turn a lighter orange, `#ffcc66` with black text (`--aru-color-button-hover-bg`, `--aru-color-button-hover-text`, 14.08:1), and while pressed a deeper orange (`--aru-color-button-pressed-bg`), sunken (`--aru-shadow-sunken`), inside the orange edge (`--aru-color-button-pressed-border`), which stands out from the header's lighter end by 3.27:1 |
| The replay UI dialogs' other buttons | White with steel-blue text, framed in the steel blue (`--aru-color-dialog-button-border`, 6.00:1 on the page), not in the orange, which is 2.14:1 there (`src/replay-ui/replay-ui.css`) |
| Fields and windows | White fields with a one-line sunken edge, and modals and the replay UI dialogs with the raised edge: the search field's and the modals' bevel rules name this theme too ([What is a token](#what-is-a-token)) |
| The date boxes | No rule: the day and month keep 11px. DejaVu Sans Condensed and Arial fit a two-digit day and its month on one line (`e2e/webapp/theme/DateBoxTest.spec.js`), and Tahoma's digits and letters are about as wide as Arial's |

## Retro 2005

`retro-2005` (Retro 2005) is the "Web 2.0" of the mid-2000s, the years of the blogs,
Flickr, del.icio.us, Digg and the first YouTube and Gmail: a pale sky-blue page
(`#f0f6fc`) with white boxes and dark grey text (`#333`) in Lucida Grande, round corners,
a glossy blue header bar (`#2565a8`), big glossy lime buttons (`#a4d65e`) with a darker
green edge and a soft shadow, links in Flickr's blue (`#0063dc`), orange (`#b84a00`) for
what is selected, and pastel messages. Its values are the
`:root[data-theme="retro-2005"]` block of `tokens.css`, with `color-scheme: light`.

| | |
|---|---|
| PT | A Web 2.0 de 2005: uma página azul-céu com caixas brancas de cantos redondos, texto em Lucida Grande, uma barra azul brilhante, grandes botões verde-lima com reflexo e destaques cor de laranja. |
| EN | The Web 2.0 of 2005: a sky-blue page with white boxes and round corners, Lucida Grande type, a glossy blue bar, big glossy lime buttons and orange highlights. |

- **Colours of the era that don't meet AA** take the nearest value that does: the Web
  2.0 orange `#ff6600` (2.94:1 on the page) is `#b84a00` (4.80:1), for the selected day,
  a pressed date box, a dragged slider handle, the replay UI dialogs' titles and the
  links of the advanced search hints on hover and focus; Windows XP's field border
  `#7f9db9` (2.60:1) is `#5f7fa0` (3.84:1); the search engines' green `#008000` (4.72:1)
  is `#2e7d0f` (4.76:1), for result URLs. The lime buttons of the era carried white
  text, about 2:1: here their text is dark green (`#1e3d00`, 7.17:1). `#cfe0f0` and
  `#a9c4de`, pale blues below 3:1, are used only where no 3:1 is needed (card lines,
  dividers, table lines, the slider's track, scrollbars).
- **Fonts** are the system's, with no web font: Lucida Grande (Mac OS X) and Lucida Sans
  Unicode (Windows) for the page, then Verdana; Trebuchet MS, the headline font of the
  Web 2.0 logos, for the header, the replay UI and the homepage cards. The theme keeps
  Default's field font, Arial (`--aru-font-family-field`), for the search fields, the
  date boxes and, as in every retro theme, the other text fields and selects: Lucida
  Grande and Verdana are too wide for the date boxes, and the browsers of 2005 drew
  form text in a font of their own, not the page's.
- **What keeps its Default value:** the colours drawn on the header's blue (the menus'
  hover, the lines of the versions lists), the status of the tool pages, the overlays,
  the homepage cards' text and pictures, and AnyPicker's white background. The footer is
  a deeper blue than the bar (`#173f6b`), so its translucent whites keep Default's
  contrast (links 7.05:1); the versions lists take that blue for a pressed month or
  version (white on it 10.72:1) and the tool pages' title blue `#1f5a96` for a year or
  month on hover (7.09:1). The copy-link message takes the footer's blue too, and the
  line above the replay cookie notice is a lighter blue (`#5b8fd0`).
- **The logos:** the header is blue, and the footer's strip (`#e3effa`) and the 404 page
  light, so they show the same logos as Default ([The logos](#the-logos)).
- **Contrast:** every text pair is at least 4.76:1 on the page and 5.18:1 on the white
  boxes, except the status alert of the tool pages, a dark-group token that keeps
  Default's 4.51:1. White text on the header is 5.99:1 on its colour and more along its
  gloss (the replay date, at opacity 0.85, 4.84:1), and the lime bar buttons stand out
  from it by 3.53:1 or more. Button text is 7.17:1 on the lime and more on the gloss,
  8.71:1 on hover and 6.38:1 pressed; a pressed button keeps its green edge, and its
  face stands out from the bar by 3.13:1. Placeholders are `--aru-color-text-muted`,
  5.85:1 on the white fields. Borders of fields are 3.84:1 on the page, and the buttons'
  green edge 3.87:1; the focus outline is blue, 5.05:1 on the page, 3.93:1 inside a
  hovered button, and white inside a blue or orange control (5.23:1 or more).

What it changes besides the tokens, [what every theme other than Default
changes](#what-every-theme-other-than-default-changes), Retro 1995's field font rule and
the search field's bevel rule, all in `public/css` unless noted:

| | |
|---|---|
| The header bar | A gloss, `--aru-gradient-header`, over `--aru-color-header-bg` (`src/ui/header.css`): translucent black, a little on the top half and more from the hard line in the middle, so white text only gains contrast on it. Forced colours drop it |
| Buttons | Lime (`--aru-color-button-bg`) with dark green text, a darker green edge (`--aru-color-button-border`), a soft drop shadow (`--aru-shadow-raised`) and a gloss (`--aru-gradient-button`): translucent white, strong on the top half and faint on the bottom one, so the dark text only gains contrast on it. The page's buttons, the Visitar link, the header's Menu and Opções and the replay UI's buttons; the replay UI dialogs' other buttons have the gloss and edge on the page's colour, with blue text. On hover they turn a lighter lime (`#c2e68f`), and while pressed a deeper one (`#94cc47`) with a soft inner shadow (`--aru-shadow-sunken`), keeping the gloss and the green edge (`--aru-color-button-pressed-border`) |
| The search button | Its left corners are square, so it meets the round end of the field under it without a notch |
| Fields | White with a soft inner shadow (`--aru-shadow-sunken`), also the search field, whose bevel rule names this theme too ([What is a token](#what-is-a-token)) |
| Round corners | 8px for buttons and fields, 5px and 10px for the smaller and larger boxes, 12px for the replay UI dialogs: the radius tokens. The shadows follow them |
| The date boxes | No rule: they keep Default's field font and size |

## GeoCities

`geocities` (GeoCities) is the personal homepage of the late 1990s, as people made them
on GeoCities, Angelfire and Tripod: a pale lilac page (`#f6f0ff`) in Comic Sans on a
tiled starry night sky (`#000040` with white and yellow stars, drawn with CSS gradients
around the page's column), the browsers' own link blue (`#0000ee`) and visited purple
(`#551a8b`), yellow buttons (`#ffff00`) in the black frame of a Windows 98 default
button with its bevel, grey Windows 98 windows (`#d4d0c8`) for the modals and date
pickers and a title bar on the replay UI dialogs, magenta (`#8b008b`) controls with
Windows 98's navy (`#000080`) for what is selected, a yellow warning strip for the
no-results message, square corners, a header from navy through indigo to purple, a
rainbow over the footer and sparkles around its headings. Its values are the
`:root[data-theme="geocities"]` block of `tokens.css`, with `color-scheme: light`.

| | |
|---|---|
| PT | As páginas pessoais do fim dos anos 1990, no GeoCities, no Angelfire ou no Tripod: um céu estrelado à volta da página, letra Comic Sans, ligações azuis, botões amarelos com o relevo do Windows 98, janelas cinzentas com barra de título, um arco-íris por cima do rodapé e estrelinhas à volta dos títulos. |
| EN | The personal homepages of the late 1990s, on GeoCities, Angelfire or Tripod: a starry sky around the page, Comic Sans type, blue links, yellow buttons with the bevel of Windows 98, grey windows with a title bar, a rainbow over the footer and sparkles around the headings. |

- **Colours of the era that don't meet AA** take the nearest value that does: the
  `a:hover` red `#ff0000` (2.60:1 on the grey windows) is `#a00000` (5.47:1), for links
  on hover and pressed and for errors; the green `#008000` of result URLs (3.34:1 on
  the grey) is `#006000` (5.11:1); web magenta `#ff00ff` (2.81:1 on the page) is CSS
  `darkmagenta` `#8b008b` (7.62:1); Windows 98's title-bar blue `#1084d0` under white
  text (4.01:1) gives way to purple at the end of the header and the title bars
  (`#800080`, 9.42:1); the windows take the lighter grey of Windows Me and 2000,
  `#d4d0c8`, on which the green, the magenta and the red read, where Windows 98's
  `#c0c0c0` would put them below 4.7:1. The lime or cyan buttons of the era carried white
  text, about 2:1: here buttons are yellow with black text (19.56:1). `#9999cc` and
  `#808080`, below 3:1 on the page or the grey, are used only where no 3:1 is needed
  (card lines, dividers, table lines, the slider's track, scrollbars).
- **Fonts** are the system's, with no web font: Comic Sans MS for the page, the header,
  the menus and the replay UI, then its look-alikes Chalkboard SE (iOS and macOS),
  Comic Neue if it is installed and `casual` (Android's Coming Soon), and DejaVu Sans,
  of about the same widths, before `sans-serif`; the generic `cursive` is left out, as
  Android draws it in a script font. Impact, the era's headline font, for the homepage
  cards, then condensed faces (Haettenschweiler, Arial Narrow Bold, Liberation Sans
  Narrow, Nimbus Sans Narrow, `sans-serif-condensed`), all narrower than Default's card
  font. The date boxes and the search fields keep Default's `--aru-font-family-field`,
  Arial: Comic Sans is as wide as Verdana, too wide for the date boxes. The other text
  fields and selects keep the browser's own font, as the ID doesn't start with
  `retro-` ([Retro 1995](#retro-1995), the fields' font), as a homepage's forms did.
- **What keeps its Default value:** the colours drawn on the night (the menus' hover,
  the footer's links and headings, the lines of the versions lists), which only read
  better on it than on Default's header, the status of the tool pages, the overlays and
  shadows, the homepage cards' text and pictures, and AnyPicker's white background. In
  the versions lists, a year or month on hover and a pressed month or version are the
  header's indigo (`#4b0082`, 12.95:1), as is the copy-link message (white on it
  12.95:1); the line above the replay cookie notice is a lilac (`#9966cc`), which shows
  along the header's gradient.
- **The logos:** the header is dark, and the footer's strip (`#e0f7ff`) and the 404 page
  light, so they show the same logos as Default ([The logos](#the-logos)).
- **Contrast:** every text pair is at least 7.04:1 on the page and 5.11:1 on the grey
  windows, except the status alert of the tool pages, a dark-group token that keeps
  Default's 4.51:1. White text on the header is at least 9.42:1 along its gradient (the
  replay date, at opacity 0.85, 7.04:1), and the yellow bar buttons stand out from it by
  8.77:1 or more. Button text is 19.56:1 on the yellow, 20.02:1 on the paler yellow of
  hover and 13.89:1 on the deeper yellow of a pressed button; the buttons' black frame
  is 18.83:1 on the page and 13.66:1 on the grey, where the yellow face alone would be
  1.04:1 on the page. Placeholders are `--aru-color-text-muted`, 10.37:1 on the white
  fields; borders of fields are navy, 14.35:1 on the page. The focus outline is black,
  18.83:1 on the page, 13.66:1 on the grey and inside a yellow button 19.56:1, and white
  inside a magenta or navy control (8.50:1 or more).

What it changes besides the tokens, [what every theme other than Default
changes](#what-every-theme-other-than-default-changes) and Retro 1995's bevel rules, all
in `public/css` unless noted:

| | |
|---|---|
| The starry sky | Dots (`radial-gradient`) of white (`--aru-color-header-text`) and yellow, a faint white dust and a few yellow twinkles of two crossed streaks, on the night (`--aru-color-header-bg`), on a `::before` of the root (`styles.css`). Each kind of star is a tile of a prime size (131×113 to 409×359px) with its stars scattered in it, so that they line up neither in a tile nor across the kinds. The yellow is the stars' own, `#ffff00`, written in the rule, not the buttons' token. The root is its containing block (`position: relative`), so it covers the whole document and scrolls with the page, as a tiled `<body background>` did; the root's own background stays `--aru-color-background`. A pattern is several images with their own sizes and positions, which no token holds. Drawn on the root's background, it would be under every point the specs measure behind a control over an inert page (the image details' arrows); drawn on a fixed layer, it would make WebKit repaint it under every scroll. Forced colours drop it (`@media (forced-colors: active)`), and print never draws it |
| The page's column | `section.header-content-container`, `main`, and `section#pages-results` and `section#images-results`, which reach 55px below `main` with their pagination, take `--aru-color-background` over the stars (`styles.css`). In the other themes they are transparent over the canvas, which is the page's colour. Every text of the webapp is in the column, the header, the footer, a modal or the replay UI, which are all opaque: none is drawn on the stars (see "Nothing on the pattern" below) |
| Room at the column's edges | 8px of the column around what sits at its edges, so that their frames and the outlines drawn over them are on the page's colour and not on the stars, where black on the night would be 1.07:1 (`styles.css`): above the search field and «Pesquisar» on wide screens, where the column starts below the site header, and below the page and image results, whose pagination buttons end them, each with a margin that gives back what the padding takes, so nothing moves; and below `main`, for the outline of its last link (the homepage's last card), drawn 2px outside it |
| Buttons | Yellow (`--aru-color-button-bg`) with black text, framed in black (`--aru-color-button-border`, the frame Windows 98 drew around a default button), with Windows 98's raised bevel inside it (`--aru-shadow-raised`): the page's buttons, the Visitar link, the header's Menu and Opções and the replay UI's buttons. On hover a paler yellow (`#ffff99`), and while pressed a deeper one (`#ffcc00`), sunken (`--aru-shadow-sunken`) and inside the same frame (`--aru-color-button-pressed-border`). The replay UI dialogs' other buttons are the page's colour with magenta text, framed in black too (`--aru-color-dialog-button-border` follows the button border) |
| Fields and windows | White fields with a sunken bevel, framed in navy, also the search field, whose bevel rule names this theme too ([What is a token](#what-is-a-token)). The windows (the modals and the replay UI dialogs) take the edge of a Windows 98 window, two lines deep and dark on the bottom right (`#000` and `#808080` there, `#dfdfdf` and white on the top left), around the buttons' one-line bevel: `--aru-shadow-window`, which the modals take with their own shadow in the rule that names Retro 1995 and Retro 2000 too (`styles.css`). On the overlay over the page, a window stands out by its face, the grey at 4.86:1 and the lilac at 6.70:1; the black edge is 2.81:1 |
| The replay UI dialogs' title bars | Each dialog's title (`h2`) is a title bar across its top, inside the window's edge, 3px in, in the header's night and gradient with white text (at least 9.42:1), as a Windows 98 window's (`src/replay-ui/replay-ui.css`): a shape and a gradient behind a heading, which no token gives. The webapp's own modals keep their titles: the Narrativa confirmation and the image details have no visible title, the image technical details' title holds a link, which would be blue on the bar, and its close button sits where the bar would be, so only ArchivePageNow's confirmation could take one |
| A rainbow over the footer | The empty strip before every footer (`.background-bottom-curve`) is 6px high, with a gradient from red through orange, yellow, green and blue to purple (`styles-footer.css`). It is a graphic with no text on it, the same in any palette, so its colours are written in the rule, as colours drawn in an image are |
| Sparkles | Generated content with an empty alternative text (`content: "~*~ " / ""`), so that assistive technology reads the text alone: `~*~` around the footer's headings (`styles-footer.css`), in their colour on the night (16.46:1); a `*` before and after the headings of the homepage's banner and videos (`styles-home.css`), in the theme's magenta (`--aru-color-accent`, 7.66:1 on the cards' panel), in the heading's left padding and the free space after it, a few pixels from the text. A browser that doesn't know the alternative drops the declaration and draws none |
| Webring brackets | `[` and `]` beside the results' «Anterior» and «Seguinte», as a webring linked its neighbours (`styles-search-results.css`), black on the page (18.83:1), with an empty alternative text. Their section lets them show in the results' margin (`overflow: visible`; its buttons fit it) |
| An "under construction" stripe | A 12px stripe of yellow and black diagonal bands along the bottom of the not-found page only (`styles-arquivo-404.css`), a graphic with no text on it, its colours written in the rule as the rainbow's are. The page keeps 12px at its bottom for it, so its text, centred in what is left, sits 6px higher than in the other themes and doesn't reach the stripe, even enlarged. It is drawn in a window at least 320px tall: in a shorter one, such as a zoomed one, the page's text reaches the bottom anyway, and nothing changes |
| The ArchivePageNow notice | The data-protection notice above the address field takes the page's font (`--aru-font-family-base`), not the cards' Impact, a headline font that body text doesn't read well in (`styles-archivepagenow.css`) |
| The date boxes | No rule: they keep Default's field font and size |

The sparkles, brackets and stripe are positioned or drawn where nothing else is: with or
without them, every element of the homepage, the results, the image results and the
not-found page has the same box at 280 to 1280px, and Tab goes through the same stops
(the stripe's room aside).

None of the theme's rules animates anything, so it has nothing that moves, blinks or
flashes (SC 2.2.2, 2.3.1).

**Nothing on the pattern.** No contrast can be promised on the stars, so no text, no
focus outline and no control's edge may be drawn on them. `e2e/contrast.js` reads a
point that reaches the root's pattern, through translucent layers or none, as on the
pattern, never as the root's colour, in every theme that draws a pattern on the root's
`::before`. `ColorContrastTest.spec.js` fails on any visible text of a page drawn
there, and `FocusVisibleTest.spec.js` on any Tab stop whose outline is, or whose edge
is, 1.25px around its box, where an outline drawn inside a field or button meets what
is outside it. The one exception is a modal's overlay: a modal makes the page under it
inert, out of the reach of `elementsFromPoint`, so there the root's colour stands for
the page under the overlay, as in every theme. The image details' arrows, which a
window wider than the column can put over the stars, are `#ccc` at 4.34:1 and their
outline white at 6.98:1 on the overlay over the brightest star.

## Archived pages

The archived page in an iframe (`/wayback`, ArchivePageNow's recording page and the
complete page tool) is a document of its own: it never sees the tokens. Under a theme
other than Default, every iframe takes `color-scheme: normal`, and the replay iframe
`background-color: Canvas` too, a white canvas:

```css
/* public/css/styles.css */
:root[data-theme]:not([data-theme="default"]) iframe {
  color-scheme: normal;
}

/* public/css/styles-tool-page.css */
:root[data-theme]:not([data-theme="default"]) iframe#replay_iframe {
  background-color: Canvas;
}

/* src/replay-ui/replay-ui.css, both on /wayback and in framed pywb */
:root[data-theme]:not([data-theme="default"]) .aru-frame {
  color-scheme: normal;
  background-color: Canvas;
}
```

The homepage's videos follow the same rule: under the dark `color-scheme` Chromium
paints an embedded page that sets no scheme on an opaque white canvas, a white rectangle
until the video player paints. In turn, an embedded page that paints no background
shows the page around it, dark under the dark theme: an embed added to the site needs a
background of its own, as the replay iframe has.

- An archived page that paints no background shows the iframe's canvas. Under the
  page's dark `color-scheme` that canvas would be dark, behind the page's default black
  text: `Canvas` under `normal` keeps it white, as in Default.
- An archived page that supports a dark scheme
  (`<meta name="color-scheme" content="light dark">`, `prefers-color-scheme` rules)
  follows the visitor's system setting, never the theme. Under `normal`, as in Default,
  Chromium and Firefox give it the system setting; an iframe with `color-scheme: light`
  would make Firefox and WebKit always prefer light, and one that inherits `dark` would
  make Firefox always prefer dark.
- WebKit gives the page in an iframe whose `color-scheme` is set a light preference
  whatever the system setting. So in Safari, under the dark theme (or Sistema) with the
  system set to dark, such a page loses its own `prefers-color-scheme: dark` styles: a
  page with those styles only shows its light version, and a page that declares
  `color-scheme: light dark` and sets its text colour only in those styles is drawn on
  its dark canvas with its light-theme text, which can be unreadable. No single rule
  keeps archived pages as in Default in Chromium, Firefox and WebKit: `light dark` on
  the iframe does it in Firefox and WebKit but turns a plain page's canvas dark in
  Chromium, and leaving `color-scheme` unset does it only in WebKit.
- Default sets no rule: archived pages look as they do with no theme, including the
  site header's shadow over a page that paints no background.

`e2e/webapp/theme/ArchivedPageTest.spec.js` checks it on each of those pages: under the
dark theme the iframe's canvas is white and the archived page's colours, its preference
and its pixels are those of Default.

## What is a token

- Each colour, font family, radius and shadow has the token of the role it plays. The
  same value can stand for different roles (`#1c75c0` is both `--aru-color-link` and
  `--aru-color-accent`; `#fff` is `--aru-color-background`, `--aru-color-on-accent`
  and `--aru-color-header-text`), and a rule takes the token of its role.
- Each token holds the exact value it replaces, so moving a rule to a token changes no
  computed value. Equal values in different notations (`white`, `#fff`,
  `rgb(255, 255, 255)`) have the same computed value and share a token.
- A shadow token (`--aru-shadow-*`) holds a whole `box-shadow` value, the bevel a theme
  draws. Its Default is `none`, the value of every element that takes it, and a theme
  that draws no bevel leaves it so. The windows' edge, `--aru-shadow-window`, follows
  `--aru-shadow-raised` unless a theme sets its own (GeoCities' Windows 98 window edge).
  An element with a shadow of its own in Default takes the bevel in a rule that names
  the themes that draw one on it, which lists the bevel with that shadow, as `none`
  can't be one of the shadows of a list: the search field in Retro 1995, Retro 2000,
  Retro 2005 and GeoCities, and the modals in Retro 1995, Retro 2000 and GeoCities.
  Shadow tokens are not Core: a personalised theme doesn't edit them.
- A gradient token (`--aru-gradient-*`) holds a whole `background-image` value, drawn
  over the colour token of the same element (`--aru-gradient-header` over
  `--aru-color-header-bg`, `--aru-gradient-button` over the button's colour, also on
  hover and while pressed). Its Default is `none`, the initial value of
  `background-image`, so Default draws the colour alone. What is drawn on a gradient has
  to pass at every colour it goes through: a translucent gradient that only moves away
  from the colour of the text drawn on it (white under dark text, black under white
  text) keeps the plain colour as the pair with the least contrast, whatever the colour
  under it. Gradient tokens are not Core either.
- A pattern a theme draws behind the page (GeoCities' stars) is a rule of its own, on
  the root's `::before`, from the colour tokens: several images with their own sizes and
  positions, which no token holds. The theme paints the page's column over it, and
  nothing with a contrast to keep is drawn on it ([GeoCities](#geocities)).
- These are not tokens, and every theme keeps them as they are, except a size a theme
  changes in a rule of its own (Retro 1995's date boxes, GeoCities' room at the
  column's edges and below the not-found page, and its rainbow's height):
  - spacing, sizes, font sizes and layout;
  - values that draw no colour or only give a shape: `transparent`, fully transparent
    colours (`rgba(…, 0)`: the resting shadows and the end of the recording pulse), a
    radius of `0` or `50%` (a circle) and the 1px corners of the strip above the footer;
  - `currentColor` and the CSS-wide keywords (`inherit`, `initial`, `unset`);
  - what follows `color-scheme` instead: input placeholders (`::placeholder`, which the
    themes other than Default set), selected text (`::selection`), scrollbars without a
    token and form controls. Disabled controls are drawn with `opacity`;
  - the `#e8e8e8` of the image results' navigation (`border-top: 0px solid` in
    `styles-search-results.css`): the rule removes the 1px border of
    `section.navigation-tools` on that page, so the colour is never drawn, and the
    computed-style snapshot records it. Writing the rule another way
    (`border-top-width: 0`) would change that snapshot;
  - colours drawn in images (`public/img/`, the logos); see
    [The logos](#the-logos) for the images a theme swaps. GeoCities' rainbow,
    "under construction" stripe and yellow stars are graphics drawn by a rule, with no
    text on them, the same in every place of the theme: their colours are written in
    the rule, as an image's are;
  - the stylesheets in `public/vendor/`. `styles.css` and `jquery.modal.override.css`
    give the colours of theirs that show (the date pickers' backgrounds, rows and
    lines, a plain jquery.modal) the token whose Default is the vendor's value;
  - the colours `public/js/annotate.js` sets from script on the result cards and the
    buttons of the relevance annotation tool: they are set inline, outside the
    stylesheets;
  - the fallback header of `views/pages/replay.ejs`, shown only when `replay-ui.css`,
    and so the tokens, can't be loaded;
  - archived content.

## Contrast

Every theme meets WCAG 2.1 AA:

| | Ratio | |
|---|---|---|
| Text | 4.5:1 | SC 1.4.3 |
| Large text (24px, or 18.66px bold) | 3:1 | SC 1.4.3 |
| Boundaries of UI components, graphical objects and focus indicators | 3:1 | SC 1.4.11 |

A theme checks every text, icon and border token against what its On column says it
sits on, in every state. These are the main pairs:

- text, muted text and links on the background and the surfaces;
- visited links on the background;
- text on the accent colours, also pressed (`--aru-color-on-accent` on
  `--aru-color-accent`; `--aru-color-on-accent-pressed` on `--aru-color-accent-pressed`
  and `--aru-color-accent-strong`);
- text on a button (`--aru-color-button-text` on `--aru-color-button-bg`,
  `--aru-color-button-hover-text` on `--aru-color-button-hover-bg`, and
  `--aru-color-button-pressed-text` on `--aru-color-button-pressed-bg`), also over
  `--aru-gradient-button`, and text and placeholders in a field (on
  `--aru-color-field-bg`);
- the date slider's year and day (`--aru-color-on-accent`) on `--aru-color-date-box`
  and `--aru-color-date-box-pressed`: `--aru-color-on-accent` has to read on those as
  well as on the accent colour;
- the accent colour against the background: 4.5:1 where it is drawn as text (the
  secondary buttons of the replay UI dialogs, buttons on hover, the date slider's year
  and day on hover), 3:1 where it is only a boundary (buttons and controls, such as the
  slider handles, also on hover and while dragged in `--aru-color-accent-strong`) or an
  icon (the close button of the modals, on `--aru-color-surface-translucent` over
  `--aru-color-surface`);
- graphical objects at 3:1 where they are needed to understand the content, and the
  parts of a control needed to identify it and its state. The slider's track
  (`--aru-color-track`) isn't: the handles identify the slider and the date boxes give
  its range as text. Nor are the bars of the search impact graph: they summarise the
  results by year, and nothing on the page depends on them;
- header text on the header, and a menu entry on hover (`--aru-color-menu-hover-text` on
  `--aru-color-menu-hover-bg`);
- the copy-link message (`--aru-color-header-text` on `--aru-color-toast-bg`);
- the replay dialogs' titles (`--aru-color-accent-strong` on `--aru-color-background`);
- the footer's links and headings on the footer;
- the focus outlines, 3:1 against what is drawn around them: `--aru-color-focus` on the
  light backgrounds, on a hovered button (`--aru-color-button-hover-bg`) and on a
  hovered date picker day, `--aru-color-header-focus` on the dark backgrounds and the
  overlay, `--aru-color-button-text` inside a button (`--aru-color-button-bg`),
  `--aru-color-on-accent` inside a date picker day (`--aru-color-accent`,
  `--aru-color-accent-strong`) and a date slider box (`--aru-color-date-box`),
  `--aru-color-datepicker-today-text` inside today's day
  (`--aru-color-datepicker-today-bg`), `--aru-color-menu-hover-text` on a hovered menu
  entry or version;
- input borders against the background and the surface;
- the date picker prompt, danger and notice text on their backgrounds;
- the hints of the advanced search forms (`--aru-color-form-hint`) on the background;
- the date picker's selected day and today (`--aru-color-on-accent-pressed` on
  `--aru-color-accent-strong`, `--aru-color-datepicker-today-text` on
  `--aru-color-datepicker-today-bg`);
- a year or month of the versions list on hover (`--aru-color-versions-hover-text` on
  `--aru-color-menu-hover-bg`), a pressed year (`--aru-color-on-accent` on
  `--aru-color-accent-strong`), and a pressed month or version link
  (`--aru-color-header-text` on `--aru-color-versions-pressed-bg`);
- result titles, URLs and text, image links and the replay dialogs' text;
- text on the light backgrounds other than `--aru-color-background` and
  `--aru-color-surface`, which a dark theme darkens with the rest:
  `--aru-color-table-text` on `--aru-color-table-link-bg`, `--aru-color-text` on
  `--aru-color-input-hover-bg`, `--aru-color-link` on `--aru-color-surface-message`,
  `--aru-color-image-link` on `--aru-color-surface-hover`, `--aru-color-text` and
  `--aru-color-link` on `--aru-color-success-bg`;
- three that sit on something other than a theme's background: the homepage card text
  on the card images (`--aru-color-card-text`), the overlay icons on the overlay
  (`--aru-color-overlay-icon`, `-hover`), and, on the status (`--aru-color-status-bg`),
  the status text, alert and pulse (`--aru-color-status-text`,
  `--aru-color-status-alert`, `--aru-color-pulse`) and the ring of the recording
  indicator (`--aru-color-header-text`).

`e2e/webapp/accessibility/ColorContrastTest.spec.js` runs axe on the audited pages and
the 404 page as they load. Where axe can't tell what is behind a text (its `incomplete`
results: text over a background image or gradient, or under another element), the spec
measures the colours drawn there itself, and fails on a node it can't measure; only the
homepage cards' text, on their pictures, is left out. The date slider's text is measured
on the date box's colour (`e2e/contrast.js` reads it from the box's `::before`). Text
over a gradient is measured on the gradient's colour it reads least on: each colour stop
and eight steps between each two, since a mix of two light colours can be darker than
both, except at a hard stop (two stops at the same place, such as the middle line of
Retro 2005's gloss), where the gradient goes from one colour to the next at once and
draws nothing between them. Where a stop's place isn't a percentage (a length,
`calc()`), which only the element's size would give, every two stops are measured
between. A gradient whose colours `e2e/contrast.js` can't read (several images, another
colour space or notation, such as `in oklab` or `oklch()`) can't be measured.
`__tests__/e2e-contrast.test.js` checks how `e2e/contrast.js` reads the layers at a
point, the gradients and the pattern. The spec also measures the placeholders of the
empty fields, which axe doesn't check, except WebKit's own grey in Default (2.35:1 on
white), which Default keeps. What opens over the pages (`e2e/opened.js`: the date
pickers, the main menu, the image details, the confirmations of the Narrativa button and
of an ArchivePageNow recording, and the replay UI's main menu and dialogs) is audited
open, within itself; the date picker's disabled days (`.ui-datepicker-unselectable`) are
exempt. The status of the tool pages pulses its text between two colours, of which axe
sees one: the spec measures both on the status. The spec doesn't see hover, pressed,
visited or focus states, or the no-results message, so the ratios of those pairs are
computed for each theme. The buttons' text at rest, on hover and pressed, on the button
gradient too, is checked from the tokens of every theme of `THEME_IDS` by
`src/__tests__/theme-button-contrast.test.js`. In a theme that draws a pattern behind
the page, no visible text of a page may be drawn on it ([GeoCities](#geocities)).

Several Default values meet AA with almost no margin (`--aru-color-border` at 3.01:1 on
the surface; `--aru-color-danger`, `--aru-color-notice-text`, `--aru-color-result-url`,
`--aru-color-image-link` and `--aru-color-status-alert` at 4.5 to 4.55:1). A theme that
changes a background, or a personalised theme, recomputes them and keeps a margin.

`ColorContrastTest.spec.js` and `FocusVisibleTest.spec.js` run every page in every
theme, chosen as a visitor would before the page loads (the `theme` option of
`e2e/fixtures.js`), except `system`, which shows one of the others (`THEMES` in
`e2e/theme.js`).

`e2e/webapp/accessibility/FocusVisibleTest.spec.js` presses Tab through the audited
pages, the 404 page and the URL search table, from the start of each, site header
included, even where the search field takes the focus as the page loads, and through the
date picker (also on a month with today), the main menu (also the replay UI's, with
Aparência expanded), the image details, the Narrativa and ArchivePageNow confirmations
and the replay UI's dialogs; and it holds Space down on two of the search buttons, which
presses them. At every Tab stop, as it is and with the pointer over it, the outline must
have 3:1 against what is drawn along at least three quarters of it (it may cross a thin
line, such as the date slider's range; over a gradient, against the gradient's colour it
reads least on), and no part of it may be cut off by an ancestor that clips its overflow
or be drawn on the pattern a theme draws behind the page, nor may the control's edge
([GeoCities](#geocities)). Each page's walk must reach its last control, so nothing
traps the focus; the walk of a modal dialog or an open menu goes round it without
leaving it ([accessibility.md](accessibility.md)). WebKit walks a page's Tab stops more
slowly than the other engines, so the page walks have three times the time there; so
does the longest walk, GeoCities' image results, in every browser.

### Where an outline would be cut

Every `section` clips its overflow (`overflow: hidden` in `styles.css`), and so do the
lists and menus that scroll. An outline drawn outside a control at the edge of one of
them loses a side. Two ways keep it whole:

- **Inside the control** (a negative `outline-offset`), for a control that has a
  background of its own to draw it on: fields and selects (over their border), buttons
  (in `--aru-color-button-text`) and date picker days (in `--aru-color-on-accent`), the
  entries of the menus and versions lists and the cells of the URL search table, which
  fill their width, and the scrolling table and image description. The links of the
  image description, its titles, take it too, in every theme, since a title's line can
  reach the edge of the description, which scrolls. Their padding, 2px above, below and
  on the right of every line of a title (`box-decoration-break: clone`), keeps the text
  clear of it. In Default, as in every theme, this horizontal padding can make a title
  wrap a word one line earlier, and a title that wraps starts each next line 5px in.
- **`overflow: visible` on the section**, for links and pictures, which an outline
  inside would cover: a section whose content fits it, so only the outline goes past
  it. A block section also takes `display: flow-root`, which contains its children's
  margins and floats without clipping; a flex container or item does already. Used on
  the footer's columns, the homepage cards, the ArchivePageNow description, search tools
  and recording link dialog, and the image details.

## The style snapshots

Two Playwright specs check that a change to the stylesheets that is meant to change
nothing on screen, such as moving a hard-coded value to a token, changes nothing. Both
record the Default theme only; other themes are checked by the colour-contrast spec and
by screenshots.

| | Sees | Doesn't see |
|---|---|---|
| Computed-style snapshot | The computed colours, backgrounds, borders, radii, outlines, shadows, fonts, line height, letter spacing, opacity, fill, stroke, filter, margins, paddings, display and visibility of every rendered element and `::before`/`::after` of the snapshot pages, at a desktop (1280×720) and a mobile (Pixel 7) viewport, as they load | Widths, heights and positions (they depend on how the machine renders text); margins and paddings of `::before`/`::after`; elements with `display: none`; states; other viewports; the content of iframes |
| Stylesheet-rules snapshot | Every rule of the webapp's own stylesheets that the snapshot pages load: states (`:hover`, `:focus`, `:active`, `:visited`), what is hidden when a page loads (menus, modals, date pickers, dialogs), scrollbars, every `@media` range | Rules of `public/vendor/` and inline `<style>`; what a rule does to a page. A `var()` with a fallback value, and a custom property with more than one Default value, are compared as written |

The computed-style snapshot names each element by its path (tag, id, classes, position
among siblings of the same tag) and lists the values that differ from where they come
from: the parent's value for an inherited property, the element's own colour for a
border, outline or decoration colour, and otherwise the browser's default for that
element. Margins and paddings are computed values (`auto`, not the pixels it resolves
to). The pages see a fixed date, so the parts that depend on today stay the same.

The rules snapshot writes each stylesheet's rules with every `var()` of a custom
property replaced by the value the stylesheets define for it in the Default theme, and
every colour written as the browser computes it. A rule whose selector is exactly
`:root[data-theme="<name>"]`, for a name other than `default`, is a theme's block: its
definitions are not used, and it is left out when it holds only them and the theme's
`color-scheme`; every other definition counts as a Default value. Other rules for a
theme (`:root[data-theme="dark"] …`) are written like any rule. A rule with `#1c75c0`,
`white` or `var(--aru-color-accent)` gives the same text when the values are equal. A
stylesheet that only defines custom properties and themes' blocks, such as
`tokens.css`, has no snapshot; its values show where they are used.
`stylesheets-chromium.txt` lists the stylesheets and the pages that load them.

The snapshot pages are in `e2e/audited-pages.js`: the audited pages (`/pages` and
`/images` once, as the homepage) and the 404 page. Both specs run in the `chromium`
project only (`playwright.config.js` leaves them out of the others), and the snapshot
files are the same on every operating system, with LF line endings on every checkout
(`.gitattributes`). A difference fails the test with a diff of the changed lines.

```bash
npm run test:visual

# Also save a full-page screenshot of every snapshot page, desktop and mobile, in
# test-results/screenshots/ (not compared with anything)
SCREENSHOTS=1 npm run test:visual
```

Updating the snapshots (`npm run test:visual -- --update-snapshots`) needs a fresh app on
the mock backend ([TESTING.md](../TESTING.md#style-snapshots)). It is only right in a
change that:

- means to change how the Default theme looks;
- changes what the specs record;
- deletes rules or `!important`s that never apply, or selectors that match nothing or
  are repeated in a selector list. This updates the rules snapshot only: its diff shows
  only removed lines, removed `!important`s, or a selector line that loses those
  selectors and keeps the same declarations, and the computed-style snapshot stays
  unchanged;
- sets a property to the token of its role where the element inherited an equal
  value. This updates the rules snapshot only: its diff shows only the added
  declaration, the computed-style snapshot stays unchanged, and the change names the
  rule the element inherited the value from;
- gives a token's `var()` its Default value as a fallback. This updates the rules
  snapshot only: its diff replaces the resolved value with the `var()` and that same
  value, and the computed-style snapshot stays unchanged.

The computed-style snapshot can't vouch for elements hidden when the page loads or for
states (`:hover`, `::backdrop`), which is where these last cases mostly apply, so the
review checks those values by reading the change.

The change says which values changed and why. A change that moves the stylesheets to
tokens keeps the snapshots as they are.
