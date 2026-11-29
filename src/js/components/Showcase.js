/**
 * Showcase — keeps the tilted ticker plane evenly spaced within its section.
 *
 * A 3D transform changes how the stage looks, not the room it takes up: the
 * layout box keeps its untransformed height, and with perspective the far
 * (top) edge recedes more than the near edge comes forward. So the padding
 * above and below the visible plane ends up uneven. This measures the drawn
 * bounds against the layout box and pulls the difference back in with
 * negative margins, so the section's own padding is what shows on both sides.
 *
 * The perspective lives in the stage's own transform (see showcase.scss), so
 * moving the stage with margins doesn't change how it's projected.
 */
export default class Showcase {
    constructor($el) {
        this.$el = $el;
        this.$stage = $el.querySelector('.js-showcase-stage');
        this.width = 0;

        if (!this.$stage) {
            return;
        }

        // Only width changes the stage's height; our own margins change the
        // section's height, which must not trigger another measurement
        this.resizeObserver = new ResizeObserver(([entry]) => {
            const width = Math.round(entry.contentRect.width);

            if (width !== this.width) {
                this.width = width;
                this.update();
            }
        });
        this.resizeObserver.observe(this.$el);
    }

    update() {
        const $stage = this.$stage;
        $stage.style.marginBlock = '';

        const height = $stage.offsetHeight;
        const drawn = $stage.getBoundingClientRect();
        const layoutTop =
            this.$el.getBoundingClientRect().top + this.$el.clientTop + parseFloat(getComputedStyle(this.$el).paddingTop);

        const gapTop = drawn.top - layoutTop;
        const gapBottom = layoutTop + height - drawn.bottom;

        $stage.style.marginTop = `${-gapTop}px`;
        $stage.style.marginBottom = `${-gapBottom}px`;
    }

    destroy() {
        this.resizeObserver?.disconnect();

        if (this.$stage) {
            this.$stage.style.marginBlock = '';
        }
    }
}
