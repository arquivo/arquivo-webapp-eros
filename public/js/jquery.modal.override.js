'use strict';

/*
 * The modals of the pages (jquery-modal: the date picker, the image details, and the
 * ArchivePageNow and narrative messages) are modal dialogs (docs/accessibility.md):
 * - the modal has role="dialog", aria-modal="true" and the name of its title: the
 *   element with data-dialog-title in it, or else its first heading;
 * - opening it moves the focus into it, to its first control, unless the script that
 *   opens it has already put the focus in it;
 * - while it is open the rest of the page is inert, and Tab and Shift+Tab go round its
 *   controls: a focusable guard before and after it sends the focus on to its last or
 *   first control;
 * - Escape closes it, unless it is opened with escapeClose: false, and closing it gives
 *   the focus back to what had it before it opened;
 * - a click on the overlay closes it only when the press started on the overlay too.
 */
if ($ && $.modal) {
    const CONTROLS = 'a[href], button, input, select, textarea, [tabindex]';

    // The controls in element that Tab stops on, in document order.
    const tabbable = (element) => [...element.querySelectorAll(CONTROLS)].filter((control) =>
        control.tabIndex >= 0 && !control.disabled && control.type !== 'hidden'
        && !control.closest('[inert]') && control.getClientRects().length > 0
        && getComputedStyle(control).visibility === 'visible');

    // Focuses the first or last control of the dialog, or the dialog when it has none.
    const focusIn = (dialog, which) => {
        const controls = tabbable(dialog);
        const control = which === 'last' ? controls.at(-1) : controls[0];
        if (control) {
            control.focus();
        } else {
            dialog.tabIndex = -1;
            dialog.focus();
        }
    };

    const guard = (dialog, which) => $('<span tabindex="0" class="modal-focus-guard"></span>')
        .on('focus', () => focusIn(dialog, which));

    $.modal.prototype.open = function () {
        var m = this;
        this.opener = document.activeElement;
        this.block();
        this.anchor.blur();
        if (this.options.doFade) {
            setTimeout(function () {
                m.show();
            }, this.options.fadeDuration * this.options.fadeDelay);
        } else {
            this.show();
        }
        $(document).off('keydown.modal').on('keydown.modal', function (event) {
            var current = $.modal.getCurrent();
            if (event.which === 27 && current.options.escapeClose) current.close();
        });
        if (this.options.clickClose) {
            if (!this.$blocker.properties) {
                this.$blocker.properties = {};
            }
            this.$blocker.properties.mousedown = false;
            this.$blocker.off('mousedown').on('mousedown', function (e) {
                if (e.target === this){
                    m.$blocker.properties.mousedown = true;
                }
            });
            this.$blocker.off('mouseup').on('mouseup', function (e) {
                if (e.target === this && m.$blocker.properties.mousedown) {
                    $.modal.close();
                } else {
                    m.$blocker.properties.mousedown = false;
                }

            });
        }

    }

    const show = $.modal.prototype.show;
    $.modal.prototype.show = function () {
        show.call(this);
        const dialog = this.$elm[0];
        const title = dialog.querySelector('[data-dialog-title]') || dialog.querySelector('h1, h2, h3, h4, h5, h6');
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        if (title) {
            title.id ||= 'modal-dialog-title';
            dialog.setAttribute('aria-labelledby', title.id);
        } else {
            dialog.removeAttribute('aria-labelledby');
        }

        this.guards = [guard(dialog, 'last'), guard(dialog, 'first')];
        this.$blocker.prepend(this.guards[0]).append(this.guards[1]);
        this.inert = $(document.body).children().not(this.$blocker).not('[inert]').attr('inert', '');

        if (!dialog.contains(document.activeElement)) {
            focusIn(dialog, 'first');
        }
    };

    const close = $.modal.prototype.close;
    $.modal.prototype.close = function () {
        // Before the blocker gives its children back to the body.
        this.guards?.forEach((element) => element.remove());
        close.call(this);
        this.inert?.removeAttr('inert');
        const opener = this.opener;
        if (!$.modal.isActive() && opener && opener !== document.body && document.contains(opener)) {
            opener.focus();
        }
    };
}
