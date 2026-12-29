/** @jest-environment jsdom */
'use strict';

const {
    indexCaptures, yearBars, monthWeeks, dayLevel, timeText, addDays, nextDayIndex, createCalendar,
} = require('../../public/js/url-calendar');

const LABELS = {
    title: 'Versions by year',
    keyboard: 'Arrow keys move between the days with versions.',
    close: 'Close',
    version: 'version',
    versions: 'versions',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    weekdaysLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
};

describe('indexCaptures', () => {
    it('counts the versions of each year and groups their indexes by day', () => {
        const years = indexCaptures([['20050312101112', 0], ['20050312231500', 1], ['20071224080000', 0]]);

        expect([...years.keys()]).toEqual([2005, 2007]);
        expect(years.get(2005).count).toBe(2);
        expect([...years.get(2005).days]).toEqual([['20050312', [0, 1]]]);
        expect([...years.get(2007).days]).toEqual([['20071224', [2]]]);
    });
});

describe('yearBars', () => {
    it('has one bar per year from the first to the last year with versions, gaps included', () => {
        const bars = yearBars(indexCaptures([['20050101000000', 0], ['20070101000000', 0], ['20070102000000', 0]]));

        expect(bars).toEqual([
            { year: 2005, count: 1, heightPercent: 50 },
            { year: 2006, count: 0, heightPercent: 0 },
            { year: 2007, count: 2, heightPercent: 100 },
        ]);
    });

    it('is empty without versions', () => {
        expect(yearBars(new Map())).toEqual([]);
    });
});

