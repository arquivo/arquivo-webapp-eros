'use strict';

const { test, expect } = require('../../fixtures');
const { AUDITED_PAGES, openAuditedPage } = require('../../audited-pages');

// Keyboard access to the date pickers, the dialogs and the menus, and the names and
// states their controls give assistive technologies: WCAG 2.1 Level A (SC 2.1.1, 2.1.2,
// 2.4.1, 2.4.3, 4.1.2) and SC 2.4.11 of WCAG 2.2. docs/accessibility.md describes the
// keyboard model.

const audited = (name) => AUDITED_PAGES.find((page) => page.name === name);

// Runs in the page: the focused element, named by its tag, id and classes, and whether it
// is inside `within`.
function focusedElement(within) {
    const element = document.activeElement;
    const name = [element.tagName.toLowerCase(), element.id && `#${element.id}`,
        ...[...element.classList].map((name) => `.${name}`)].join('');
    return { name, inside: Boolean(within && element.closest(within)) };
}

// Presses Tab (or Shift+Tab) `presses` times and returns where the focus went.
async function tabRound(page, within, presses, key = 'Tab') {
    const stops = [];
    for (let press = 0; press < presses; press++) {
        await page.keyboard.press(key);
        stops.push(await page.evaluate(focusedElement, within));
    }
    return stops;
}

const outside = (stops) => stops.filter((stop) => !stop.inside).map((stop) => stop.name);

