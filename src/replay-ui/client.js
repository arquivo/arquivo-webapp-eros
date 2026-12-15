'use strict';

/**
 * Replay UI client. src/replay-ui/index.js publishes it as /replay-ui/replay-ui.js,
 * inside a function that adds the strings and icons and sets
 * window.ArquivoReplayUI = createReplayUI({ strings, icons }).
 *
 * ArquivoReplayUI.init(options) renders the UI into options.container and follows the
 * archived page shown in options.iframe. Options:
 * - container: element or selector, required. Its content (e.g. a plain header for
 *   when this file can't be loaded) is replaced.
 * - iframe: element or selector of the replay iframe, required.
 * - url, timestamp: the capture shown first, required.
 * - language: 'pt' or 'en'. Default: the language of the i18n cookie, else 'pt'.
 * - webappUrl: where the menus, searches and services are. Default: the origin this
 *   file was loaded from.
 * - waybackPrefix: replay with this UI, for the versions list and copy link.
 *   Default: webappUrl + '/wayback/'.
 * - noFrameUrl: replay without this UI, for fullscreen, screenshot and print.
 *   Default: webappUrl + '/noFrame/replay/'.
 * - screenshotUrl: the screenshot service. Default: webappUrl + '/screenshot/'.
 * - oldBrowserUrl: an oldweb.today URL. "Replay with old browser" is only shown
 *   when it is set.
 * init must run before the replayed page posts its first message: load this file in
 * <head> and call init in a script right after the iframe.
 * Pages that load this file are deployed separately from it: new options need a
 * default, and existing ones keep their meaning.
 */
