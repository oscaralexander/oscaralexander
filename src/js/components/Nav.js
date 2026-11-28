/**
 * Nav — the site header: hides the bar while scrolling down (past 10% of the
 * viewport) and shows it again on the way up, via .is-scrolled, and toggles the
 * mobile menu through aria-expanded on .js-nav-menu-toggle (the overlay closes it).
 */
export default class Nav {
    constructor($el) {
        this.$el = $el;
        this.$menu = this.$el.querySelector('.js-nav-menu');
        this.$menuOverlay = this.$el.querySelector('.js-nav-menu-overlay');
        this.$menuToggle = this.$el.querySelector('.js-nav-menu-toggle');

        this.abortController = new AbortController();
        this.previousScrollY = null;
        this.scrollDirection = null;

        this.initListeners();
    }

    initListeners() {
        const { signal } = this.abortController;

        const onScroll = () => {
            if (this.previousScrollY !== null) {
                this.scrollDirection = window.scrollY > this.previousScrollY ? 'down' : 'up';
            }

            this.previousScrollY = window.scrollY;

            if (this.scrollDirection === 'down') {
                if (window.scrollY >= window.innerHeight * 0.1) {
                    // Scrolling down, hide menu bar
                    this.$el.classList.add('is-scrolled');
                }
            } else {
                // Scrolling back up, show menu bar
                this.$el.classList.remove('is-scrolled');
            }
        };

        this.$menuToggle?.addEventListener(
            'click',
            () => {
                const isExpanded = this.$menuToggle.getAttribute('aria-expanded') === 'false';
                this.$menuToggle.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
            },
            { signal }
        );

        this.$menuOverlay?.addEventListener(
            'click',
            () => {
                this.$menuToggle?.setAttribute('aria-expanded', 'false');
            },
            { signal }
        );

        window.addEventListener('scroll', onScroll, { passive: true, signal });
        onScroll();
    }

    destroy() {
        this.abortController.abort();
    }
}