test.describe('the date picker', () => {
    test('the date boxes are buttons named by their date, that open the date picker with Enter and Space', async ({ page, isMobile }) => {
        test.skip(isMobile, 'touch screens open the AnyPicker wheels: see the test below');
        await openAuditedPage(page, audited('homepage'));

        await expect(page.locator('#slider-range-container')).toMatchAriaSnapshot(`
          - list:
            - listitem:
              - 'button "Desde: 1991"'
            - listitem:
              - 'button "Desde: 6 Ago"'
          - list:
            - listitem:
              - 'button /Até: \\d{4}/'
            - listitem:
              - 'button /Até: \\d+ \\w+/'
        `);
        await expect(page.locator('#start-year')).toHaveAttribute('aria-haspopup', 'dialog');

        // Enter on the year opens the dialog, with the focus in its date field.
        await page.locator('#start-year').focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Desde:' });
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAttribute('aria-modal', 'true');
        await expect(page.locator('#modal-datepicker-input')).toBeFocused();
        await expect(dialog.getByRole('textbox', { name: 'Desde:' })).toHaveAccessibleDescription('dd/mm/aaaa');
        await expect(dialog.getByRole('combobox', { name: 'Mês' })).toBeVisible();
        await expect(dialog.getByRole('combobox', { name: 'Ano' })).toBeVisible();
        // The page behind it is inert.
        await expect(page.locator('.aru-site')).toHaveAttribute('inert', '');

        // A date typed and confirmed with Enter is set, and the focus goes back to the year.
        await page.keyboard.press('Home');
        await page.keyboard.type('01022003');
        await page.keyboard.press('Enter');
        await expect(dialog).toBeHidden();
        await expect(page.locator('#start-year')).toBeFocused();
        await expect(page.locator('#start-date')).toHaveValue('20030201');
        await expect(page.locator('#start-year')).toHaveValue('2003');
        await expect(page.locator('#start-day-month')).toHaveValue('1 Fev');
        await expect(page.locator('.aru-site')).not.toHaveAttribute('inert');

        // Space on the day opens it too; Escape closes it and gives the focus back.
        await page.locator('#end-day-month').focus();
        await page.keyboard.press(' ');
        await expect(page.getByRole('dialog', { name: 'Até:' })).toBeVisible();
        await expect(page.locator('#modal-datepicker-input')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
        await expect(page.locator('#end-day-month')).toBeFocused();
    });

    test('Tab and Shift+Tab stay in the date picker while it is open', async ({ page, isMobile }) => {
        test.skip(isMobile, 'touch screens open the AnyPicker wheels');
        await openAuditedPage(page, audited('homepage'));
        await page.locator('#start-day-month').focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#modal-datepicker-input')).toBeFocused();

        // Shift+Tab from the date field goes round to the OK button.
        await page.keyboard.press('Shift+Tab');
        await expect(page.locator('#modal-datepicker-confirm-button')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator('#modal-datepicker-input')).toBeFocused();

        // More presses than the picker has controls: every one stays in it.
        const stops = await tabRound(page, '#modal', 60);
        expect(outside(stops)).toEqual([]);
        expect(stops.map((stop) => stop.name)).toContain('input#modal-datepicker-input');
    });

    test('choosing a month, a year or a day by keyboard keeps the focus on it', async ({ page, isMobile }) => {
        test.skip(isMobile, 'touch screens open the AnyPicker wheels');
        await openAuditedPage(page, audited('homepage'));
        await page.locator('#start-year').focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Desde:' });

        // jQuery UI draws the calendar again after each choice. The start date is 6 August
        // 1991, the first day of the archive.
        const month = dialog.getByRole('combobox', { name: 'Mês' });
        await month.focus();
        await page.keyboard.press('ArrowDown');
        await expect(month).toBeFocused();
        await expect(month).toHaveValue('8');
        await page.keyboard.press('ArrowDown');
        await expect(month).toBeFocused();
        await expect(month).toHaveValue('9');

        const year = dialog.getByRole('combobox', { name: 'Ano' });
        await year.focus();
        await page.keyboard.press('ArrowDown');
        await expect(year).toBeFocused();
        await expect(year).toHaveValue('1992');
        await page.keyboard.press('ArrowDown');
        await expect(year).toBeFocused();
        await expect(year).toHaveValue('1993');

        // Each day is named by its full date; the chosen one is marked.
        await expect(dialog.getByRole('link', { name: '6 de outubro de 1993', exact: true })).toHaveAttribute('aria-current', 'true');
        const day = dialog.getByRole('link', { name: '15 de outubro de 1993', exact: true });
        await day.focus();
        await page.keyboard.press('Enter');
        await expect(day).toBeFocused();
        await expect(day).toHaveAttribute('aria-current', 'true');
        await expect(page.locator('#start-date')).toHaveValue('19931015');
    });

    test('the handles of the date slider are sliders named by the date they set, with the year as value', async ({ page }) => {
        await openAuditedPage(page, audited('homepage'));
        const start = page.getByRole('slider', { name: 'Desde (ano)' });
        await expect(start).toHaveAttribute('aria-valuenow', '1991');
        await expect(start).toHaveAttribute('aria-valuemin', '1991');
        await expect(page.getByRole('slider', { name: 'Até (ano)' })).toHaveAttribute('aria-valuenow', /^\d{4}$/);

        await start.focus();
        await page.keyboard.press('ArrowRight');
        await expect(start).toHaveAttribute('aria-valuenow', '1992');
        await expect(page.locator('#start-year')).toHaveValue('1992');
    });

    test('the picker is chosen by the pointer, not by the width of the window', async ({ page, isMobile }) => {
        // A desktop browser zoomed in is as narrow as a phone (isMobile() in functions.js),
        // but has no touch screen: it gets the dialog, which works with a keyboard.
        if (!isMobile) {
            await page.setViewportSize({ width: 320, height: 640 });
        }
        await openAuditedPage(page, audited('homepage'));
        await page.locator('#start-year').focus();
        await page.keyboard.press('Enter');

        if (isMobile) {
            await expect(page.locator('.ap-overlay')).toBeVisible();
            await expect(page.getByRole('dialog')).toHaveCount(0);
        } else {
            await expect(page.getByRole('dialog', { name: 'Desde:' })).toBeVisible();
            await expect(page.locator('#modal-datepicker-input')).toBeFocused();
            await expect(page.locator('.ap-overlay')).toHaveCount(0);
        }
    });
});

test.describe('the image details', () => {
    test('open from a result by keyboard, keep the focus while open and give it back', async ({ page }) => {
        await openAuditedPage(page, audited('image search results'));
        const result = page.locator('.image-card a.results-image').first();
        await result.focus();
        await page.keyboard.press('Enter');

        const dialog = page.getByRole('dialog', { name: 'Detalhes da Imagem' });
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAttribute('aria-modal', 'true');
        await expect(dialog.getByRole('button', { name: 'Fechar', exact: true })).toBeFocused();
        // The first result has no previous image.
        await expect(dialog.getByRole('button', { name: 'Imagem seguinte' })).toBeVisible();
        await expect(page.locator('#modal a button, #modal a a')).toHaveCount(0);

        const stops = await tabRound(page, '#modal', 40);
        expect(outside(stops)).toEqual([]);
        expect(stops.map((stop) => stop.name)).toContain('button.close.cancel');

        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(result).toBeFocused();
    });

    test('Details moves the focus to the technical details, and their close button gives it back', async ({ page }) => {
        await openAuditedPage(page, audited('image search results'));
        await page.locator('.image-card a.results-image').nth(1).focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Detalhes da Imagem' });
        await expect(dialog.getByRole('button', { name: 'Imagem anterior' })).toBeVisible();

        // The arrows keep the focus as the image changes.
        // While the image changes, the modal has both; the new one last.
        const image = page.locator('#modal img.image-display').last();
        const opened = await image.getAttribute('data-index');
        await dialog.getByRole('button', { name: 'Imagem seguinte' }).focus();
        await page.keyboard.press('Enter');
        await expect(image).not.toHaveAttribute('data-index', opened);
        await expect(page.locator('#modal section.modal-image-details-container')).toHaveCount(1);
        await expect(dialog.getByRole('button', { name: 'Imagem seguinte' })).toBeFocused();
        const shown = await image.getAttribute('data-index');

        await page.locator('#image-details-button').focus();
        await page.keyboard.press('Enter');
        const technical = page.locator('#modal-window-image-technical-details');
        await expect(technical).toBeFocused();
        await expect(page.getByRole('region', { name: 'Detalhes Técnicos da Imagem' })).toBeVisible();

        // Tab doesn't reach what the technical details cover.
        const stops = await tabRound(page, '#modal-window-image-technical-details, #close-modal-tecnhical, .image-navigation-button', 20);
        expect(outside(stops)).toEqual([]);

        await page.locator('#close-modal-tecnhical').focus();
        await expect(page.locator('#close-modal-tecnhical')).toHaveAccessibleName('Fechar os detalhes técnicos');
        await page.keyboard.press('Enter');
        await expect(technical).toBeHidden();
        await expect(page.locator('#image-details-button')).toBeFocused();
        await expect(page.locator('#modal .image-details-description')).not.toHaveAttribute('inert');

        // Escape closes the technical details first, then the modal, which gives the focus
        // to the result shown last.
        await page.keyboard.press('Enter');
        await expect(technical).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(technical).toBeHidden();
        await expect(dialog).toBeVisible();
        await expect(page.locator('#image-details-button')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(page.locator(`#image-card-${shown} a.results-image`)).toBeFocused();
        await expect(page.locator('[inert]')).toHaveCount(0);
    });

    test('Visit is a link to the archived page the image is in', async ({ page }) => {
        await openAuditedPage(page, audited('image search results'));
        await page.locator('.image-card a.results-image').first().focus();
        await page.keyboard.press('Enter');

        const visit = page.getByRole('dialog').getByRole('link', { name: 'Visitar' });
        const href = await visit.getAttribute('href');
        expect(href).toMatch(/\/wayback\/\d{14}\//);
        await visit.focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => page.url()).toBe(href);
    });

    for (const viewport of [{ width: 320, height: 256 }, { width: 320, height: 180 }]) {
        test(`the overlay is over the site header, and the close button is shown, at ${viewport.width}×${viewport.height}`, async ({ page, isMobile }) => {
            test.skip(isMobile, 'the zoom is of a desktop window');
            await page.setViewportSize(viewport);
            await openAuditedPage(page, audited('image search results'));
            await page.locator('.image-card a.results-image').first().focus();
            await page.keyboard.press('Enter');
            const close = page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true });
            await expect(close).toBeFocused();

            // What is drawn at the middle of the close button and of the header's bar.
            const drawn = await page.evaluate(() => {
                const at = (element) => {
                    const box = element.getBoundingClientRect();
                    return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
                };
                const close = document.activeElement;
                return {
                    close: close.contains(at(close)),
                    header: Boolean(at(document.querySelector('.aru-top')).closest('.aru-site')),
                };
            });
            expect(drawn).toEqual({ close: true, header: false });
        });
    }
});

