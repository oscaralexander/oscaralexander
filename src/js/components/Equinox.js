import { ScrollTrigger } from '@js/lib/gsap';

/**
 * Equinox — exposes an element's scroll progress through the viewport to CSS.
 *
 * While the element is in view it sets --equinox (1 → -1, 0 at the centre),
 * --equinox-abs (its absolute value) and --equinox-pos (0 → 1), and toggles
 * .is-visible / .is-visible-once. Each toggle dispatches `equinox:toggle` with
 * `detail.isVisible`. Scrolls along with the nearest .js-equinox-scroller, or
 * the window.
 *
 * Options (data attributes on the root):
 *   data-equinox-once   stop tracking after the first time it enters
 */
export default class Equinox {
    constructor($el) {
        this.$el = $el;
        this.$scroller = $el.closest('.js-equinox-scroller') ?? window;
        this.abortController = new AbortController();
        this.isInitialized = false;
        this.isOnce = 'equinoxOnce' in $el.dataset;

        this.init();
        this.initListeners();
    }

    init() {
        let horizontal = false;

        if (this.$scroller instanceof HTMLElement) {
            horizontal = this.$scroller.scrollWidth > this.$scroller.offsetWidth;
        }

        this.scrollTrigger = ScrollTrigger.create({
            horizontal,
            once: this.isOnce,
            onToggle: (self) => {
                const $el = self.trigger;
                $el.classList.toggle('is-visible', self.isActive);

                if (self.isActive) {
                    $el.classList.add('is-visible-once');
                }

                $el.dispatchEvent(
                    new CustomEvent('equinox:toggle', {
                        detail: {
                            isVisible: self.isActive,
                        },
                    })
                );
            },
            onUpdate: (self) => {
                if (self.isActive) {
                    const $el = self.trigger;
                    const equinox = self.progress * -2 + 1;

                    $el.style.setProperty('--equinox', String(equinox));
                    $el.style.setProperty('--equinox-abs', String(Math.abs(equinox)));
                    $el.style.setProperty('--equinox-pos', String(self.progress));

                    if (!this.isInitialized) {
                        $el.classList.add('is-equinox-set');
                        this.isInitialized = true;
                    }
                }
            },
            scroller: this.$scroller,
            trigger: this.$el,
        });
    }

    initListeners() {
        window.addEventListener(
            'load',
            () => {
                ScrollTrigger.refresh(true);
            },
            { signal: this.abortController.signal }
        );
    }

    destroy() {
        this.abortController.abort();
        this.scrollTrigger?.kill();
    }
}
