import { gsap } from '@js/lib/gsap';

/**
 * Ticker — an endless, draggable row of items.
 *
 * The original items are cloned until one full set plus the ticker's own width
 * is covered. The row is then translated modulo the width of one set, so the
 * animation loop only ever writes a transform: no DOM reordering and no layout
 * reads per frame.
 *
 * Movement is time-based, so the speed is the same on 60 Hz and 120 Hz screens.
 *
 * Options (data attributes on the root):
 *   data-ticker-direction       'left' (default) or 'right'
 *   data-ticker-speed           px per frame at 60 fps (default 0.5)
 *   data-ticker-pause-on-hover  'false' to keep moving under the mouse
 */
export default class Ticker {
    constructor($el) {
        this.$el = $el;
        this.$inner = this.$el.querySelector('.js-ticker-inner');
        this.nodes = this.$inner ? Array.from(this.$inner.children) : [];

        if (!this.nodes.length) {
            return;
        }

        this.abortController = new AbortController();
        this.dragOffset = 0;
        this.dragStartX = 0;
        this.hasDragged = false;
        this.inertia = 0.1; // Share of the remaining distance covered per 60 fps frame
        this.isDragging = false;
        this.lastTime = null;
        this.measureId = null;
        this.measuredWidth = 0;
        this.pointerId = null;
        this.position = 0;
        this.rafId = null;
        this.setWidth = 0;
        this.target = 0;
        this.tick = this.tick.bind(this);

        // Settings
        const { dataset } = this.$el;
        this.direction = dataset.tickerDirection === 'right' ? 1 : -1;
        this.isPauseOnHover = dataset.tickerPauseOnHover !== 'false';
        this.speed = parseFloat(dataset.tickerSpeed ?? '0.5') * 60; // px per second

        // Multiplies the speed: tweened to 0 on hover, held at 0 for reduced motion
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.speedFactor = this.baseSpeedFactor;

        this.initListeners();
        this.measure();
    }

    get baseSpeedFactor() {
        return this.reducedMotion.matches ? 0 : 1;
    }

