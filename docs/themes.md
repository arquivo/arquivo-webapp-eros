# Appearance themes

A theme is a set of values for the theme tokens: the `--aru-*` custom properties that
hold every colour, font family and corner radius of the interface. The stylesheets
use the tokens instead of hard-coded values, so a theme changes the look of every page
and of the replay UI by setting the tokens and nothing else. Archived pages, shown in
the replay iframe, are never themed.

| File | |
|---|---|
| [`src/ui/tokens.css`](../src/ui/tokens.css) | The tokens, with the Default theme's values |
| [`e2e/webapp/visual/ComputedStyles.spec.js`](../e2e/webapp/visual/ComputedStyles.spec.js) | The computed-style snapshot of every audited page |
| [`e2e/audited-pages.js`](../e2e/audited-pages.js) | The audited pages, shared with the colour-contrast spec |

## Where the tokens are loaded

| Page | |
|---|---|
| Webapp pages | `views/templates/javascript_and_css_links.ejs` links `/ui/tokens.css` before every other stylesheet. Every page in `views/pages/` except `replay.ejs` includes it through `views/templates/head.ejs`. |
| Replay UI (`/wayback` and framed pywb) | `/replay-ui/replay-ui.css` starts with the tokens ([replay-ui.md](replay-ui.md)). |

`/ui/tokens.css` is built and served like `/ui/header.css` (`src/ui/index.js`): without
comments or indentation, with an ETag and `Cache-Control: no-cache`. It only sets
`--aru-*` custom properties on `:root`, so loading it changes nothing by itself, also on
the pywb pages that load `replay-ui.css`. The archived page is a separate document in
the iframe and does not see the tokens.

## How a theme sets the tokens

`:root` has the Default theme's values. Another theme sets its own values on
`:root[data-theme="<name>"]`, in `src/ui/tokens.css`, after the Default values:

```css
:root[data-theme="dark"] {
  --aru-color-background: …;
  --aru-color-text: …;
}
```

The theme is chosen with the `data-theme` attribute of `<html>`. Without the attribute,
or with `data-theme="default"`, the page uses the Default values. A selector with the
attribute is more specific than `:root` alone, so a theme's values win wherever its
rules are. A token the theme does not set keeps its Default value. A token whose
Default is another token (`var(--aru-color-header-bg)`) follows that token in every
theme, unless the theme sets it too.

A stylesheet uses a token with `var()` and no fallback value: the tokens are always
loaded before the stylesheets that use them.

```css
footer {
  background-color: var(--aru-color-footer-bg);
}
```

## The tokens

### Core