test('Tab and Shift+Tab stay in the open main menu', async ({ page }) => {
    await openAuditedPage(page, audited('homepage'));
    await page.locator('.aru-menu-button').focus();
    await page.keyboard.press('Enter');
    const close = page.locator('#aru-main-menu .aru-close');
    await expect(close).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('#menu-about a')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();

    const stops = await tabRound(page, '#aru-main-menu', 20);
    expect(outside(stops)).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(page.locator('#aru-main-menu')).toBeHidden();
    await expect(page.locator('.aru-menu-button')).toBeFocused();
});

test('the years and months of the URL search versions list say whether they are expanded', async ({ page }) => {
    await openAuditedPage(page, audited('URL search results'));
    const year = page.locator('.menu-pages-replay-year > a.accordion-replay-list').first();
    const yearPanel = page.locator(`#${await year.getAttribute('aria-controls')}`);
    await expect(year).toHaveAttribute('aria-expanded', 'false');
    await expect(yearPanel).toBeHidden();

    await year.focus();
    await page.keyboard.press('Enter');
    await expect(year).toHaveAttribute('aria-expanded', 'true');
    await expect(yearPanel).toBeVisible();

    const month = yearPanel.locator('.menu-pages-replay-month > a.accordion-replay-list').first();
    await expect(month).toHaveAttribute('aria-expanded', 'false');
    await month.focus();
    await page.keyboard.press('Enter');
    await expect(month).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`#${await month.getAttribute('aria-controls')}`)).toBeVisible();

    await year.focus();
    await page.keyboard.press('Enter');
    await expect(year).toHaveAttribute('aria-expanded', 'false');
});

