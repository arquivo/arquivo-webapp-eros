# Keyboard access and dialogs

Everything on the webapp pages works with a keyboard, and the dialogs and menus tell
assistive technologies what they are: WCAG 2.1 Level A (SC 2.1.1, 2.1.2, 2.4.1, 2.4.3,
4.1.2) and SC 2.4.11 of WCAG 2.2. Visible focus and contrast are in
[themes.md](themes.md#contrast).

| File | |
|---|---|
| [`public/js/jquery.modal.override.js`](../public/js/jquery.modal.override.js) | Makes the jquery-modal modals modal dialogs |
| [`public/js/datepicker.js`](../public/js/datepicker.js) | The date boxes and the date pickers |
| [`public/js/functions.js`](../public/js/functions.js) | The technical details of the image details |
| [`src/ui/header.js`](../src/ui/header.js) | The menus of the site header ([site-header.md](site-header.md#the-menus-and-the-focus)) |
| [`e2e/webapp/accessibility/KeyboardTest.spec.js`](../e2e/webapp/accessibility/KeyboardTest.spec.js) | The keyboard paths below, in every browser project |

## Modal dialogs

The modals of the pages are shown with jquery-modal: the date picker, the image details,
and the ArchivePageNow and narrative messages. `jquery.modal.override.js` makes each a
modal dialog:

- it has `role="dialog"`, `aria-modal="true"` and the name of its title: the element
  with `data-dialog-title` in it (the narrative's message, ArchivePageNow's heading), or
  else its first heading. A title without an id gets a new one. A title replaced while
  the modal is open (the image details, as the image changes) has a fixed id;
- opening it moves the focus to its first control, unless the script that opens it has
  put the focus in it already (the date picker focuses its date field);
- while it is open, its overlay dims the whole page, the site header too, the rest of
  the page is `inert`, and Tab and Shift+Tab go round its controls: a focusable guard
  before and after it sends the focus on to its last or first control;
- Escape closes it, unless it is opened with `escapeClose: false` (ArchivePageNow), and
  closing it, in any way, gives the focus back to what had it before it opened (the
  instance's `opener`, which the modal's script may change while it is open), and
  removes the `inert` its script set in it.

In a browser without `inert` (before Chrome 102, Firefox 112, Safari 15.5) the overlay
still stops the pointer and the guards still keep Tab in the modal, but the browser's
interface and a screen reader's reading cursor can reach the page behind it. The site
header's script and stylesheet (`src/ui/`) need the same engines as `:has()` (Chrome 105,
Firefox 121, Safari 15.4); `public/js` stays within ES2020.

## The date picker

The date boxes of the date slider (`#start-year`, `#start-day-month`, `#end-year`,
`#end-day-month`) are buttons (`<input type="button">`, `aria-haspopup="dialog"`), named
by the date they set and their own text: «Desde: 1991», «Desde: 6 Ago». A click, Enter or
Space opens the picker of that date. The handles of the slider (jQuery UI, with the
arrow keys, Home and End) are sliders named «Desde (ano)» and «Até (ano)», with the
year as their value.

**Which picker.** On a touch screen (`isMobile()` and `(pointer: coarse)`), AnyPicker's
wheels. Everywhere else the date picker dialog, also in a window as narrow as a phone,
which `isMobile()` counts as mobile: a desktop browser zoomed in is, and the wheels can't
be used with a keyboard. A touch device with a keyboard still gets the wheels.

**In the dialog.** The focus starts in the date field (named by the dialog's title,
described by its `dd/mm/aaaa` hint):

- typing a date and pressing Enter, or the OK button, sets it and closes the dialog;
- choosing a month, a year (named selects) or a day sets it at once. jQuery UI draws the
  calendar again after each choice, and the focus goes to the new select or the chosen
  day;
- each day is named by its full date («6 de agosto de 1991», "6 August 1991"); the
  chosen day has `aria-current="true"` and today `aria-current="date"`;
- Escape closes the dialog;
- the focus goes back to the date box that opened it.

In a window too short for it, the overlay scrolls, from the top of the picker
(`jquery.modal.override.css`, with `:has()`: Chrome 105, Firefox 121, Safari 15.4).

## The image details

A result opens with Enter on its picture, and the focus goes to the close button. The
close button, the arrows (to the previous and next image) and the close button of the
technical details have names in PT and EN (`translations/modal-image-details.yml`). An
arrow keeps the focus as the image changes, or gives it to the close button when there
is no other image that way. Closing the modal gives the focus to the result shown last.
Visit is a link to the archived page the image is in, drawn as a button.

Details opens the technical details over the modal and moves the focus to them (a region
named by their title). What they cover is `inert` while they are open, so Tab goes round
the technical details, their close button and the arrows beside the modal. Escape, or
their close buttons, close them first and give the focus back to Details; a second
Escape closes the modal.

## The rest of the page

- **Skip link.** The first Tab stop of the webapp pages (not the replay UI) is «Saltar
  para o conteúdo principal»,
  shown at the top left of the window while it has the focus. It leads to
  `main#main-content`, from where Tab goes on. On ArchivePageNow's recording page and the
  complete page tool, the main content is the iframe with the page, named «Página a
  gravar» and «Página arquivada».
- **Fixed header.** The site header is fixed at the top of the window, so the root has
  `scroll-padding-top` (`src/ui/header.css`): what the focus or a link scrolls into
  view stops below the header. An element taller than the room below the header can
  still be partly under it, never entirely (SC 2.4.11).
- **URL search versions list.** Each year and month is a link that expands its list,
  with `aria-expanded` and `aria-controls` kept in step with it
  (`views/partials/url-list-results.ejs`).
- **Site header menus.** See [site-header.md](site-header.md#the-menus-and-the-focus).

## Tests

- `e2e/webapp/accessibility/KeyboardTest.spec.js` opens, uses and closes each of these
  by keyboard, and checks where the focus goes, that it stays in what is open, and the
  names and states the controls give.
- `e2e/webapp/accessibility/FocusVisibleTest.spec.js` walks each dialog and menu with
  Tab: every stop shows its focus, and the walk goes round without leaving it.
- `src/__tests__/accessibility.test.js` runs jest-axe on the dialogs' partials.

CI runs the Playwright specs in Chromium only (the `a11y-contrast` job runs
`e2e/webapp/accessibility`, the `playwright` job the others); a change to keyboard
behaviour is also run in the other four projects:
`./node_modules/.bin/playwright test e2e/webapp/accessibility`.

## Known gaps

- **AnyPicker on a touch device with a keyboard** (SC 2.1.1): its wheels can't be used
  with a keyboard, and its Cancel and Set are links without `href`, which Tab doesn't
  reach. It is a vendored widget (`public/vendor/`); only touch screens get it.
- **The site header menus** keep the focus in them, but don't make the page behind
  `inert`: they are disclosure navigation menus, not modal dialogs, so a screen reader's
  reading cursor can still reach the page.
