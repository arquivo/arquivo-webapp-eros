# Testing Documentation

## Quick Reference

Two npm scripts bundle the suites below, so you don't have to remember each one:

```bash
# The basic checks, run on every push/PR by .github/workflows/ci.yml:
# unit tests with coverage thresholds, then the jest-axe accessibility suite
npm run ci

# Everything that runs locally: `ci`, the boot smoke test, and the E2E suite on every
# browser project (which includes the colour-contrast checks)
npm run ci:all
```

`ci:all` stops at the first failing step. It needs the Playwright browsers installed (see
[First-time setup](#first-time-setup)) and port 3000 free, because the smoke test and the E2E suite
both start the app there.

| Script                          | What it runs                                                       |
|---------------------------------|--------------------------------------------------------------------|
| `npm run ci`                    | `test:coverage`, `test:a11y`                                       |
| `npm run ci:all`                | `ci`, `test:smoke`, `test:e2e`                                     |
| `npm run test:a11y:contrast`    | Colour-contrast, focus-visibility and keyboard checks (`e2e/webapp/accessibility`), on `chromium` |
| `npm run test:visual`           | Style snapshots only, on `chromium`                                |
| `npm run test:smoke`            | Starts the app and checks that `/` responds, then stops it         |
| `npm run test:e2e`              | E2E suite on all 5 browser projects                                |
| `npm run test:e2e:desktop`      | E2E on `chromium`, `firefox`, `webkit`                             |
| `npm run test:e2e:mobile`       | E2E on `Mobile Chrome`, `Mobile Safari`                            |
| `npm run test:e2e:<browser>-<desktop\|mobile>` | E2E on one project, see [Running specific browsers](#running-specific-browsers) |

Not covered by `ci:all`: the Docker Compose smoke tests (need Docker, CI only), live-mode E2E
(`test:e2e:live`), Sauce Labs (`test:e2e:sauce`, needs credentials) and SonarQube (`sonar`, needs a token).

## Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode (auto-rerun on file changes)
npm run test:watch

# Run tests with coverage report
npm run test:coverage
```

## Accessibility Tests (WCAG 2.1 AA)

```bash
# Run accessibility tests (part of `npm run ci`, so run in CI by .github/workflows/ci.yml)
npm run test:a11y

# Run the colour-contrast, focus-visibility and keyboard checks in a real browser (the
# a11y-contrast job in .github/workflows/ci.yml)
npm run test:a11y:contrast

# Run the focus-visibility checks alone
./node_modules/.bin/playwright test e2e/webapp/accessibility/FocusVisibleTest.spec.js --project=chromium
```

`test:a11y` runs `jest-axe` in jsdom, which has no layout or computed styles, so it can't evaluate colour
contrast (SC 1.4.3). `test:a11y:contrast` covers that with `@axe-core/playwright`
(`e2e/webapp/accessibility/ColorContrastTest.spec.js`), auditing each page after its results are rendered.
`e2e/webapp/accessibility/FocusVisibleTest.spec.js` presses Tab through the pages and their dialogs and
checks that every Tab stop has a focus outline with 3:1 against what is around it (SC 2.4.7, 1.4.11)
and that nothing traps the focus ([docs/themes.md](docs/themes.md#contrast)). Both run every page in
every appearance theme.
`e2e/webapp/accessibility/KeyboardTest.spec.js` opens, uses and closes the date pickers, the dialogs and
the menus by keyboard ([docs/accessibility.md](docs/accessibility.md)).
They need the Playwright setup described below. In CI they run in the `a11y-contrast` job only: the
`playwright` job (`.github/workflows/e2e.yml`) runs `test:e2e:chromium-desktop` with
`E2E_SKIP_ACCESSIBILITY=1`, which leaves `e2e/webapp/accessibility` out (`playwright.config.js`).

## Style Snapshots

```bash
# Computed styles and stylesheet rules of the snapshot pages, on chromium (part of the E2E suite,
# so the playwright job in .github/workflows/e2e.yml runs them)
npm run test:visual

# Also save full-page screenshots of every snapshot page, desktop and mobile, in test-results/screenshots/
SCREENSHOTS=1 npm run test:visual
```

Updating the snapshots (`npm run test:visual -- --update-snapshots`) needs a fresh app and mock server:
outside CI, Playwright reuses an app or mock server already listening on port 3000 or 4100, which may point
at another backend, so stop any dev server first, or run with `CI=1`.

What they check, and when updating the snapshots is right: [docs/themes.md](docs/themes.md#the-style-snapshots).

## End-to-End Tests (Playwright)

Functional tests live under `e2e/webapp/`, mirroring the pages/flows they cover (search, image search,
replay, menus, url search, etc.). They run in two modes:

- **Mocked mode (default)** — boots a fixture HTTP server plus the app itself, so tests run against
  canned data: fast, deterministic, no dependency on real archived content. This is what CI runs on every PR.
- **Live mode** — points at real `preprod.arquivo.pt`. Used only for the handful of specs tagged `@live`
  that need genuine archived content (search relevance, spam/dedup, real replay
  snapshots). Not run in CI by default.

### First-time setup

`npm ci` only installs the `@playwright/test` package — it does **not** download the browser binaries
or the OS libraries they need. Install those once per machine (and again after upgrading
`@playwright/test`):

```bash
# All browser projects (needed for a plain `npm run test:e2e`)
npx playwright install --with-deps

# Or just Chromium, if you only run the CI-equivalent project
npx playwright install --with-deps chromium
```

`--with-deps` installs the system libraries via `apt` and will prompt for `sudo`.

If you skip this step, or install only Chromium and then run every project, the run fails with:

```
Error: browserType.launch:
Host system is missing dependencies to run browsers.
Please install them with the following command:
    sudo npx playwright install-deps
```

(or `Executable doesn't exist at ~/.cache/ms-playwright/...` when the browser binary itself is missing).
To fix it, run the `install --with-deps` command above for the projects you want to run. If you'd rather
not run `apt` through `npx`, install the packages listed in the error message (e.g.
`sudo apt-get install libavif16`, which WebKit needs on Ubuntu 24.04).

### Running

```bash
# Run the full suite (mocked mode, all browser projects — requires all browsers installed)
npm run test:e2e

# Run a single spec file
npx playwright test e2e/webapp/pagesearch/PageSearchTest.spec.js --project=chromium

# Run in live mode (real preprod, @live-tagged tests only)
npm run test:e2e:live

# Interactive UI mode, useful while writing/debugging specs
npx playwright test --ui

# Open the HTML report of the last run
npx playwright show-report
```

### Running specific browsers

Each browser is a Playwright *project* defined in `playwright.config.js`. Without `--project`, all
of them run.

| Project         | Engine   | Emulated device | Install with                            |
|-----------------|----------|-----------------|-----------------------------------------|
| `chromium`      | Chromium | Desktop Chrome  | `npx playwright install --with-deps chromium` |
| `firefox`       | Firefox  | Desktop Firefox | `npx playwright install --with-deps firefox`  |
| `webkit`        | WebKit   | Desktop Safari  | `npx playwright install --with-deps webkit`   |
| `Mobile Chrome` | Chromium | Pixel 7         | `npx playwright install --with-deps chromium` |
| `Mobile Safari` | WebKit   | iPhone 14       | `npx playwright install --with-deps webkit`   |

The mobile projects reuse the desktop engines with a mobile viewport, user agent and touch, so you
only ever need the three engines. "Safari" here means Playwright's WebKit build, not Apple's Safari.

Each project has its own `test:e2e:<browser>-<desktop|mobile>` script:

| Script                              | Project         |
|-------------------------------------|-----------------|
| `npm run test:e2e:chromium-desktop` | `chromium` (what CI runs, split between two jobs) |
| `npm run test:e2e:firefox-desktop`  | `firefox`       |
| `npm run test:e2e:webkit-desktop`   | `webkit`        |
| `npm run test:e2e:chromium-mobile`  | `Mobile Chrome` |
| `npm run test:e2e:webkit-mobile`    | `Mobile Safari` |

`npm run test:e2e:desktop` and `npm run test:e2e:mobile` run the three desktop or the two mobile
projects. Arguments after `--` are passed through to Playwright:

```bash
# One project (chromium is what CI runs)
npm run test:e2e:chromium-desktop

# What the playwright CI job runs: chromium without e2e/webapp/accessibility, which the
# a11y-contrast job runs (npm run test:a11y:contrast)
E2E_SKIP_ACCESSIBILITY=1 npm run test:e2e:chromium-desktop

# One spec on one project
npm run test:e2e:firefox-desktop -- e2e/webapp/pagesearch/PageSearchTest.spec.js

# Any other combination: pass --project to test:e2e, repeating the flag; quote names that contain spaces
npm run test:e2e -- --project=firefox --project=webkit
npm run test:e2e -- --project="Mobile*"

# One spec on one browser, with a visible browser window
npm run test:e2e -- e2e/webapp/menu/MenuPagesNewSearchHomepageTest.spec.js --project=firefox --headed

# Step through a spec in the Playwright inspector
npm run test:e2e -- e2e/webapp/menu/MenuPagesNewSearchHomepageTest.spec.js --project=webkit --debug

# Behave like CI (2 retries, test.only forbidden)
CI=1 npm run test:e2e -- --project=chromium
```

The `--` passes the remaining arguments through `npm run` to `playwright test`. With `npx playwright
test ...` you can drop it. Some specs call `test.skip(isMobile, ...)` because the mobile date picker is
a different widget, so the mobile projects report more skipped tests. That is expected.

### Running every desktop and mobile combination locally

The five projects are the full browser matrix Playwright can run on one machine:

|          | Desktop    | Mobile                 |
|----------|------------|------------------------|
| Chromium | `chromium` | `Mobile Chrome` (Pixel 7)    |
| Firefox  | `firefox`  | — (not available, see below) |
| WebKit   | `webkit`   | `Mobile Safari` (iPhone 14)  |

There is no mobile Firefox project because Playwright's Firefox does not support mobile emulation
(`isMobile`). Pixel 7 and iPhone 14 cover Android/Chromium and iOS/WebKit.

Combine the matrix with both [modes](#end-to-end-tests-playwright) to run everything:

```bash
# 1. Once per machine: all three engines plus their system libraries
npx playwright install --with-deps

# 2. Mocked mode on all 5 projects (270 tests, every spec except @live)
npm run test:e2e -- --retries=2

# 3. Live mode on all 5 projects (@live specs only, needs network access to preprod.arquivo.pt)
PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report-live npm run test:e2e:live -- --retries=2
```

- Both commands run every project because neither passes `--project`. Expect a couple of minutes
  for the mocked run, depending on how many CPU cores Playwright uses as workers.
- `--retries=2` matches CI and absorbs the occasional flaky run. Use it rather than `CI=1`, which
  also stops Playwright from reusing a server already listening on port 3000, so a running
  `npm start` would make the run fail.
- Each run overwrites `playwright-report/`. Setting `PLAYWRIGHT_HTML_OUTPUT_DIR` for the live run
  keeps both reports. Open one with `npx playwright show-report playwright-report-live`.
- To cover another device (a tablet, a landscape phone, an older iPhone), add a project to
  `playwright.config.js` using one of Playwright's device descriptors, e.g.
  `{ name: 'Tablet Safari', use: { ...devices['iPad Pro 11'] } }`. List the available names with
  `node -e "console.log(Object.keys(require('@playwright/test').devices).join('\n'))"`.

Locally you always test Playwright's own browser builds on your OS. Branded Google Chrome or
Microsoft Edge, Apple's Safari, and Windows/macOS hosts are not part of the local matrix. Those are
what the Sauce Labs run below is for.

A cross-browser run on real Windows/macOS browsers via Sauce Labs is configured in
`.sauce/config.yml` and `.github/workflows/e2e-sauce.yml`. That workflow is currently **disabled**
(commented out) until the `SAUCE_USERNAME`/`SAUCE_ACCESS_KEY` repo secrets are added. Once you have
credentials, you can start it locally with `npm run test:e2e:sauce`, which needs the
[`saucectl`](https://docs.saucelabs.com/dev/cli/saucectl/) CLI installed (it is not an npm dependency
of this project).

## Local SonarQube Analysis

Run the same analysis that SonarCloud runs on PRs, without pushing:

```bash
SONAR_TOKEN=your-token npm run sonar
```

Get your token at https://sonarcloud.io/account/security (My Account → Security → Generate Token).

To avoid typing the token every time, add it to your shell profile (`~/.bashrc` or `~/.zshrc`):

```bash
export SONAR_TOKEN=your-token
```

Then just run:

```bash
npm run sonar
```

> **Never commit the token** — do not add it to `.env`, `sonar-project.properties`, or any file tracked by git.

## Coverage Thresholds

The project requires minimum coverage thresholds (configured in jest.config.js).
`npm run test:coverage`, and so `npm run ci`, fails if any of them is not met.
- Statements: 65%
- Branches: 65%
- Functions: 65%
- Lines: 65%
