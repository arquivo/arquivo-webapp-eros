/** @jest-environment jsdom */

'use strict';

const { loadScript } = require('./helpers/load-script.cjs');

// The modal dialogs: jquery-modal (vendor/js/jquery.modal.min.js) with
// js/jquery.modal.override.js, as views/templates/javascript_and_css_links.ejs loads them.
// jsdom lays nothing out, so a dialog has no control Tab could stop on and the focus goes
// to the dialog itself; e2e/webapp/accessibility/KeyboardTest.spec.js follows Tab in
// browsers.
const PAGE = `
<header><button id="opener">open</button></header>
<main><p>page</p></main>
<div id="modal"><h4 id="picker-title" data-dialog-title>Desde:</h4><h5>other heading</h5><input id="field"></div>
<section id="message" class="modal"><h3>Message</h3><p>text</p></section>`;

describe('jquery.modal.override.js', () => {
    let $;

    beforeAll(async () => {
        loadScript('vendor/js/jquery-1.12.4.js');
        $ = window.jQuery;
        loadScript('vendor/js/jquery.modal.min.js');
        loadScript('js/jquery.modal.override.js');
        await new Promise((resolve) => $(resolve));
    });

    beforeEach(() => {
        document.body.innerHTML = PAGE;
        document.getElementById('opener').focus();
    });

    afterEach(() => {
        while ($.modal.isActive()) $.modal.close();
        document.body.innerHTML = '';
    });

    const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
    const inert = () => [...document.body.querySelectorAll('[inert]')].map((element) => element.tagName.toLowerCase());

    it('makes the modal a dialog named by its title, and the rest of the page inert', () => {
        $('#modal').modal();

        const dialog = document.getElementById('modal');
        expect(dialog.getAttribute('role')).toBe('dialog');
        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(dialog.getAttribute('aria-labelledby')).toBe('picker-title');
        expect(inert()).toEqual(['header', 'main', 'section']);
        expect(dialog.closest('[inert]')).toBeNull();
    });

    it('names a modal without a data-dialog-title by its first heading, with an id of its own', () => {
        $('#message').modal();
        const title = document.querySelector('#message h3');
        expect(title.id).not.toBe('');
        expect(document.getElementById('message').getAttribute('aria-labelledby')).toBe(title.id);

        $('#modal').html('<h4>Another</h4>').modal();
        const other = document.querySelector('#modal h4');
        expect(other.id).not.toBe('');
        expect(other.id).not.toBe(title.id);
        expect(document.getElementById('modal').getAttribute('aria-labelledby')).toBe(other.id);
    });

    it('moves the focus into the dialog, between two guards that send it back in', () => {
        $('#modal').modal();

        const dialog = document.getElementById('modal');
        expect(dialog.contains(document.activeElement)).toBe(true);
        const [before, after] = document.querySelectorAll('.modal-focus-guard');
        expect([before.nextElementSibling, after.previousElementSibling]).toEqual([dialog, dialog]);

        document.getElementById('opener').blur();
        after.focus();
        expect(dialog.contains(document.activeElement)).toBe(true);
        before.focus();
        expect(dialog.contains(document.activeElement)).toBe(true);
    });

    it('leaves the focus where the script that opens it puts it', () => {
        $('#modal').on($.modal.OPEN, () => document.getElementById('field').focus());
        $('#modal').modal();

        expect(document.activeElement.id).toBe('field');
    });

    it('closes on Escape and gives the focus back to its opener and the page back', () => {
        $('#modal').modal();
        escape();

        expect($.modal.isActive()).toBe(false);
        expect(document.activeElement.id).toBe('opener');
        expect(inert()).toEqual([]);
        expect(document.querySelectorAll('.modal-focus-guard')).toHaveLength(0);
    });

    it('gives the focus to the opener its script sets while it is open, and clears what it made inert in it', () => {
        $('#modal').modal();
        const field = document.getElementById('field');
        field.setAttribute('inert', '');
        $.modal.getCurrent().opener = document.querySelector('main p');
        document.querySelector('main p').tabIndex = -1;
        $.modal.close();

        expect(document.activeElement).toBe(document.querySelector('main p'));
        expect(field.hasAttribute('inert')).toBe(false);
    });

    it('stays open on Escape when opened with escapeClose: false', () => {
        $('#modal').modal({ escapeClose: false });
        escape();

        expect($.modal.isActive()).toBe(true);
    });

    it('leaves alone what was inert before it opened', () => {
        document.querySelector('main').setAttribute('inert', '');
        $('#modal').modal();
        $.modal.close();

        expect(inert()).toEqual(['main']);
    });
});
