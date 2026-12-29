'use strict';

// `module` is only defined when Node loads this file (the unit tests).
/* global module */
(function () {
    // The fewest versions a day needs for each level of its ring: 1, 2 to 4, 5 to 19, 20 or more
    const LEVEL_MINIMUMS = [1, 2, 5, 20];
    // How long a popover opened by the pointer stays once the pointer leaves the day or the popover
    const HOVER_HIDE_DELAY = 300;

    //Pure data transforms below: kept free of the DOM so they can be unit tested directly under Node.

    // The versions by year, and by day in each year: year (number) -> { count, days }, where
    // days maps each 'YYYYMMDD' with versions to the indexes of its captures, in their order.
    function indexCaptures(captures) {
        const years = new Map();
        captures.forEach(([timestamp], index) => {
            const year = Number(timestamp.slice(0, 4));
            const day = timestamp.slice(0, 8);
            if (!years.has(year)) {
                years.set(year, { count: 0, days: new Map() });
            }
            const entry = years.get(year);
            entry.count++;
            if (!entry.days.has(day)) {
                entry.days.set(day, []);
            }
            entry.days.get(day).push(index);
        });
        return years;
    }

    // One bar per year, from the first to the last year with versions; the tallest is 100% high
    function yearBars(years) {
        if (!years.size) {
            return [];
        }
        const first = Math.min(...years.keys());
        const last = Math.max(...years.keys());
        const most = Math.max(...Array.from(years.values(), (entry) => entry.count));
        const bars = [];
        for (let year = first; year <= last; year++) {
            const count = years.get(year)?.count ?? 0;
            bars.push({ year, count, heightPercent: (count / most) * 100 });
        }
        return bars;
    }

    // The weeks of a month (1 to 12), Monday first: 7 day numbers each, null outside the month
    function monthWeeks(year, month) {
        const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
        const cells = new Array(firstWeekday).fill(null);
        for (let day = 1; day <= length; day++) {
            cells.push(day);
        }
        while (cells.length % 7) {
            cells.push(null);
        }
        const weeks = [];
        for (let start = 0; start < cells.length; start += 7) {
            weeks.push(cells.slice(start, start + 7));
        }
        return weeks;
    }

    // 1 to 4, how strong the ring of a day with this many versions is
    function dayLevel(count) {
        return LEVEL_MINIMUMS.filter((minimum) => count >= minimum).length;
    }

    // 'hh:mm:ss' of a 14-digit timestamp
    function timeText(timestamp) {
        return timestamp.slice(8, 10) + ':' + timestamp.slice(10, 12) + ':' + timestamp.slice(12, 14);
    }

    // 'YYYYMMDD' of the day this many days after (or before) another
    function addDays(day, days) {
        const date = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(4, 6)) - 1, Number(day.slice(6, 8)) + days));
        return date.toISOString().slice(0, 10).replace(/-/g, '');
    }

    // The index in the sorted days of the day an arrow key goes to, or -1 when there is none
    function nextDayIndex(days, index, key) {
        switch (key) {
            case 'ArrowLeft':
                return index - 1;
            case 'ArrowRight':
                return index + 1 < days.length ? index + 1 : -1;
            case 'ArrowUp': {
                const weekBefore = addDays(days[index], -7);
                return days.findLastIndex((day) => day <= weekBefore);
            }
            case 'ArrowDown': {
                const weekAfter = addDays(days[index], 7);
                return days.findIndex((day) => day >= weekAfter);
            }
            case 'Home':
                return 0;
            case 'End':
                return days.length - 1;
            default:
                return -1;
        }
    }

    // An element with these attributes (false and null ones left out) and children
    function h(tag, attributes, ...children) {
        const element = document.createElement(tag);
        Object.entries(attributes || {}).forEach(([name, value]) => {
            if (value !== false && value != null) {
                element.setAttribute(name, value === true ? '' : value);
            }
        });
        element.append(...children);
        return element;
    }

    // Draws the calendar inside root from the versions in its #url-calendar-data element
    function createCalendar(root) {
        let data;
        try {
            data = JSON.parse(root.querySelector('#url-calendar-data').textContent);
        } catch {
            return;
        }
        if (!Array.isArray(data.captures) || !data.captures.length) {
            return;
        }
        const { urls, captures, labels } = data;
        const years = indexCaptures(captures);
        const numberFormat = new Intl.NumberFormat(document.documentElement.lang || 'pt');
        const versionsText = (count) => numberFormat.format(count) + ' ' + (count === 1 ? labels.version : labels.versions);
        const dateText = (day) => Number(day.slice(6, 8)) + ' ' + labels.months[Number(day.slice(4, 6)) - 1] + ' ' + day.slice(0, 4);

        // The year bars, a toolbar: one tab stop, the arrow keys move between the years
        const yearButtons = [];
        const yearBar = h('div', { class: 'url-calendar-years', role: 'toolbar', 'aria-labelledby': 'url-calendar-title' });
        yearBars(years).forEach((bar) => {
            const barElement = h('span', { class: 'url-calendar-bar' });
            barElement.style.height = bar.heightPercent + '%';
            const content = [h('span', { class: 'url-calendar-bar-area' }, barElement), h('span', { class: 'url-calendar-year-label' }, String(bar.year))];
            if (!bar.count) {
                // No versions that year: only the gap shows
                yearBar.append(h('span', { class: 'url-calendar-year is-empty', 'aria-hidden': 'true' }, ...content));
                return;
            }
            const text = bar.year + ': ' + versionsText(bar.count);
            const button = h('button', {
                type: 'button', class: 'url-calendar-year', 'data-year': bar.year,
                'aria-pressed': 'false', 'aria-label': text, title: text, tabindex: '-1',
            }, ...content);
            yearButtons.push(button);
            yearBar.append(button);
        });

        const yearTitle = h('h4', { class: 'url-calendar-year-title', 'aria-live': 'polite' });
        const months = h('div', { class: 'url-calendar-months' });
        const popoverTitle = h('p', { id: 'url-calendar-popover-title', class: 'url-calendar-popover-title' });
        const popoverList = h('ul', { class: 'url-calendar-versions' });
        const closeButton = h('button', { type: 'button', class: 'url-calendar-popover-close', 'aria-label': labels.close, title: labels.close },
            h('span', { class: 'fas fa-xmark', 'aria-hidden': 'true' }));
        const popover = h('div', {
            id: 'url-calendar-popover', class: 'url-calendar-popover', role: 'dialog',
            'aria-labelledby': 'url-calendar-popover-title', hidden: true,
        }, h('div', { class: 'url-calendar-popover-header' }, popoverTitle, closeButton), popoverList);

        root.append(
            h('h4', { id: 'url-calendar-title', class: 'url-calendar-title' }, labels.title),
            yearBar,
            yearTitle,
            h('p', { class: 'url-calendar-hint' }, labels.keyboard),
            months,
            popover,
        );

        let selectedYear = null;
        let dayKeys = [];

        // The day whose versions the popover shows, and whether a click, a tap or a key opened it
        // (it then stays until closed) rather than the pointer resting on the day
        let openDay = null;
        let pinned = false;
        let hideTimer = null;

        function selectYear(year) {
            closePopover(false);
            selectedYear = year;
            yearButtons.forEach((button) => {
                const selected = Number(button.dataset.year) === year;
                button.setAttribute('aria-pressed', String(selected));
                button.tabIndex = selected ? 0 : -1;
            });
            const entry = years.get(year);
            yearTitle.textContent = year + ' · ' + versionsText(entry.count);
            dayKeys = Array.from(entry.days.keys()).sort();
            months.replaceChildren(...labels.months.map((monthName, index) => monthTable(year, index + 1, monthName, entry.days)));
            // Only one day with versions is a tab stop, the first; the arrow keys reach the others
            setTabStop(months.querySelector('.url-calendar-day-button'));
            try {
                history.replaceState({ ...history.state, urlCalendarYear: year }, '');
            } catch {
                // Without the year in the history, going back to the page shows the last year
            }
        }

        function monthTable(year, month, monthName, days) {
            const prefix = String(year) + String(month).padStart(2, '0');
            const head = h('tr', null, ...labels.weekdays.map((weekday, index) => h('th', { scope: 'col' },
                h('span', { 'aria-hidden': 'true' }, weekday),
                h('span', { class: 'url-calendar-visually-hidden' }, labels.weekdaysLong[index]))));
            const rows = monthWeeks(year, month).map((week) => h('tr', null, ...week.map((day) => {
                if (day === null) {
                    return h('td');
                }
                const key = prefix + String(day).padStart(2, '0');
                const indexes = days.get(key);
                if (!indexes) {
                    return h('td', null, h('span', { class: 'url-calendar-day' }, String(day)));
                }
                return h('td', null, h('button', {
                    type: 'button', class: 'url-calendar-day url-calendar-day-button level-' + dayLevel(indexes.length),
                    'data-day': key, tabindex: '-1',
                    'aria-label': dateText(key) + ': ' + versionsText(indexes.length),
                    'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'url-calendar-popover',
                }, String(day)));
            })));
            return h('table', { class: 'url-calendar-month' }, h('caption', null, monthName), h('thead', null, head), h('tbody', null, ...rows));
        }

        function dayButton(day) {
            return months.querySelector('[data-day="' + day + '"]');
        }

        // The day the Tab key reaches in the calendar
        function setTabStop(button) {
            months.querySelectorAll('.url-calendar-day-button[tabindex="0"]').forEach((other) => { other.tabIndex = -1; });
            button.tabIndex = 0;
        }

        function openPopover(button) {
            clearTimeout(hideTimer);
            const day = button.dataset.day;
            if (openDay === day) {
                return;
            }
            if (openDay) {
                dayButton(openDay)?.setAttribute('aria-expanded', 'false');
            }
            openDay = day;
            const indexes = years.get(selectedYear).days.get(day);
            popoverTitle.textContent = dateText(day) + ' · ' + versionsText(indexes.length);
            popoverList.replaceChildren(...indexes.map((index) => {
                const [timestamp, urlIndex] = captures[index];
                return h('li', null, h('a', { href: '/wayback/' + timestamp + '/' + urls[urlIndex] }, timeText(timestamp)));
            }));
            popoverList.scrollTop = 0;
            popover.hidden = false;
            button.setAttribute('aria-expanded', 'true');
            placePopover(button);
        }

        // Below the day, centred on it, but inside the calendar
        function placePopover(button) {
            const rootBox = root.getBoundingClientRect();
            const box = button.getBoundingClientRect();
            const centred = box.left - rootBox.left + (box.width - popover.offsetWidth) / 2;
            popover.style.left = Math.max(0, Math.min(centred, root.clientWidth - popover.offsetWidth)) + 'px';
            popover.style.top = (box.bottom - rootBox.top + 4) + 'px';
        }

        function closePopover(returnFocus) {
            clearTimeout(hideTimer);
            if (!openDay) {
                return;
            }
            const button = dayButton(openDay);
            button?.setAttribute('aria-expanded', 'false');
            popover.hidden = true;
            openDay = null;
            pinned = false;
            if (returnFocus) {
                button?.focus();
            }
        }

        function hideSoon() {
            if (!pinned) {
                clearTimeout(hideTimer);
                hideTimer = setTimeout(() => closePopover(false), HOVER_HIDE_DELAY);
            }
        }

        // A click, a tap or Enter on a day opens its popover until it is closed, and goes to its
        // first version; again on the same day closes it.
        months.addEventListener('click', (e) => {
            const button = e.target.closest('.url-calendar-day-button');
            if (!button) {
                return;
            }
            if (pinned && openDay === button.dataset.day) {
                closePopover(false);
                return;
            }
            setTabStop(button);
            openPopover(button);
            pinned = true;
            popoverList.querySelector('a')?.focus();
        });

        // Resting the pointer on a day shows its versions, unless another day's are open until closed
        months.addEventListener('mouseover', (e) => {
            const button = e.target.closest('.url-calendar-day-button');
            if (button && !pinned) {
                openPopover(button);
            }
        });
        months.addEventListener('mouseout', (e) => {
            if (e.target.closest('.url-calendar-day-button') && !popover.contains(e.relatedTarget)) {
                hideSoon();
            }
        });
        popover.addEventListener('mouseenter', () => clearTimeout(hideTimer));
        popover.addEventListener('mouseleave', hideSoon);

        months.addEventListener('keydown', (e) => {
            const button = e.target.closest('.url-calendar-day-button');
            const index = button ? dayKeys.indexOf(button.dataset.day) : -1;
            if (index < 0) {
                return;
            }
            const next = nextDayIndex(dayKeys, index, e.key);
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
                e.preventDefault();
            }
            if (next >= 0 && next !== index) {
                closePopover(false);
                const target = dayButton(dayKeys[next]);
                setTabStop(target);
                target.focus();
            }
        });

        yearBar.addEventListener('click', (e) => {
            const button = e.target.closest('button.url-calendar-year');
            if (button) {
                selectYear(Number(button.dataset.year));
            }
        });
        yearBar.addEventListener('keydown', (e) => {
            const index = yearButtons.indexOf(e.target);
            const targets = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: yearButtons.length - 1 };
            if (index < 0 || !(e.key in targets)) {
                return;
            }
            e.preventDefault();
            const target = yearButtons[targets[e.key]];
            if (target) {
                yearButtons.forEach((button) => { button.tabIndex = button === target ? 0 : -1; });
                target.focus();
            }
        });

        closeButton.addEventListener('click', () => closePopover(true));
        root.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && openDay) {
                closePopover(pinned || popover.contains(document.activeElement));
            }
        });
        // Tabbing out of the popover closes it. A click on its scrollbar can leave no element
        // focused (relatedTarget null): that is not leaving it.
        popover.addEventListener('focusout', (e) => {
            if (e.relatedTarget && !popover.contains(e.relatedTarget) && e.relatedTarget !== dayButton(openDay)) {
                closePopover(false);
            }
        });
        document.addEventListener('click', (e) => {
            if (openDay && !popover.contains(e.target) && !e.target.closest('.url-calendar-day-button')) {
                closePopover(false);
            }
        });

        // The year chosen before, when going back to the page, or else the last year with versions
        const storedYear = history.state?.urlCalendarYear;
        selectYear(years.has(storedYear) ? storedYear : Math.max(...years.keys()));
        // The chosen year in the middle of the bars when they don't all fit; only the bars scroll
        const chosen = yearBar.querySelector('[aria-pressed="true"]');
        yearBar.scrollLeft = chosen.offsetLeft - yearBar.offsetLeft - (yearBar.clientWidth - chosen.offsetWidth) / 2;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { indexCaptures, yearBars, monthWeeks, dayLevel, timeText, addDays, nextDayIndex, createCalendar };
    }

    if (typeof window !== 'undefined') {
        // The versions only arrive once the AJAX search results section has loaded,
        // signalled by init.js with this message.
        window.addEventListener('message', (e) => {
            if (e.source !== window || !e.data || e.data.arquivo_type !== 'section-loaded' || e.data.message !== 'url-results-calendar') {
                return;
            }
            const root = document.getElementById('url-calendar');
            if (root && !root.dataset.ready) {
                root.dataset.ready = 'true';
                createCalendar(root);
            }
        });
    }
})();