    initListeners() {
        const { signal } = this.abortController;

        // Only run the loop while the ticker is on screen
        this.intersectionObserver = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
                this.start();
            } else {
                this.stop();
            }
        });
        this.intersectionObserver.observe(this.$el);

        // Re-measure when the width changes; height changes don't affect the loop
        this.resizeObserver = new ResizeObserver(([entry]) => {
            const width = Math.round(entry.contentRect.width);

            if (width !== this.measuredWidth) {
                this.scheduleMeasure();
            }
        });
        this.resizeObserver.observe(this.$el);

        // Item widths may depend on images that are still loading
        this.nodes.forEach($node => {
            $node.querySelectorAll('img').forEach($img => {
                if (!$img.complete) {
                    $img.addEventListener('load', () => this.scheduleMeasure(), { once: true, signal });
                }
            });
        });

        this.reducedMotion.addEventListener(
            'change',
            () => {
                gsap.killTweensOf(this, 'speedFactor');
                this.speedFactor = this.baseSpeedFactor;
            },
            { signal }
        );

        // Dragging
        this.$el.addEventListener('pointerdown', e => this.onDragStart(e), { signal });
        this.$el.addEventListener('pointermove', e => this.onDrag(e), { signal });
        this.$el.addEventListener('pointerup', e => this.onDragStop(e), { signal });
        this.$el.addEventListener('pointercancel', e => this.onDragStop(e), { signal });

        // Before the pointer is captured it can still slip out and be released elsewhere
        this.$el.addEventListener('pointerleave', e => !this.hasDragged && this.onDragStop(e), { signal });
        this.$el.addEventListener('dragstart', e => e.preventDefault(), { signal });

        // A drag shouldn't end in a click on a link inside the ticker
        this.$el.addEventListener(
            'click',
            e => {
                if (this.hasDragged) {
                    e.preventDefault();
                    e.stopPropagation();
                    this.hasDragged = false;
                }
            },
            { capture: true, signal }
        );

        if (this.isPauseOnHover) {
            const tweenSpeedFactor = speedFactor => {
                gsap.to(this, {
                    duration: 1,
                    ease: 'power2.out',
                    overwrite: true,
                    speedFactor,
                });
            };

            this.$el.addEventListener(
                'pointerenter',
                e => e.pointerType === 'mouse' && tweenSpeedFactor(0),
                { signal }
            );

            this.$el.addEventListener(
                'pointerleave',
                e => e.pointerType === 'mouse' && tweenSpeedFactor(this.baseSpeedFactor),
                { signal }
            );
        }
    }

    start() {
        if (this.rafId === null) {
            this.lastTime = null;
            this.rafId = requestAnimationFrame(this.tick);
        }
    }

    stop() {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
    }

    tick(time) {
        this.rafId = requestAnimationFrame(this.tick);

        // Clamped so a tab returning from the background doesn't make a jump
        const dt = this.lastTime === null ? 0 : Math.min((time - this.lastTime) / 1000, 0.1);
        this.lastTime = time;

        if (!this.isDragging) {
            this.target += this.speed * this.speedFactor * this.direction * dt;
        }

        this.position += (this.target - this.position) * (1 - Math.pow(1 - this.inertia, dt * 60));

        if (!this.setWidth) {
            return;
        }

        // Keep the numbers small: shift everything by whole sets
        const shift = Math.floor(this.position / this.setWidth) * this.setWidth;

        if (shift) {
            this.position -= shift;
            this.target -= shift;
            this.dragOffset += shift;
        }

        this.render();
    }

    render() {
        // position is within [0, setWidth), so the row sits within [-setWidth, 0)
        this.$inner.style.transform = `translate3d(${this.position - this.setWidth}px, 0, 0)`;
    }

    onDragStart(e) {
        if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) {
            return;
        }

        this.dragOffset = e.clientX - this.target;
        this.dragStartX = e.clientX;
        this.hasDragged = false;
        this.isDragging = true;
        this.pointerId = e.pointerId;
    }

    onDrag(e) {
        if (!this.isDragging || e.pointerId !== this.pointerId) {
            return;
        }

        // Only capture once it's clearly a drag, so plain clicks still reach their target
        if (!this.hasDragged && Math.abs(e.clientX - this.dragStartX) > 4) {
            this.hasDragged = true;
            this.$el.setPointerCapture(e.pointerId);
            this.$el.classList.add('is-grabbing');
        }

        this.target = e.clientX - this.dragOffset;
    }

    onDragStop(e) {
        if (!this.isDragging || e.pointerId !== this.pointerId) {
            return;
        }

        this.isDragging = false;
        this.pointerId = null;
        this.$el.classList.remove('is-grabbing');

        if (this.$el.hasPointerCapture(e.pointerId)) {
            this.$el.releasePointerCapture(e.pointerId);
        }
    }

    scheduleMeasure() {
        if (this.measureId === null) {
            this.measureId = requestAnimationFrame(() => {
                this.measureId = null;
                this.measure();
            });
        }
    }

    /**
     * Rebuilds the clones: one set to measure the width of a set (gaps and
     * margins included), then as many more as it takes to cover the ticker.
     */
    measure() {
        this.measuredWidth = Math.round(this.$el.offsetWidth);
        this.$inner.replaceChildren(...this.nodes);
        this.appendClones();

        this.setWidth = this.$inner.children[this.nodes.length].offsetLeft - this.nodes[0].offsetLeft;

        if (this.setWidth <= 0) {
            this.setWidth = 0;
            return;
        }

        const copies = Math.ceil(this.measuredWidth / this.setWidth);

        for (let i = 1; i < copies; i++) {
            this.appendClones();
        }

        this.render();
    }

    appendClones() {
        this.nodes.forEach($node => {
            const $clone = $node.cloneNode(true);

            $clone.setAttribute('aria-hidden', 'true');
            $clone.setAttribute('inert', '');
            this.$inner.append($clone);
        });
    }

    destroy() {
        if (!this.abortController) {
            return;
        }

        this.stop();
        cancelAnimationFrame(this.measureId);

        this.abortController.abort();
        this.intersectionObserver.disconnect();
        this.resizeObserver.disconnect();
        gsap.killTweensOf(this);

        this.$el.classList.remove('is-grabbing');
        this.$inner.replaceChildren(...this.nodes);
        this.$inner.style.transform = '';
    }
}