describe('monthWeeks', () => {
    it('starts the weeks on Monday', () => {
        // 1 March 2005 was a Tuesday
        const weeks = monthWeeks(2005, 3);

        expect(weeks[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
        expect(weeks.at(-1)).toEqual([28, 29, 30, 31, null, null, null]);
    });

    it('has 29 days in February of a leap year', () => {
        expect(monthWeeks(2004, 2).flat().filter(Boolean)).toHaveLength(29);
        expect(monthWeeks(2005, 2).flat().filter(Boolean)).toHaveLength(28);
    });

    it('needs six weeks for a 31-day month that starts on a Saturday', () => {
        // 1 January 2005 was a Saturday
        expect(monthWeeks(2005, 1)).toHaveLength(6);
    });
});

describe('dayLevel', () => {
    it.each([[1, 1], [2, 2], [4, 2], [5, 3], [19, 3], [20, 4], [500, 4]])('%i versions are level %i', (count, level) => {
        expect(dayLevel(count)).toBe(level);
    });
});

describe('timeText', () => {
    it('writes the time of a timestamp', () => {
        expect(timeText('20050312101112')).toBe('10:11:12');
    });
});

describe('addDays', () => {
    it('goes across months and years', () => {
        expect(addDays('20051228', 7)).toBe('20060104');
        expect(addDays('20050301', -1)).toBe('20050228');
    });
});

describe('nextDayIndex', () => {
    const days = ['20050101', '20050103', '20050110', '20050111', '20050120'];

    it.each([
        ['ArrowRight', 1, 2],
        ['ArrowRight', 4, -1],
        ['ArrowLeft', 1, 0],
        ['ArrowLeft', 0, -1],
        // A week later is 10 January: the first day with versions on or after it
        ['ArrowDown', 1, 2],
        // A week later is 17 January
        ['ArrowDown', 2, 4],
        ['ArrowDown', 4, -1],
        // A week before 11 January is 4 January: the last day with versions on or before it
        ['ArrowUp', 3, 1],
        ['ArrowUp', 0, -1],
        ['Home', 3, 0],
        ['End', 0, 4],
        ['Enter', 0, -1],
    ])('%s from day %i goes to day %i', (key, index, expected) => {
        expect(nextDayIndex(days, index, key)).toBe(expected);
    });
});

describe('createCalendar', () => {
    function makeRoot(captures, urls = ['http://example.com/'], lang = 'en') { // NOSONAR — fixture data, not a real request
        document.documentElement.lang = lang;
        document.body.innerHTML = '<section id="url-calendar"><script type="application/json" id="url-calendar-data"></script></section>';
        document.getElementById('url-calendar-data').textContent = JSON.stringify({ urls, captures, labels: LABELS });
        const root = document.getElementById('url-calendar');
        createCalendar(root);
        return root;
    }

    const CAPTURES = [['20050312101112', 0], ['20050312231500', 1], ['20050320080000', 0], ['20071224080000', 0]];
    const URLS = ['http://example.com/', 'https://example.com/']; // NOSONAR — fixture data, not a real request

    const yearButton = (root, year) => root.querySelector(`button.url-calendar-year[data-year="${year}"]`);
    const dayButton = (root, day) => root.querySelector(`[data-day="${day}"]`);
    const popover = (root) => root.querySelector('#url-calendar-popover');
    const key = (element, name) => element.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    const hover = (element) => element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    const leave = (element, to) => element.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: to }));
    // `count` versions on each day, in 2005
    const capturesOn = (days, count = 1) => days.flatMap((day) => Array.from({ length: count },
        (_, index) => ['2005' + day + String(index % 60).padStart(2, '0') + '0000', 0]));

    beforeEach(() => {
        history.replaceState(null, '');
    });

    it('draws nothing when the data is not valid JSON', () => {
        document.body.innerHTML = '<section id="url-calendar"><script type="application/json" id="url-calendar-data">{</script></section>';
        const root = document.getElementById('url-calendar');

        createCalendar(root);

        expect(root.querySelector('.url-calendar-years')).toBeNull();
    });

    it('has a bar for each year with versions and a gap for the years between', () => {
        const root = makeRoot(CAPTURES, URLS);

        expect([...root.querySelectorAll('button.url-calendar-year')].map((button) => button.getAttribute('aria-label')))
            .toEqual(['2005: 3 versions', '2007: 1 version']);
        expect(root.querySelector('.url-calendar-year.is-empty').textContent).toBe('2006');
        expect(root.querySelector('.url-calendar-year.is-empty').getAttribute('aria-hidden')).toBe('true');
    });

    it('selects the last year with versions, the only year bar in the tab order', () => {
        const root = makeRoot(CAPTURES, URLS);

        expect(yearButton(root, 2007).getAttribute('aria-pressed')).toBe('true');
        expect(yearButton(root, 2007).tabIndex).toBe(0);
        expect(yearButton(root, 2005).getAttribute('aria-pressed')).toBe('false');
        expect(yearButton(root, 2005).tabIndex).toBe(-1);
        expect(root.querySelector('.url-calendar-year-title').textContent).toBe('2007 · 1 version');
    });

    it('draws the 12 months of the selected year, with a button for each day with versions', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();

        const tables = root.querySelectorAll('table.url-calendar-month');
        expect(tables).toHaveLength(12);
        expect(tables[2].querySelector('caption').textContent).toBe('March');
        expect(tables[2].querySelectorAll('tbody td').length % 7).toBe(0);
        expect([...root.querySelectorAll('.url-calendar-day-button')].map((button) => button.dataset.day)).toEqual(['20050312', '20050320']);
        expect(dayButton(root, '20050312').getAttribute('aria-label')).toBe('12 March 2005: 2 versions');
        expect(dayButton(root, '20050312').classList).toContain('level-2');
        expect(tables[0].querySelector('th').textContent).toBe('MonMonday');
    });

    it('keeps the selected year in the history entry, to show it again when going back', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();

        expect(history.state.urlCalendarYear).toBe(2005);
        const again = makeRoot(CAPTURES, URLS);
        expect(yearButton(again, 2005).getAttribute('aria-pressed')).toBe('true');
    });

    it('opens the versions of a day on click, as links to their replay, and goes to the first one', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();

        dayButton(root, '20050312').click();

        expect(popover(root).hidden).toBe(false);
        expect(dayButton(root, '20050312').getAttribute('aria-expanded')).toBe('true');
        expect(root.querySelector('.url-calendar-popover-title').textContent).toBe('12 March 2005 · 2 versions');
        const links = [...popover(root).querySelectorAll('a')];
        expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
            ['10:11:12', '/wayback/20050312101112/http://example.com/'], // NOSONAR — fixture data
            ['23:15:00', '/wayback/20050312231500/https://example.com/'],
        ]);
        expect(document.activeElement).toBe(links[0]);
    });

    it('writes an archived URL as text of the link address, never as markup', () => {
        const hostile = 'http://example.com/"><img src=x onerror=alert(1)>'; // NOSONAR — fixture data
        const root = makeRoot([['20050312101112', 0]], [hostile]);

        dayButton(root, '20050312').click();

        expect(popover(root).querySelector('img')).toBeNull();
        expect(popover(root).querySelector('a').getAttribute('href')).toBe('/wayback/20050312101112/' + hostile);
    });

    it('closes the versions with Escape and goes back to the day', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();
        dayButton(root, '20050312').click();

        key(document.activeElement, 'Escape');

        expect(popover(root).hidden).toBe(true);
        expect(dayButton(root, '20050312').getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(dayButton(root, '20050312'));
    });

    it('closes the versions with the close button and with a click outside', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();
        dayButton(root, '20050312').click();
        root.querySelector('.url-calendar-popover-close').click();
        expect(popover(root).hidden).toBe(true);

        dayButton(root, '20050312').click();
        root.querySelector('.url-calendar-year-title').click();
        expect(popover(root).hidden).toBe(true);
    });

    it('shows the versions while the pointer rests on a day, and keeps them once the day is clicked', () => {
        jest.useFakeTimers();
        try {
            const root = makeRoot(CAPTURES, URLS);
            yearButton(root, 2005).click();
            const day = dayButton(root, '20050312');

            day.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
            expect(popover(root).hidden).toBe(false);
            day.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
            jest.runAllTimers();
            expect(popover(root).hidden).toBe(true);

            // A tap: the browser sends mouseover, then click
            day.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
            day.click();
            day.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
            jest.runAllTimers();
            expect(popover(root).hidden).toBe(false);
        } finally {
            jest.useRealTimers();
        }
    });

    it('moves between the days with versions with the arrow keys, one tab stop at a time', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();
        const first = dayButton(root, '20050312');
        expect(first.tabIndex).toBe(0);
        first.focus();

        key(first, 'ArrowRight');

        const second = dayButton(root, '20050320');
        expect(document.activeElement).toBe(second);
        expect(second.tabIndex).toBe(0);
        expect(first.tabIndex).toBe(-1);
    });

    it('moves between the years with the arrow keys and selects one with a click', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2007).focus();

        key(yearButton(root, 2007), 'ArrowLeft');

        expect(document.activeElement).toBe(yearButton(root, 2005));
        expect(yearButton(root, 2005).tabIndex).toBe(0);
        expect(yearButton(root, 2007).getAttribute('aria-pressed')).toBe('true');
    });

    it('draws nothing when there are no versions', () => {
        const root = makeRoot([]);

        expect(root.querySelector('.url-calendar-years')).toBeNull();
        expect(root.querySelector('#url-calendar-popover')).toBeNull();
    });

    it('writes the numbers of versions in the language of the page', () => {
        const en = makeRoot(capturesOn(['0312'], 1500));
        expect(yearButton(en, 2005).getAttribute('aria-label')).toBe('2005: 1,500 versions');

        const pt = makeRoot(capturesOn(['0312'], 1500), undefined, 'pt');
        expect(yearButton(pt, 2005).getAttribute('aria-label')).toBe('2005: 1.500 versions');
        expect(dayButton(pt, '20050312').getAttribute('aria-label')).toBe('12 March 2005: 1.500 versions');
    });

    it('rings each day by its number of versions', () => {
        const root = makeRoot([...capturesOn(['0101']), ...capturesOn(['0102'], 4), ...capturesOn(['0103'], 5), ...capturesOn(['0104'], 20)]);

        expect(['20050101', '20050102', '20050103', '20050104'].map((day) => dayButton(root, day).className.match(/level-\d/)[0]))
            .toEqual(['level-1', 'level-2', 'level-3', 'level-4']);
    });

    it('starts on the last year with versions when the year kept in the history has none', () => {
        history.replaceState({ urlCalendarYear: 1999 }, '');

        const root = makeRoot(CAPTURES, URLS);

        expect(yearButton(root, 2007).getAttribute('aria-pressed')).toBe('true');
    });

    it('still draws the calendar when the history cannot be written', () => {
        const replaceState = jest.spyOn(history, 'replaceState').mockImplementation(() => {
            throw new DOMException('Blocked', 'SecurityError');
        });
        try {
            const root = makeRoot(CAPTURES, URLS);
            yearButton(root, 2005).click();

            expect(yearButton(root, 2005).getAttribute('aria-pressed')).toBe('true');
            expect(root.querySelectorAll('.url-calendar-day-button')).toHaveLength(2);
        } finally {
            replaceState.mockRestore();
        }
    });

    it('closes the versions of a day when another year is chosen', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();
        dayButton(root, '20050312').click();

        yearButton(root, 2007).click();

        expect(popover(root).hidden).toBe(true);
        expect(root.querySelector('.url-calendar-year-title').textContent).toBe('2007 · 1 version');
    });

    it('closes the versions when their day is clicked again', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();
        const day = dayButton(root, '20050312');

        day.click();
        day.click();

        expect(popover(root).hidden).toBe(true);
        expect(day.getAttribute('aria-expanded')).toBe('false');
    });

    it('closes the versions on a click in the calendar outside the days with versions', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();
        dayButton(root, '20050312').click();

        root.querySelector('span.url-calendar-day').click();

        expect(popover(root).hidden).toBe(true);
    });

    it('opens another day on click while one is open, with only the open day expanded', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();
        dayButton(root, '20050312').click();

        dayButton(root, '20050320').click();

        expect(root.querySelector('.url-calendar-popover-title').textContent).toBe('20 March 2005 · 1 version');
        expect(dayButton(root, '20050312').getAttribute('aria-expanded')).toBe('false');
        expect(dayButton(root, '20050320').getAttribute('aria-expanded')).toBe('true');
        expect(dayButton(root, '20050320').tabIndex).toBe(0);
        expect(dayButton(root, '20050312').tabIndex).toBe(-1);
    });

    describe('with the pointer', () => {
        beforeEach(() => jest.useFakeTimers());
        afterEach(() => jest.useRealTimers());

        it('follows the pointer from one day to another', () => {
            const root = makeRoot(CAPTURES, URLS);
            yearButton(root, 2005).click();

            hover(dayButton(root, '20050312'));
            leave(dayButton(root, '20050312'), dayButton(root, '20050320'));
            hover(dayButton(root, '20050320'));
            jest.runAllTimers();

            expect(popover(root).hidden).toBe(false);
            expect(root.querySelector('.url-calendar-popover-title').textContent).toBe('20 March 2005 · 1 version');
            expect(dayButton(root, '20050312').getAttribute('aria-expanded')).toBe('false');
            expect(dayButton(root, '20050320').getAttribute('aria-expanded')).toBe('true');
        });

        it('keeps the versions while the pointer moves onto them, and hides them once it leaves them', () => {
            const root = makeRoot(CAPTURES, URLS);
            yearButton(root, 2005).click();
            const day = dayButton(root, '20050312');

            hover(day);
            leave(day, popover(root).querySelector('a'));
            popover(root).dispatchEvent(new MouseEvent('mouseenter'));
            jest.runAllTimers();
            expect(popover(root).hidden).toBe(false);

            popover(root).dispatchEvent(new MouseEvent('mouseleave'));
            jest.advanceTimersByTime(299);
            expect(popover(root).hidden).toBe(false);
            jest.advanceTimersByTime(1);
            expect(popover(root).hidden).toBe(true);
        });

        it('keeps the versions in the gap between the day and them, when the pointer comes back in time', () => {
            const root = makeRoot(CAPTURES, URLS);
            yearButton(root, 2005).click();
            const day = dayButton(root, '20050312');

            hover(day);
            leave(day, document.body);
            jest.advanceTimersByTime(200);
            popover(root).dispatchEvent(new MouseEvent('mouseenter'));
            jest.runAllTimers();

            expect(popover(root).hidden).toBe(false);
        });

        it('leaves the versions opened by a click when the pointer rests on another day or leaves', () => {
            const root = makeRoot(CAPTURES, URLS);
            yearButton(root, 2005).click();
            dayButton(root, '20050312').click();

            hover(dayButton(root, '20050320'));
            leave(dayButton(root, '20050320'), document.body);
            jest.runAllTimers();

            expect(popover(root).hidden).toBe(false);
            expect(root.querySelector('.url-calendar-popover-title').textContent).toBe('12 March 2005 · 2 versions');
        });

        it('closes the versions shown by the pointer with Escape, leaving the focus where it is', () => {
            const root = makeRoot(CAPTURES, URLS);
            yearButton(root, 2005).click();
            const year = yearButton(root, 2005);
            year.focus();

            hover(dayButton(root, '20050312'));
            key(year, 'Escape');

            expect(popover(root).hidden).toBe(true);
            expect(document.activeElement).toBe(year);
        });
    });

    it('closes the versions when the focus leaves them with Tab, but not on a click that leaves nothing focused', () => {
        const root = makeRoot(CAPTURES, URLS);
        yearButton(root, 2005).click();
        dayButton(root, '20050312').click();
        const link = popover(root).querySelector('a');

        link.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
        expect(popover(root).hidden).toBe(false);
        link.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: popover(root).querySelectorAll('a')[1] }));
        expect(popover(root).hidden).toBe(false);
        link.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: dayButton(root, '20050312') }));
        expect(popover(root).hidden).toBe(false);

        link.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: yearButton(root, 2007) }));
        expect(popover(root).hidden).toBe(true);
    });

    it('moves a week up and down, and to the first and last days, with the keyboard', () => {
        // 3, 10, 11 and 24 January 2005
        const root = makeRoot(capturesOn(['0103', '0110', '0111', '0124']));
        const focused = () => document.activeElement.dataset.day;
        dayButton(root, '20050103').focus();

        key(document.activeElement, 'ArrowDown');
        expect(focused()).toBe('20050110');
        // A week after 10 January is the 17th: the next day with versions is the 24th
        key(document.activeElement, 'ArrowDown');
        expect(focused()).toBe('20050124');
        key(document.activeElement, 'ArrowUp');
        expect(focused()).toBe('20050111');
        key(document.activeElement, 'Home');
        expect(focused()).toBe('20050103');
        key(document.activeElement, 'End');
        expect(focused()).toBe('20050124');
        expect(root.querySelectorAll('.url-calendar-day-button[tabindex="0"]')).toHaveLength(1);
    });

    it('stays on the day and keeps the page scrolling when no day lies that way', () => {
        const root = makeRoot(capturesOn(['0103', '0110']));
        const last = dayButton(root, '20050110');
        last.focus();

        const handled = !key(last, 'ArrowRight');

        expect(document.activeElement).toBe(last);
        expect(handled).toBe(true);
        expect(key(last, 'PageDown')).toBe(true);
        expect(key(last, 'a')).toBe(true);
    });

    it('ignores the keys pressed in the calendar outside the days', () => {
        const root = makeRoot(CAPTURES, URLS);
        const months = root.querySelector('.url-calendar-months');

        expect(key(months, 'ArrowRight')).toBe(true);
    });

    it('moves between the years with End, Home and the arrows, without going past the ends', () => {
        const root = makeRoot([['20030101000000', 0], ['20050101000000', 0], ['20070101000000', 0]]);
        yearButton(root, 2007).focus();

        key(document.activeElement, 'ArrowRight');
        expect(document.activeElement).toBe(yearButton(root, 2007));
        key(document.activeElement, 'Home');
        expect(document.activeElement).toBe(yearButton(root, 2003));
        key(document.activeElement, 'ArrowLeft');
        expect(document.activeElement).toBe(yearButton(root, 2003));
        key(document.activeElement, 'End');
        expect(document.activeElement).toBe(yearButton(root, 2007));
        // The years without versions are gaps, not stops: 2004 and 2006 are skipped
        key(document.activeElement, 'ArrowLeft');
        expect(document.activeElement).toBe(yearButton(root, 2005));
        // Moving doesn't choose: the year stays the one chosen before
        expect(yearButton(root, 2007).getAttribute('aria-pressed')).toBe('true');
    });

    it('lets the other keys through on the years', () => {
        const root = makeRoot(CAPTURES, URLS);

        expect(key(yearButton(root, 2007), 'ArrowDown')).toBe(true);
        expect(key(yearButton(root, 2007), 'Enter')).toBe(true);
    });
});