The tokens every theme sets first, and the only ones a personalised theme may edit
(Phase 2 of [#249](https://github.com/arquivo/arquivo-webapp-eros/issues/249)). The
other tokens of a personalised theme come from the theme it starts from.

| Token | Default | For |
|---|---|---|
| `--aru-color-background` | `#fff` | The page and content background; inputs, table headings, dialogs; the background of buttons on hover |
| `--aru-color-surface` | `#f5f5f5` | Cards, modals, tables, date pickers, image cards, scrollbar tracks |
| `--aru-color-text` | `#000` | Text |
| `--aru-color-text-muted` | `#595959` | Secondary text, such as the ASCII form of a host |
| `--aru-color-link` | `#1c75c0` | Links on light backgrounds |
| `--aru-color-link-visited` | `#83077d` | Visited result titles |
| `--aru-color-accent` | `#1c75c0` | Buttons, selected and active controls, the date slider |
| `--aru-color-on-accent` | `#fff` | Text and icons on the accent colour |
| `--aru-color-border` | `#ccc` | Borders of inputs and selects, dividers |
| `--aru-color-focus` | `#1c75c0` | The focus outline on light backgrounds (replay UI dialogs) |
| `--aru-color-header-bg` | `#033f72` | The site header, its menus, the replay UI and URL search versions lists |
| `--aru-color-header-text` | `#fff` | Text and icons on the header background; links on dark backgrounds |
| `--aru-font-family-base` | `Arial, sans-serif, Helvetica` | Text of the webapp pages |
| `--aru-radius` | `4px` | Corners of buttons, inputs and header buttons |

### Surfaces

| Token | Default | For |
|---|---|---|
| `--aru-color-surface-muted` | `#f0f0f0` | Homepage cards, the footer's institutional strip |
| `--aru-color-surface-hover` | `#e9e9e9d1` | An image card on hover |
| `--aru-color-surface-translucent` | `#f5f5f57a` | The close button of the modals |
| `--aru-color-surface-message` | `#f6f6f6` | The lists in the no-results and suggestion messages |
| `--aru-color-highlight` | `#c9e9ff` | Today in the date picker |
| `--aru-color-input-hover-bg` | `rgb(239, 249, 252)` | The date picker input on hover and focus |
| `--aru-color-track` | `darkgray` | The date slider's track, the bars of the search impact graph |

### Text

| Token | Default | For |
|---|---|---|
| `--aru-color-text-emphasis` | `#333` | The number in the estimated results |
| `--aru-color-text-hint` | `#555` | Hints in the modals and the replay UI dialogs |
| `--aru-color-placeholder` | `#999` | The prompt of the date picker input |
| `--aru-color-link-hover` | `#00294c` | Links in the advanced search hints, on hover and focus |
| `--aru-color-link-pressed` | `hsl(207deg 75% 72%)` | The recording URL of ArchivePageNow, pressed |

### Accent states

| Token | Default | For |
|---|---|---|
| `--aru-color-accent-strong` | `#033f72` | The slider handle on hover, the selected day of the date picker, pressed years, the preloader, the date slider's lines on hover |
| `--aru-color-accent-pressed` | `#00101e` | A button while pressed (background and border) |
| `--aru-color-on-accent-pressed` | `#f9fcff` | Text on a pressed button and on the selected day |

### Borders

| Token | Default | For |
|---|---|---|
| `--aru-color-border-input` | `rgb(184, 184, 184)` | The search field and its button |
| `--aru-color-border-card` | `#e7e7e7` | Page search result cards |
| `--aru-color-border-table` | `#b3b3b34d` | Cells of the URL search table |
| `--aru-color-divider` | `#cccccc69` | Dividers in the image details |

### Messages and states

| Token | Default | For |
|---|---|---|
| `--aru-color-danger` | `#f00` | Errors (ArchivePageNow), the recording indicator of the tool pages |
| `--aru-color-notice-text` | `#d05289` | The no-results message |
| `--aru-color-notice-bg` | `#fbf2f2` | The no-results message |
| `--aru-color-success-bg` | `#f2fbf6` | The search suggestion message |
| `--aru-color-message-text` | `#70757a` | Text around the no-results and suggestion messages |

### Overlays and shadows

| Token | Default | For |
|---|---|---|
| `--aru-color-overlay` | `rgba(0, 0, 0, 0.65)` | Behind the menus, dialogs and modals |
| `--aru-color-overlay-strong` | `rgba(0, 0, 0, 0.75)` | Behind the AnyPicker date picker |
| `--aru-color-shadow` | `rgba(0, 0, 0, 0.3)` | Below the header bar |
| `--aru-color-shadow-hover` | `rgba(0, 0, 0, 0.25)` | The search field and result cards on hover |
| `--aru-color-shadow-card` | `rgb(0 0 0 / 20%)` | An image card on hover |
| `--aru-color-shadow-image` | `rgb(0 0 0 / 60%)` | An image result on hover |
| `--aru-color-shadow-modal` | `#000` | Around the modals |

### Site header, menus and replay UI

| Token | Default | For |
|---|---|---|
| `--aru-color-header-focus` | `var(--aru-color-header-text)` | The focus outline on the header background |
| `--aru-color-header-line` | `rgba(227, 227, 227, 0.18)` | Dividers in the menus and the replay versions list |
| `--aru-color-header-notice-line` | `#3b668b` | The line above the replay cookie notice |
| `--aru-color-menu-hover-bg` | `var(--aru-color-header-text)` | A menu entry or version on hover, the selected version |
| `--aru-color-menu-hover-text` | `var(--aru-color-header-bg)` | Its text |
| `--aru-color-toast-bg` | `#011b31` | The message shown after copying a link |
| `--aru-color-dialog-text` | `#222` | Text of the replay UI dialogs |
| `--aru-color-dialog-input-border` | `#888` | The search field of the replay UI dialogs |
| `--aru-font-family-ui` | `Roboto, Arial, Helvetica, sans-serif` | The site header and the replay UI |

### Footer

| Token | Default | For |
|---|---|---|
| `--aru-color-footer-bg` | `var(--aru-color-header-bg)` | The footer |
| `--aru-color-footer-text` | `#444` | The footer's text |
| `--aru-color-footer-heading` | `#ffffffeb` | The footer's headings |
| `--aru-color-footer-link` | `#ffffffc4` | The footer's links |
| `--aru-color-footer-link-hover` | `var(--aru-color-header-text)` | The footer's links on hover and pressed |

### Search fields and the date slider

| Token | Default | For |
|---|---|---|
| `--aru-font-family-field` | `Arial, sans-serif` | The search fields and the date slider's inputs |
| `--aru-color-date-year-line` | `#ffffff91` | The line under the years of the date slider |
| `--aru-color-date-day-line` | `#ffffff6b` | The line above the day and month of the date slider |
| `--aru-color-slider-date-line` | `#ffffff8a` | The line above the day and month of the slider range |
| `--aru-color-slider-handle-ring` | `#eef9ffed` | The ring of the slider handle while dragged |
| `--aru-color-slider-handle-glow` | `rgb(255 255 255 / 30%)` | The shadow of the slider handle while dragged |
| `--aru-color-form-hint` | `#777676` | Hints of the advanced search forms |

### Date pickers (jQuery UI and AnyPicker)

| Token | Default | For |
|---|---|---|
| `--aru-color-calendar-text` | `#454545` | Days of the date picker |
| `--aru-color-calendar-today-text` | `#3f3f3f` | Today in the date picker |
| `--aru-color-picker-title` | `#070707` | The title of the AnyPicker date picker |
| `--aru-color-picker-border` | `#d7d7d7` | The border of the AnyPicker date picker |
| `--aru-color-scrollbar-thumb` | `#d6d6d6` | The scrollbar of the modals |

### Search results

| Token | Default | For |
|---|---|---|
| `--aru-color-result-title` | `#1a0dab` | Page result titles and dates |
| `--aru-color-result-url` | `#009688` | Page result URLs |
| `--aru-color-result-text` | `#4d5156` | Page result snippets, the text of the result pages' navigation |
| `--aru-color-result-count` | `#535353` | The estimated results |
| `--aru-color-image-link` | `#007d7d` | Links of the image results |
| `--aru-color-image-button-bg` | `#009687d0` | The buttons on an image result |
| `--aru-color-image-button-bg-card-hover` | `#009687c5` | The buttons, when the image card is on hover |
| `--aru-color-image-button-bg-hover` | `#026157c0` | A button on hover |
| `--aru-color-image-details-label` | `gray` | Labels of the image technical details |
| `--aru-color-image-details-value` | `#646464` | Values of the image technical details |
| `--aru-color-image-details-caption` | `#777` | Secondary text of the image details |
| `--aru-color-image-details-scrollbar` | `#bdbdbd` | The scrollbar of the image details |

### URL search

| Token | Default | For |
|---|---|---|
| `--aru-color-versions-line` | `#ffffff2b` | Dividers of the versions list |
| `--aru-color-versions-divider` | `#cccccc47` | Dividers of the versions table's navigation |
| `--aru-color-versions-count-border` | `#ffffff7d` | The border of the number of versions |
| `--aru-color-versions-hover-text` | `#224d75` | A year or month on hover |
| `--aru-color-versions-selected-bg` | `#00324b` | The selected date |
| `--aru-color-versions-pressed-bg` | `#00294c` | A month or version link while pressed; the number of versions' border on hover |
| `--aru-color-table-text` | `#00294c` | Text of the versions table |
| `--aru-color-version-bg` | `#e3ecf3` | A version link in the table |
| `--aru-color-version-outline` | `#cccccc8a` | Its outline |

### Homepage cards, ArchivePageNow and the tool pages

| Token | Default | For |
|---|---|---|
| `--aru-font-family-card` | `Roboto, sans-serif` | Homepage card text, the ArchivePageNow notice |
| `--aru-font-family-status` | `Arial, Helvetica, sans-serif` | The text of the preloader |
| `--aru-color-tool-title` | `#002849` | The ArchivePageNow title |
| `--aru-color-example-text` | `#767676` | The ArchivePageNow example |
| `--aru-color-status-bg` | `#04252f` | The status in the bar of the tool pages |
| `--aru-color-status-text` | `bisque` | Its text |
| `--aru-color-pulse` | `rgba(255, 255, 255, 0.5)` | The start of the recording indicator's pulse |

### Corner radii

| Token | Default | For |
|---|---|---|
| `--aru-radius-picker` | `2px` | The jQuery UI date picker |
| `--aru-radius-small` | `3px` | Messages, tags, homepage card corners, image results |
| `--aru-radius-large` | `5px` | Cards, modals, the search field |
| `--aru-radius-dialog` | `6px` | The replay UI dialogs |
| `--aru-radius-round` | `10px` | Date picker days, the preloader's dots |
| `--aru-radius-handle` | `20px` | The slider handle while dragged |
| `--aru-radius-pill` | `50px` | The status in the bar of the tool pages |

Spacing, sizes, font sizes and layout are not tokens: every theme keeps them.

## Inventory

The tokens come from an inventory of `public/css/*.css` (not `public/css/old/`),
`src/ui/header.css` and `src/replay-ui/replay-ui.css`: about 270 colours (100
different ones as written), 6 font family lists and 12 corner radii. Each different value with its own role has its own token, with
the exact value it replaces, so moving a stylesheet to the tokens changes no computed
value. The same value can stand for different roles (`#1c75c0` is both
`--aru-color-link` and `--aru-color-accent`; `#fff` is `--aru-color-background`,
`--aru-color-on-accent` and `--aru-color-header-text`): a rule takes the token of the
role it plays. Equal values in different notations (`white`, `#fff`, `#ffffff`,
`rgb(255, 255, 255)`; `whitesmoke` and `#f5f5f5`; `rgba(3, 63, 114, 1)` and `#033f72`)
have the same computed value and one token.

`src/ui/header.css` and `src/replay-ui/replay-ui.css` name their colours with
properties of `.aru-root`: `--aru-blue`, `--aru-light-blue` and `--aru-line`, with the
values of `--aru-color-header-bg`, `--aru-color-accent` and `--aru-color-header-line`.

These values are not tokens:

| Value | Why |
|---|---|
| `transparent`, `rgba(0, 0, 0, 0)`, `rgb(0 0 0 / 0%)`, `rgba(255, 0, 0, 0)`, `rgba(253, 0, 0, 0)`, `currentColor`, `inherit` | Not a colour of the theme |
| `0px solid #e8e8e8` (`styles-search-results.css`) | A border with no width, never drawn |
| `rgb(0, 139, 58)` (`a.results-title:visited`, `styles-search-results.css`) | Overridden by a later rule with the same specificity |
| `-webkit-box-shadow` with `rgb(0 0 0 / 55%)`, `-webkit-`/`-moz-`/`-o-border-radius: 8px` (`styles.css`) | Overridden by the standard property later in the same rule |
| `-ms-box-shadow`, `-o-box-shadow`, `-moz-box-shadow`, `scrollbar-color: #00324b`, `border-top: 1px solid 1px solid #747c8c` (`styles.css`) | Not a property, or not a valid value, so never applied |
| `#e3e3e32e` (`nav#reply-left-nav`), the gradients of `div.top-transparent-image-gradient` and `div.bottom-transparent-image-gradient`, `#menuReplayWithOldBrowser`, `#info-texto-termos` (`styles.css`) | Rules for elements that no page has |
| `border-radius: 0`, `50%`, and `1px` (the footer's curve) | Shapes, not a style a theme changes |
| Colours drawn in images (`public/img/*.svg`, the logos) | Not CSS |
| The stylesheets in `public/vendor/` (jQuery UI, jQuery Modal, AnyPicker, Font Awesome) | Third-party; `styles.css` overrides the colours the pages show |
| The fallback header of `views/pages/replay.ejs` | Shown only when `replay-ui.css`, and so the tokens, cannot be loaded |

The rules in the last rows that never apply can be removed instead of moved to tokens.

## The computed-style snapshot

`e2e/webapp/visual/ComputedStyles.spec.js` checks that a change to the stylesheets that
is meant to change nothing on screen, such as moving a hard-coded value to a token,
changes nothing. For each page audited by the colour-contrast spec, at a desktop
viewport (Desktop Chrome, 1280×720) and a mobile one (Pixel 7), it waits for the page's
results and fonts, ends the animations and transitions, and reads the computed values
of the properties a token can affect (colours, backgrounds, borders, radii, outlines,
shadows, fonts, line height, letter spacing, opacity, fill, stroke, filter, margins,
paddings, display and visibility) for every rendered element and `::before`/`::after`.
Each element is named by its path (tag, id, classes, position among siblings of the
same tag) and lists the values that differ from where they come from: the parent's value
for an inherited property, its own colour for a border, outline or decoration colour,
and otherwise the browser's default for that element. Any changed value changes the
result. Widths, heights and positions are left out, because they depend on how the
machine renders text; the content of iframes (the archived page, embeds) is left out
too. The pages see a fixed date, so the parts that depend on today stay the same.

The result is compared with a JSON file per page and viewport in
`e2e/webapp/visual/ComputedStyles.spec.js-snapshots/`. A difference fails the test
with a diff of the changed values under the element's path.

```bash
# Under the playwright job of CI, which runs every e2e/webapp spec on chromium
npx playwright test e2e/webapp/visual --project=chromium

# Also save a full-page screenshot of every audited page, desktop and mobile, in
# test-results/screenshots/ (not compared with anything)
SCREENSHOTS=1 npx playwright test e2e/webapp/visual --project=chromium
```

It runs in the `chromium` project only, so there is one set of snapshots; the file
names end in `-chromium-linux`, the same locally on Linux as on CI.

Updating the snapshots (`--update-snapshots`) is only right in a change that means to
change how a page looks, such as a new theme's Default values or a redesigned
component; the change says which values changed and why. A change that moves the
stylesheets to tokens keeps the snapshots as they are. A page added to
`e2e/audited-pages.js` gets its snapshots with `--update-snapshots`, from the commit
before the change being checked.