test('the skip link shows when it has the focus and leads to the main content', async ({ page }) => {
    // A page without a field that takes the focus as it loads.
    await openAuditedPage(page, audited('advanced page search'));
    await page.keyboard.press('Tab');

    const skip = page.getByRole('link', { name: 'Saltar para o conteúdo principal' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    const box = await skip.boundingBox();
    expect(box.width).toBeGreaterThan(50);
    await expect(page.getByRole('main')).toHaveCount(1);

    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => Boolean(document.activeElement.closest('main#main-content')))).toBe(true);
});

test('the narrative confirmation is a dialog named by its message, with one Cancel button', async ({ page }) => {
    await openAuditedPage(page, audited('homepage'));
    const narrative = page.locator('#search-tools-narrative-button');
    await narrative.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: 'Vai sair do Arquivo.pt para o ContaMeHistorias.pt' });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('a button')).toHaveCount(0);
    const stops = await tabRound(page, '#confirm-narrative-modal', 4);
    expect(outside(stops)).toEqual([]);
    expect(new Set(stops.map((stop) => stop.name)).size).toBe(2);

    await dialog.getByRole('button', { name: 'Cancelar' }).focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(narrative).toBeFocused();
});

for (const { name, path, frame } of [
    { name: 'the 404 page', path: '/no-such-page' },
    { name: 'the ArchivePageNow recording page', path: '/services/archivepagenow/save?url=http://www.fccn.pt/', frame: 'Página a gravar' },
    { name: 'the complete page tool', path: '/services/complete-page?url=http://www.fccn.pt/&timestamp=20150615120000', frame: 'Página arquivada' },
]) {
    test(`the skip link of ${name} leads to its main content`, async ({ page }) => {
        await page.goto(path);
        await page.keyboard.press('Tab');
        await expect(page.getByRole('link', { name: 'Saltar para o conteúdo principal' })).toBeFocused();
        await expect(page.getByRole('main')).toHaveCount(1);
        if (frame) {
            await expect(page.getByRole('main').locator('iframe')).toHaveAttribute('title', frame);
        }

        await page.keyboard.press('Enter');
        await page.keyboard.press('Tab');
        expect(await page.evaluate(() => Boolean(document.activeElement.closest('main#main-content')))).toBe(true);
    });
}

// Runs in the page: the focused element when the fixed site header hides it entirely, or
// null (SC 2.4.11). scroll-padding-top keeps what the focus scrolls into view below the
// header; without it, the browser stops a small element at the top of the window, under
// the header. Iframes are left out: the focus goes into their documents, which the mock
// backend leaves empty, and the browser doesn't scroll to them.
function hiddenByHeader() {
    const element = document.activeElement;
    if (!element || element === document.body || element.tagName === 'IFRAME'
        || element.closest('.aru-site') || element.id === 'skip-navigation-links') {
        return null;
    }
    const header = document.querySelector('.aru-top').getBoundingClientRect().bottom;
    const box = element.getBoundingClientRect();
    return box.bottom <= header ? `${element.outerHTML.slice(0, 60)} (${box.top} to ${box.bottom}, header to ${header})` : null;
}

for (const { name, viewport, shown } of [
    { name: 'page search results', shown: audited('page search results') },
    // 400% zoom of a 1280×720 window.
    { name: 'homepage at 400% zoom', viewport: { width: 320, height: 180 }, shown: audited('homepage') },
]) {
    test(`the fixed header doesn't hide the focus going back up the ${name} (SC 2.4.11)`, async ({ page, isMobile }) => {
        test.skip(isMobile && Boolean(viewport), 'the zoom is of a desktop window');
        if (viewport) {
            await page.setViewportSize(viewport);
        }
        await openAuditedPage(page, shown);
        await tabRound(page, null, 30);

        const hidden = [];
        for (let press = 0; press < 30; press++) {
            await page.keyboard.press('Shift+Tab');
            hidden.push(await page.evaluate(hiddenByHeader));
        }
        expect(hidden.filter(Boolean)).toEqual([]);
    });
}
