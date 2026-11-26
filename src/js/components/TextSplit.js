import { gsap, SplitText, reducedMotion } from '@js/lib/gsap';

/**
 * TextSplit — a headline whose words rise into place and come into focus,
 * one after the other, as it scrolls into view.
 *
 * GSAP's SplitText does the splitting. `autoSplit` re-splits when the
 * element's width changes or when web fonts finish loading, so the words
 * always match what the reader sees.
 *
 * The entrance only plays once. After that a re-split (a resize) rebuilds the
 * words without animating, so a rotated phone never replays the headline.
 */

const BLUR = 8; // px
const RISE = 16; // px
const DURATION = 0.9;
const STAGGER = 0.05;

// autoSplit re-splits whenever the element's width changes. If a layout makes
// the width depend on the split itself (a shrink-to-fit heading, say), that
// becomes a loop — after this many splits in one second we give the heading
// back untouched rather than freeze the page.
const MAX_SPLITS_PER_SECOND = 6;

export default class TextSplit {
    constructor($el) {
        this.$el = $el;
        this.played = false;
        this.splitTimes = [];

        if (!$el.textContent.trim() || reducedMotion.matches) {
            return;
        }

        $el.classList.add('text-split');

        // Split only once the fonts are in; SplitText would re-split anyway,
        // but a first split in the fallback font can flash the wrong wrap.
        document.fonts.ready.then(() => this.split());
    }

    split() {
        this.splitText = SplitText.create(this.$el, {
            type: 'words',
            autoSplit: true,
            wordsClass: 'text-split__word',
            onSplit: (self) => this.animate(self),
        });

        // The words are now transparent: safe to show (see text-split.scss)
        this.$el.classList.add('is-text-split-ready');
    }

    /**
     * Returns the tween so SplitText can revert it before the next re-split.
     */
    animate(self) {
        const now = performance.now();
        this.splitTimes = this.splitTimes.filter((time) => now - time < 1000);
        this.splitTimes.push(now);

        if (this.splitTimes.length > MAX_SPLITS_PER_SECOND) {
            console.warn('TextSplit: re-split loop detected, reverting', this.$el);
            // Revert asynchronously: we are inside SplitText's own split call.
            setTimeout(() => self.revert());
            return null;
        }

        if (this.played) {
            return null;
        }

        return gsap.fromTo(
            self.words,
            {
                filter: `blur(${BLUR}px)`,
                opacity: 0,
                y: RISE,
            },
            {
                filter: 'blur(0px)',
                opacity: 1,
                y: 0,
                duration: DURATION,
                ease: 'power2.out',
                stagger: STAGGER,
                scrollTrigger: {
                    trigger: this.$el,
                    start: 'top 92%',
                    once: true,
                    onEnter: () => {
                        this.played = true;
                    },
                },
                // A lingering blur(0) or transform still costs a layer per word
                clearProps: 'filter,transform',
            }
        );
    }

    destroy() {
        this.splitText?.revert();
    }
}
