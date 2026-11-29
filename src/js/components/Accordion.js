import { reducedMotion } from '@js/lib/gsap';

/**
 * Accordion — animates native <details> items and keeps one open at a time.
 *
 * The markup works without this: <details> opens and closes on its own, with
 * the right keyboard and screen-reader behaviour. This only adds the height
 * transition (via the Web Animations API, so it works everywhere and needs no
 * CSS support for animating to `auto`) and closes the siblings.
 *
 * With `data-accordion-media` on the root, it is only an accordion while that
 * media query matches. Outside it every item is open and its summary inert, so
 * the CSS can lay the items out as plain content.
 */

const DURATION = 400;
const EASING = 'cubic-bezier(.2, .8, .2, 1)';

export default class Accordion {
    constructor($el) {
        this.$$items = Array.from($el.querySelectorAll('.js-accordion-item'));
        this.$$initiallyOpen = this.$$items.filter(($item) => $item.open);
        this.abortController = new AbortController();
        this.media = $el.dataset.accordionMedia ? window.matchMedia($el.dataset.accordionMedia) : null;

        const { signal } = this.abortController;

        this.$$items.forEach(($item) => {
            this.summary($item)?.addEventListener(
                'click',
                (event) => {
                    event.preventDefault();

                    if (this.isActive()) {
                        this.toggle($item);
                    }
                },
                { signal }
            );
        });

        if (this.media) {
            this.media.addEventListener('change', () => this.update(), { signal });
            this.update();
        }
    }

    isActive() {
        return !this.media || this.media.matches;
    }

    /**
     * Accordion inside the media query, everything open outside it.
     */
    update() {
        const isActive = this.isActive();

        this.$$items.forEach(($item) => {
            this.content($item)
                .getAnimations()
                .forEach((animation) => animation.cancel());
            delete $item.dataset.closing;
            $item.open = isActive ? this.$$initiallyOpen.includes($item) : true;

            if (isActive) {
                this.summary($item)?.removeAttribute('tabindex');
            } else {
                this.summary($item)?.setAttribute('tabindex', '-1');
            }
        });
    }

    toggle($item) {
        if ($item.open && !('closing' in $item.dataset)) {
            this.close($item);
            return;
        }

        this.$$items.forEach(($other) => {
            if ($other !== $item && $other.open) {
                this.close($other);
            }
        });

        this.open($item);
    }

    summary($item) {
        return $item.querySelector('summary');
    }

    content($item) {
        return $item.querySelector('.js-accordion-item-content');
    }

    open($item) {
        const $content = this.content($item);

        delete $item.dataset.closing;
        $content.getAnimations().forEach((animation) => animation.cancel());
        $item.open = true;

        if (reducedMotion.matches) {
            return;
        }

        const height = $content.scrollHeight;

        $content.animate(
            [
                { height: '0px', opacity: 0 },
                { height: `${height}px`, opacity: 1 },
            ],
            { duration: DURATION, easing: EASING }
        );
    }

    close($item) {
        const $content = this.content($item);

        $content.getAnimations().forEach((animation) => animation.cancel());

        if (reducedMotion.matches) {
            $item.open = false;
            return;
        }

        $item.dataset.closing = '';

        const animation = $content.animate(
            [
                { height: `${$content.scrollHeight}px`, opacity: 1 },
                { height: '0px', opacity: 0 },
            ],
            { duration: DURATION, easing: EASING }
        );

        animation.onfinish = () => {
            // Only close if a re-open did not cancel this animation meanwhile.
            if ('closing' in $item.dataset) {
                delete $item.dataset.closing;
                $item.open = false;
            }
        };
    }

    destroy() {
        this.abortController.abort();

        this.$$items.forEach(($item) => {
            this.content($item)
                .getAnimations()
                .forEach((animation) => animation.cancel());
            delete $item.dataset.closing;
            this.summary($item)?.removeAttribute('tabindex');
        });
    }
}
