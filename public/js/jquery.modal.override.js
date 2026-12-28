'use strict';

/*
 * The modals of the pages (jquery-modal) are modal dialogs, as docs/accessibility.md
 * describes: a name, the focus moved in and kept in, the rest of the page inert, Escape,
 * and the focus given back on close. The opener is the instance's `opener`, which a
 * page's script may change while the modal is open (modal-image-result.js does, as the
 * image changes). A click on the overlay closes a modal only when the press started on
 * the overlay too.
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
        const control = which === 'last' ? controls[controls.length - 1] : controls[0];
        if (control) {
            control.focus();
        } else {
            dialog.tabIndex = -1;
            dialog.focus();
        }
    };

    let titles = 0;

    const guard = (dialog, which) => $('<span tabindex="0" class="modal-focus-guard"></span>')
        .on('focus', () => focusIn(dialog, which));

    $.modal.prototype.open = function () {
        var m = this;
        this.opener = document.activeElement;
        this.block();
        this.anchor.trigger('blur');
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
            if (!title.id) {
                titles += 1;
                title.id = 'modal-dialog-title-' + titles;
            }
            dialog.setAttribute('aria-labelledby', title.id);
        } else {
            dialog.removeAttribute('aria-labelledby');
        }

        this.guards = [guard(dialog, 'last'), guard(dialog, 'first')];
        this.$blocker.prepend(this.guards[0]).append(this.guards[1]);
        if (!dialog.contains(document.activeElement)) {
            focusIn(dialog, 'first');
        }
        // Last, so that nothing can leave the page inert without a modal to close.
        this.inert = $(document.body).children().not(this.$blocker).not('[inert]').attr('inert', '');
    };

    const close = $.modal.prototype.close;
    $.modal.prototype.close = function () {
        // Before the blocker gives its children back to the body.
        this.guards?.forEach((element) => element.remove());
        close.call(this);
        this.inert?.removeAttr('inert');
        // What the modal's own script made inert in it (the image technical details).
        this.$elm.find('[inert]').removeAttr('inert');
        const opener = this.opener;
        if (!$.modal.isActive() && opener && opener !== document.body && document.contains(opener)) {
            opener.focus();
        }
    };
}