// createReplayUI is called by the code index.js wraps around this file.
/* exported createReplayUI */
function createReplayUI({ strings, icons }) {
    const scriptOrigin = document.currentScript?.src ? new URL(document.currentScript.src).origin : window.location.origin;
    const SVG = 'http://www.w3.org/2000/svg';
    const COOKIE_NOTICE = 'cookieNoticeDismissed';

    // Element with attributes (on* ones are listeners) and children (text, nodes, arrays).
    function h(tag, attributes, ...children) {
        const element = document.createElement(tag);
        for (const [name, value] of Object.entries(attributes || {})) {
            if (name.startsWith('on')) {
                element.addEventListener(name.slice(2), value);
            } else if (value === true) {
                element.setAttribute(name, '');
            } else if (value !== false && value != null) {
                element.setAttribute(name, value);
            }
        }
        element.append(...children.flat().filter((child) => child != null));
        return element;
    }

    function icon(name) {
        const svg = document.createElementNS(SVG, 'svg');
        svg.setAttribute('viewBox', icons[name].viewBox);
        svg.setAttribute('class', 'aru-icon');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', icons[name].d);
        svg.append(path);
        return svg;
    }

    const element = (target) => (typeof target === 'string' ? document.querySelector(target) : target);
    const query = (params) => '?' + new URLSearchParams(params);
    const isHttpUrl = (url) => {
        try {
            return typeof url === 'string' && ['http:', 'https:'].includes(new URL(url).protocol);
        } catch {
            return false;
        }
    };
    // The host of a URL, without a leading www. (unless that leaves a bare top-level domain).
    const hostOf = (url) => {
        try {
            return new URL(url).hostname.replace(/^www\.(?=[^.]+\.)/, '');
        } catch {
            return '';
        }
    };
    const cookieLanguage = () => (/(?:^|; )i18n=en/.test(document.cookie) ? 'en' : 'pt');

    function init(options) {
        const container = element(options.container);
        const iframe = element(options.iframe);
        const language = options.language in strings ? options.language : cookieLanguage();
        const s = strings[language];
        const webappUrl = (options.webappUrl || scriptOrigin).replace(/\/+$/, '');
        const waybackPrefix = options.waybackPrefix || webappUrl + '/wayback/';
        const noFrameUrl = options.noFrameUrl || webappUrl + '/noFrame/replay/';
        const screenshotUrl = options.screenshotUrl || webappUrl + '/screenshot/';
        const webapp = (path, params = {}) => webappUrl + path + query({ l: language, ...params });

        let capture = { url: options.url, timestamp: String(options.timestamp) };
        let lastView = '';
        const noFrameCapture = () => noFrameUrl + capture.timestamp + '/' + capture.url;
        const formatDate = (ts) => {
            const t = ts.padEnd(14, '0');
            const fields = {
                year: t.slice(0, 4),
                month: s.months[Number(t.slice(4, 6)) - 1] || '',
                day: String(Number(t.slice(6, 8))),
                hours: t.slice(8, 10),
                minutes: t.slice(10, 12),
            };
            return s.date.replace(/\{(\w+)\}/g, (_match, field) => fields[field]);
        };

        function track(category, action) {
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({
                event: 'replay_interaction',
                event_category: category,
                event_action: action,
                event_label: 'arquivo.pt/' + capture.timestamp + '/' + capture.url,
            });
        }
        const trackBar = (action) => () => track('ReplayBarFunctions', action);

        // Header ------------------------------------------------------------------------
        const menuButton = h('button', { type: 'button', class: 'aru-bar-button aru-menu-button', 'aria-expanded': 'false', 'aria-controls': 'aru-main-menu' },
            icon('menu'), h('span', null, s.menu));
        const optionsButton = h('button', { type: 'button', class: 'aru-bar-button aru-options-button', 'aria-expanded': 'false', 'aria-controls': 'aru-options-menu' },
            icon('options'), h('span', null, s.options));
        const headerUrl = h('a', { class: 'aru-url', target: '_blank', rel: 'noopener' });
        const headerDate = h('span', { class: 'aru-date' });
        const notice = h('div', { class: 'aru-notice', role: 'region', 'aria-label': s.cookiePolicy },
            h('p', null, s.cookieNotice + ' ', h('a', { href: s.cookiePolicyUrl, target: '_blank', rel: 'noopener' }, s.cookiePolicy), '.'),
            h('button', { type: 'button', onclick: dismissNotice }, s.gotIt));
        notice.hidden = new RegExp('(?:^|; )' + COOKIE_NOTICE + '=').test(document.cookie);
        const top = h('div', { class: 'aru-top' },
            h('header', { class: 'aru-header' },
                menuButton,
                h('a', { class: 'aru-logo', href: webapp('/') }, h('img', { src: webappUrl + '/img/arquivo-logo-white.svg', alt: 'Arquivo.pt' })),
                h('p', { class: 'aru-capture' }, headerUrl, headerDate),
                optionsButton),
            notice);

        function dismissNotice() {
            notice.hidden = true;
            document.cookie = COOKIE_NOTICE + '=1; max-age=86400; path=/; SameSite=Lax';
        }

        // Versions list (wide screens) ---------------------------------------------------
        const versions = h('nav', { class: 'aru-versions', 'aria-label': s.versions });
        versions.addEventListener('keydown', (e) => {
            if (e.key === ' ' && e.target.closest('.accordion-header')) {
                e.preventDefault();
                e.target.click();
            }
        });
        versions.addEventListener('click', (e) => {
            const header = e.target.closest('.accordion-header');
            if (!header) return;
            e.preventDefault();
            const list = header.nextElementSibling;
            const open = list.style.display === 'none';
            list.style.display = open ? '' : 'none';
            header.classList.toggle('active', open);
            header.setAttribute('aria-expanded', String(open));
        });

        function loadVersions() {
            const { url, timestamp } = capture;
            versions.replaceChildren();
            fetch(webapp('/partials/replay-nav', { url, timestamp }))
                .then((response) => (response.ok ? response.text() : Promise.reject(response)))
                .then((html) => {
                    if (capture.url !== url) return;
                    const section = new DOMParser().parseFromString(html, 'text/html').querySelector('section');
                    if (!section) return;
                    section.removeAttribute('style');
                    // The partial's Table button, as a link to the webapp's table of versions.
                    const tableLabel = section.querySelector('#replay-table button')?.textContent.trim();
                    if (tableLabel) {
                        section.querySelector('#replay-table').replaceWith(h('li', { class: 'aru-versions-table' },
                            h('a', { href: webapp('/url/search', { q: url, viewMode: 'table' }) }, icon('table'), tableLabel)));
                    }
                    section.querySelectorAll('h4, #replay-table, #replay-list').forEach((node) => node.remove());
                    section.querySelectorAll('a[replay-timestamp]').forEach((link) => {
                        link.href = waybackPrefix + link.getAttribute('replay-timestamp') + '/' + link.getAttribute('replay-url');
                    });
                    section.querySelectorAll('.accordion-header').forEach((header) => {
                        header.setAttribute('href', '#');
                        header.setAttribute('role', 'button');
                        header.setAttribute('aria-expanded', String(header.classList.contains('active')));
                    });
                    versions.replaceChildren(document.adoptNode(section));
                    selectVersion();
                }, () => {});
        }

        function selectVersion() {
            versions.querySelector('.date-selected')?.classList.remove('date-selected');
            const item = [...versions.querySelectorAll('a[replay-timestamp]')]
                .find((link) => link.getAttribute('replay-timestamp') === capture.timestamp)?.parentElement;
            if (!item) return;
            item.classList.add('date-selected');
            for (let list = item.closest('ul'); list && versions.contains(list); list = list.parentElement.closest('ul')) {
                list.style.display = '';
                const header = list.previousElementSibling;
                if (header?.classList.contains('accordion-header')) {
                    header.classList.add('active');
                    header.setAttribute('aria-expanded', 'true');
                }
            }
            item.scrollIntoView?.({ block: 'center' });
        }

        // Menus ------------------------------------------------------------------------
        const overlay = h('div', { class: 'aru-overlay', hidden: true, onclick: () => closeMenu() });
        let openMenu = null;

        function menu(id, side, label, ...content) {
            return h('nav', { id, class: 'aru-menu aru-menu-' + side, 'aria-label': label, hidden: true },
                h('button', { type: 'button', class: 'aru-close', 'aria-label': s.close, onclick: () => closeMenu() }, icon('close')),
                content);
        }
        const item = (iconName, label, attributes) => h('li', null,
            h(attributes.href ? 'a' : 'button', attributes.href ? attributes : { type: 'button', ...attributes }, icon(iconName), label));

        function submenu(id, iconName, label, entries) {
            const list = h('ul', { id, hidden: true }, entries);
            const toggle = h('button', { type: 'button', class: 'aru-submenu', 'aria-expanded': 'false', 'aria-controls': id, onclick: () => {
                list.hidden = !list.hidden;
                toggle.setAttribute('aria-expanded', String(!list.hidden));
            } }, icon(iconName), label);
            return h('li', null, toggle, list);
        }

        const mainMenu = menu('aru-main-menu', 'left', s.menu, h('ul', null,
            item('language', s.switchLanguage, { href: webapp('/switchlang'), onclick: trackBar('ChangeLanguageTo' + (language === 'pt' ? 'EN' : 'PT') + 'Click') }),
            item('copy', s.copyLink, { onclick: copyLink }),
            submenu('aru-pages-menu', 'pages', s.pages, [
                item('search', s.newSearch, { href: webapp('/page/search'), onclick: trackBar('NewSearchClick') }),
                item('advancedSearch', s.advancedSearch, { href: webapp('/page/advanced/search'), onclick: trackBar('AdvancedSearchClick') }),
            ]),
            submenu('aru-images-menu', 'images', s.images, [
                item('search', s.newImageSearch, { href: webapp('/image/search'), onclick: trackBar('NewImageSearchClick') }),
                item('advancedSearch', s.advancedImageSearch, { href: webapp('/image/advanced/search'), onclick: trackBar('AdvancedImageSearchClick') }),
            ]),
            item('archivePageNow', s.archivePageNow, { href: webapp('/services/archivepagenow'), onclick: trackBar('RecordClick') }),
            item('about', s.about, { href: s.aboutUrl, onclick: trackBar('AboutClick') })));

        const menuUrl = h('span', { class: 'aru-menu-url' });
        const menuDate = h('span', { class: 'aru-menu-date' });
        // These two links get their href from show().
        const listVersions = item('list', s.listVersions, { href: '#', onclick: trackBar('ListVersionsClick') }).firstChild;
        const fullscreen = item('fullscreen', s.fullscreen, { href: '#', onclick: trackBar('ExpandClick') }).firstChild;
        const optionsMenu = menu('aru-options-menu', 'right', s.options,
            h('p', { class: 'aru-menu-capture' }, menuUrl, menuDate),
            h('ul', null,
                listVersions.parentElement,
                item('search', s.searchOnSite, { onclick: () => openDialog(searchOnSite, 'SearchOnSiteClick') }),
                item('about', s.technicalDetails, { onclick: () => openDialog(technicalDetails, 'MoreInformationMenuClick') }),
                item('camera', s.screenshot, { onclick: () => openDialog(screenshot, 'ScreenshotMenuClick') }),
                item('print', s.print, { onclick: () => openDialog(print, 'PrintMenuClick') }),
                item('completePage', s.completePage, { onclick: () => openDialog(completePage, 'Complete Page') }),
                fullscreen.parentElement,
                options.oldBrowserUrl ? item('fullscreen', s.oldBrowser, { onclick: () => openDialog(oldBrowser, 'Replay with old browser') }) : null));

        function toggleMenu(menuElement, button) {
            const wasOpen = openMenu === menuElement;
            closeMenu();
            if (wasOpen) return;
            openMenu = menuElement;
            menuElement.hidden = false;
            overlay.hidden = false;
            button.setAttribute('aria-expanded', 'true');
            menuElement.querySelector('a, button').focus();
        }
        function closeMenu({ restoreFocus = true } = {}) {
            if (!openMenu) return;
            const button = openMenu === mainMenu ? menuButton : optionsButton;
            openMenu.hidden = true;
            overlay.hidden = true;
            button.setAttribute('aria-expanded', 'false');
            openMenu = null;
            if (restoreFocus) button.focus();
        }
        menuButton.addEventListener('click', () => toggleMenu(mainMenu, menuButton));
        optionsButton.addEventListener('click', () => toggleMenu(optionsMenu, optionsButton));
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && openMenu) closeMenu();
        });

        const toast = h('p', { class: 'aru-toast', role: 'status' });
        function copyLink() {
            const link = new URL(waybackPrefix + capture.timestamp + '/' + capture.url, document.baseURI).href;
            navigator.clipboard?.writeText(link).then(() => {
                toast.textContent = s.linkCopied;
                setTimeout(() => { toast.textContent = ''; }, 3000);
            }, () => {});
        }

        // Dialogs ------------------------------------------------------------------------
        const dialogs = [];
        function dialog(title, ...content) {
            const id = 'aru-dialog-' + (dialogs.length + 1);
            const dialogElement = h('dialog', { class: 'aru-dialog', 'aria-labelledby': id }, h('h2', { id }, title), content);
            dialogs.push(dialogElement);
            return dialogElement;
        }
        const buttons = (...list) => h('div', { class: 'aru-dialog-buttons' }, list);
        const button = (label, onclick, attributes) => h('button', { type: 'button', onclick, ...attributes }, label);

        function openDialog(open, action) {
            track('ReplayBarFunctions', action);
            closeMenu({ restoreFocus: false });
            const dialogElement = open();
            dialogElement.addEventListener('close', () => optionsButton.focus(), { once: true });
            dialogElement.showModal();
        }

        // A dialog that asks to confirm an action; returns a function that opens it.
        function confirmation({ title, iconName, message, notice: noticeHtml, onConfirm, onCancel }) {
            const confirm = button(s.ok, () => onConfirm(dialogElement), { class: 'aru-confirm' });
            const dialogElement = dialog(title,
                h('p', null, icon(iconName), ' ', message),
                noticeHtml ? h('p', { class: 'aru-dialog-notice' }) : null,
                buttons(confirm, button(s.cancel, () => {
                    onCancel?.();
                    dialogElement.close();
                })));
            // Translated text with markup (translations/wayback.yml).
            if (noticeHtml) dialogElement.querySelector('.aru-dialog-notice').innerHTML = noticeHtml;
            return () => {
                confirm.disabled = false;
                return dialogElement;
            };
        }

        const screenshot = confirmation({
            title: s.screenshotTitle, iconName: 'camera', message: s.screenshotConfirm,
            onConfirm: (dialogElement) => {
                track('ReplayBarFunctions', 'ScreenshotMenuConfirm');
                window.open(screenshotUrl + query({ url: noFrameCapture(), download: 'true', width: screen.width, height: screen.height }), '_blank', 'noopener');
                dialogElement.close();
            },
            onCancel: trackBar('ScreenshotMenuCancel'),
        });

        // The page is printed as an image of it, the only content shown in print (replay-ui.css).
        const printImage = h('img', { class: 'aru-print', alt: '' });
        const print = confirmation({
            title: s.printTitle, iconName: 'print', message: s.printConfirm,
            onConfirm: (dialogElement) => {
                track('ReplayBarFunctions', 'PrintMenuConfirm');
                dialogElement.querySelector('.aru-confirm').disabled = true;
                printImage.onload = () => {
                    dialogElement.close();
                    window.print();
                };
                printImage.onerror = () => dialogElement.close();
                printImage.src = screenshotUrl + query({ url: noFrameCapture(), download: 'false' });
            },
            onCancel: trackBar('PrintMenuCancel'),
        });

        const completePage = confirmation({
            title: s.completePageTitle, iconName: 'completePage', message: s.completePageConfirm, notice: s.completePageNotice,
            onConfirm: (dialogElement) => {
                track('Complete Page', 'Clicked complete page and confirmed');
                window.open(webapp('/services/complete-page', { url: capture.url, timestamp: capture.timestamp }), '_blank', 'noopener');
                dialogElement.close();
            },
        });

        const oldBrowser = options.oldBrowserUrl && confirmation({
            title: s.oldBrowser, iconName: 'fullscreen', message: s.oldBrowserConfirm,
            onConfirm: (dialogElement) => {
                track('Replay with old browser', 'Clicked replay with old browser and confirmed');
                window.open(options.oldBrowserUrl + '#' + noFrameCapture(), '_blank', 'noopener');
                dialogElement.close();
            },
        });

        const detailsList = h('ul', { class: 'aru-details' });
        const detailsDialog = dialog(s.technicalDetailsTitle, detailsList,
            buttons(button(s.close, () => detailsDialog.close())));
        function technicalDetails() {
            const { url, timestamp } = capture;
            detailsList.replaceChildren();
            detailsDialog.setAttribute('aria-busy', 'true');
            fetch(webapp('/partials/replay-technical-details', { url, timestamp }))
                .then((response) => (response.ok ? response.text() : Promise.reject(response)))
                .then((html) => {
                    const list = new DOMParser().parseFromString(html, 'text/html').querySelector('#technical-details ul');
                    if (list && capture.url === url && capture.timestamp === timestamp) {
                        detailsList.replaceChildren(...[...list.children].map((row) => document.adoptNode(row)));
                    }
                }, () => {})
                .finally(() => detailsDialog.removeAttribute('aria-busy'));
            return detailsDialog;
        }

        // Search on site: a GET form that searches the pages or images of the host of the
        // page shown, with "site:<host> <terms>".
        const siteHost = h('strong');
        const siteHintHost = h('span');
        const siteQuery = h('input', { type: 'hidden', name: 'q' });
        const siteTerms = h('input', { type: 'search', id: 'aru-site-terms', autocomplete: 'off' });
        const siteSubdomains = h('input', { type: 'checkbox', id: 'aru-site-subdomains', 'aria-describedby': 'aru-site-hint' });
        const siteSubdomainsOption = h('div', { class: 'aru-site-subdomains' },
            siteSubdomains, h('label', { for: 'aru-site-subdomains' }, s.searchOnSiteSubdomains),
            h('p', { id: 'aru-site-hint' }, s.searchOnSiteHint + ' ', siteHintHost));
        const sitePages = h('button', { type: 'submit', formaction: webappUrl + '/page/search', disabled: true }, s.pages);
        const siteImages = h('button', { type: 'submit', formaction: webappUrl + '/image/search', disabled: true }, s.images);
        const siteForm = h('form', { method: 'get', action: webappUrl + '/page/search' },
            h('input', { type: 'hidden', name: 'l', value: language }), siteQuery,
            h('label', { for: 'aru-site-terms' }, s.searchOnSiteTerms), siteTerms,
            siteSubdomainsOption,
            buttons(sitePages, siteImages, button(s.cancel, () => siteDialog.close())));
        const siteDialog = dialog([icon('search'), ' ', s.searchOnSite, ' ', siteHost], siteForm);
        const updateSiteButtons = () => {
            const disabled = !siteHost.textContent || !siteTerms.value.trim();
            sitePages.disabled = disabled;
            siteImages.disabled = disabled;
        };
        siteTerms.addEventListener('input', updateSiteButtons);
        // Enter in the input submits with the first submit button, Pages.
        siteForm.addEventListener('submit', (e) => {
            const terms = siteTerms.value.trim();
            if (!siteHost.textContent || !terms) {
                e.preventDefault();
                return;
            }
            // The site: term goes first so that a site: typed by the user does not replace it.
            siteQuery.value = 'site:' + (siteSubdomains.checked ? '*.' : '') + siteHost.textContent + ' ' + terms;
            track('ReplayBarFunctions', e.submitter === siteImages ? 'SearchOnSiteImagesClick' : 'SearchOnSitePagesClick');
        });
        function searchOnSite() {
            const host = hostOf(capture.url);
            siteHost.textContent = host;
            siteHintHost.textContent = '.' + host;
            // Subdomains of an IP address do not exist.
            const isIpAddress = /^\[|^[\d.]+$/.test(host);
            siteSubdomainsOption.hidden = isIpAddress;
            if (isIpAddress) siteSubdomains.checked = false;
            updateSiteButtons();
            setTimeout(() => siteTerms.focus());
            return siteDialog;
        }

        // The capture shown -----------------------------------------------------------------
        function show(url, timestamp) {
            const urlChanged = url !== capture.url;
            capture = { url, timestamp };
            const date = formatDate(timestamp);
            headerUrl.textContent = url.replace(/^https?:\/\/(www\.)?/, '');
            headerUrl.href = noFrameCapture();
            headerDate.textContent = date;
            menuUrl.textContent = url;
            menuDate.textContent = date;
            listVersions.href = webapp('/page/search', { q: url });
            fullscreen.href = noFrameCapture();
            if (urlChanged || !versions.firstChild) {
                loadVersions();
            } else {
                selectVersion();
            }
        }

        // pywb posts these messages from the replay iframe's window, on its origin. Messages
        // from any other window or origin are ignored.
        window.addEventListener('message', (e) => {
            const frameOrigin = new URL(iframe.src, document.baseURI).origin;
            const data = e.data;
            if (e.source !== iframe.contentWindow || e.origin !== frameOrigin || !data || typeof data !== 'object') return;
            if (!['load', 'replace-url'].includes(data.wb_type) || !isHttpUrl(data.url) || !/^\d{1,14}$/.test(String(data.ts))) return;
            if (data.wb_type === 'load' && typeof data.title === 'string' && data.title) {
                document.title = data.title + ' - ' + s.preservedBy;
            }
            if (data.url !== capture.url || String(data.ts) !== capture.timestamp) {
                show(data.url, String(data.ts));
            }
            const view = capture.timestamp + '/' + capture.url;
            if (view !== lastView) {
                lastView = view;
                window.dataLayer = window.dataLayer || [];
                window.dataLayer.push({ event: 'wayback_view', wayback_page_title: data.title || '', wayback_page_location: capture.url });
            }
        });

        document.documentElement.classList.add('aru');
        iframe.classList.add('aru-frame');
        container.classList.add('aru-root');
        container.replaceChildren(top, versions, overlay, mainMenu, optionsMenu, toast, printImage, ...dialogs);
        show(capture.url, capture.timestamp);

        // The iframe and the versions list start below the header, whose height changes
        // with the cookie notice and the screen width.
        const setTop = () => document.documentElement.style.setProperty('--aru-top', top.offsetHeight + 'px');
        setTop();
        if (window.ResizeObserver) new ResizeObserver(setTop).observe(top);
    }

    return { init };
}

if (typeof module !== 'undefined') module.exports = createReplayUI;
