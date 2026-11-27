/**
 * Popout — opens a popover next to the button that triggers it.
 *
 * The trigger is a <button popovertarget="…">, so without this script the
 * Popover API still opens the popout (centred by the browser) and handles
 * light dismiss, Escape and the expanded state for assistive technology. This
 * places it above the trigger where it fits and below it otherwise, aligned
 * to the trigger's left edge, centre or right edge as `data-popout-align`
 * prefers (default: center), and kept inside the viewport.
 *
 * Several triggers may share one popout: clicking another trigger while it is
 * open moves it there instead of closing it.
 */

// Distance to the viewport edge the popout keeps where it can
const VIEWPORT_MARGIN = 8;

export default class Popout {
    constructor($el) {
        this.$el = $el;
        this.$popout = document.getElementById($el.getAttribute('popovertarget'));

        if (!this.$popout || typeof this.$popout.showPopover !== 'function') {
            return;
        }

        this.alignment = ['left', 'center', 'right'].includes($el.dataset.popoutAlign) ? $el.dataset.popoutAlign : 'center';
        this.abortController = new AbortController();
        this.reposition = () => this.align();

        const { signal } = this.abortController;

        $el.addEventListener('click', (event) => this.onClick(event), { signal });

        this.$popout.addEventListener(
            'toggle',
            (event) => {
                if (event.newState === 'closed') {
                    this.unfollow();
                }
            },
            { signal },
        );
    }

    onClick(event) {
        // Take over from the native popovertarget toggle, which can't position
        event.preventDefault();

        const isOpen = this.$popout.matches(':popover-open');

        if (isOpen && this.$popout.popoutTrigger === this) {
            this.$popout.hidePopover();
            return;
        }

        this.$popout.popoutTrigger?.unfollow();
        this.$popout.popoutTrigger = this;

        if (!isOpen) {
            // `source` ties the popout to its trigger (focus, accessibility);
            // browsers that don't know the option ignore it
            this.$popout.showPopover({ source: this.$el });
        }

        this.align();
        this.follow();
    }

    /**
     * The popout sits in the top layer, positioned against the viewport, so it
     * has to move along when the trigger scrolls or the viewport resizes.
     */
    follow() {
        document.addEventListener('scroll', this.reposition, { capture: true, passive: true });
        window.addEventListener('resize', this.reposition, { passive: true });
    }

    unfollow() {
        document.removeEventListener('scroll', this.reposition, { capture: true });
        window.removeEventListener('resize', this.reposition);
    }

    align() {
        const trigger = this.$el.getBoundingClientRect();
        const { width, height } = this.$popout.getBoundingClientRect();
        const offset = parseFloat(getComputedStyle(this.$popout).getPropertyValue('--popout-offset')) || 0;

        // Above where it fits, else below where it fits, else where most room is
        const spaceAbove = trigger.top - offset - VIEWPORT_MARGIN;
        const spaceBelow = window.innerHeight - trigger.bottom - offset - VIEWPORT_MARGIN;
        const isAbove = spaceAbove >= height || (spaceBelow < height && spaceAbove > spaceBelow);

        const preferredLeft = {
            left: trigger.left,
            center: trigger.left + (trigger.width - width) / 2,
            right: trigger.right - width,
        }[this.alignment];
        const maxLeft = window.innerWidth - width - VIEWPORT_MARGIN;
        const left = Math.max(VIEWPORT_MARGIN, Math.min(preferredLeft, maxLeft));

        this.$popout.classList.toggle('is-above', isAbove);
        this.$popout.classList.toggle('is-below', !isAbove);
        this.$popout.style.left = `${Math.round(left)}px`;
        this.$popout.style.top = `${Math.round(isAbove ? trigger.top - offset - height : trigger.bottom + offset)}px`;
    }

    destroy() {
        this.abortController?.abort();
        this.unfollow();

        if (this.$popout?.popoutTrigger === this) {
            delete this.$popout.popoutTrigger;
        }
    }
}