describe('section-loaded message', () => {
    it('draws the calendar once the URL search results arrive, only once', async () => {
        document.body.innerHTML = '<section id="url-calendar"><script type="application/json" id="url-calendar-data"></script></section>';
        document.getElementById('url-calendar-data').textContent = JSON.stringify({
            urls: ['http://example.com/'], captures: [['20050312101112', 0]], labels: LABELS, // NOSONAR — fixture data
        });

        const message = { arquivo_type: 'section-loaded', message: 'url-results-calendar' };
        window.dispatchEvent(new MessageEvent('message', { data: message, source: window }));
        window.dispatchEvent(new MessageEvent('message', { data: message, source: window }));

        expect(document.querySelectorAll('.url-calendar-years')).toHaveLength(1);
    });

    it('ignores the messages from other windows', () => {
        document.body.innerHTML = '<section id="url-calendar"><script type="application/json" id="url-calendar-data">{}</script></section>';

        window.dispatchEvent(new MessageEvent('message', {
            data: { arquivo_type: 'section-loaded', message: 'url-results-calendar' }, source: null,
        }));

        expect(document.getElementById('url-calendar').dataset.ready).toBeUndefined();
    });

    it('ignores the messages of other sections', () => {
        document.body.innerHTML = '<section id="url-calendar"><script type="application/json" id="url-calendar-data">{}</script></section>';

        window.dispatchEvent(new MessageEvent('message', {
            data: { arquivo_type: 'section-loaded', message: 'url-results-list' }, source: window,
        }));

        expect(document.getElementById('url-calendar').dataset.ready).toBeUndefined();
    });
});
