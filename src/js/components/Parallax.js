/**
 * Parallax — fallback for browsers without scroll-driven animations.
 *
 * Where `animation-timeline` is supported the CSS does all of this on the
 * compositor (see about.scss), and this does nothing: a scroll listener runs
 * on the main thread and always trails the scroll by a frame, which shows as
 * judder. Elsewhere it follows the same timeline: from the moment the parent
 * enters at the bottom of the viewport until it leaves at the top, the element
 * shifts from --parallax-shift of its own height up to as far down. The offset
 * is written as --parallax-y; with reduced motion it stays at 0.
 */
export default class Parallax {
    constructor($el) {
        if (CSS.supports('animation-timeline: view()')) {
            return;
        }

        this.$el = $el;
        this.$ref = $el.parentElement;
        this.abortController = new AbortController();
        this.isVisible = false;
        this.rafId = null;
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

        const { signal } = this.abortController;
        const schedule = () => this.schedule();

        // Only follow the scroll while the element is near the viewport
        this.intersectionObserver = new IntersectionObserver(
            ([entry]) => {
                this.isVisible = entry.isIntersecting;

                if (this.isVisible) {
                    this.schedule();
                }
            },
            { rootMargin: '50% 0px' }
        );
        this.intersectionObserver.observe(this.$ref);

        window.addEventListener('scroll', schedule, { passive: true, signal });
        window.addEventListener('resize', schedule, { passive: true, signal });
        this.reducedMotion.addEventListener('change', schedule, { signal });
    }

    schedule() {
        if (this.isVisible && this.rafId === null) {
            this.rafId = requestAnimationFrame(() => {
                this.rafId = null;
                this.update();
            });
        }
    }

    update() {
        if (this.reducedMotion.matches) {
            this.$el.style.removeProperty('--parallax-y');
            return;
        }

        const shift = parseFloat(getComputedStyle(this.$el).getPropertyValue('--parallax-shift')) || 0;
        const rect = this.$ref.getBoundingClientRect();
        const progress = Math.min(Math.max((window.innerHeight - rect.top) / (window.innerHeight + rect.height), 0), 1);
        const offset = (progress * 2 - 1) * shift * this.$el.offsetHeight;

        this.$el.style.setProperty('--parallax-y', `${offset.toFixed(2)}px`);
    }

    destroy() {
        if (!this.abortController) {
            return;
        }

        cancelAnimationFrame(this.rafId);
        this.abortController.abort();
        this.intersectionObserver.disconnect();
        this.$el.style.removeProperty('--parallax-y');
    }
}
