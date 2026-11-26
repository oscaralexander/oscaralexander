/**
 * `textSplit` → `text-split`, so a binding name maps onto its `.js-` hook class.
 */
const toKebabCase = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

export default class App {
    constructor(bindings = {}) {
        this.bindings = this.normalizeBindings(bindings);
        this.selector = this.bindings.map((binding) => binding.selector).join(', ');
        this.init();
    }

    /**
     * Accepts either a bare component (`{ ticker: Ticker }`) or a config object
     * (`{ ticker: { component: Ticker, options: {}, selector: '' } }`).
     */
    normalizeBindings(bindings) {
        return Object.entries(bindings).map(([name, binding]) => {
            const { component, options = {}, selector = `.js-${toKebabCase(name)}` } =
                typeof binding === 'function' ? { component: binding } : binding;

            return { component, name, options, selector };
        });
    }

    /**
     * Elements matching a selector within $root, including $root itself.
     */
    match($root, selector) {
        const $$els = $root.querySelectorAll ? Array.from($root.querySelectorAll(selector)) : [];

        if ($root.matches?.(selector)) {
            $$els.unshift($root);
        }

        return $$els;
    }

    bind($root, binding) {
        this.match($root, binding.selector).forEach(($el) => {
            $el.__APP__ ??= {};

            if (binding.name in $el.__APP__) {
                return;
            }

            // Claim the slot before constructing, so a component that throws
            // isn’t retried on every subsequent mutation
            $el.__APP__[binding.name] = null;

            try {
                $el.__APP__[binding.name] = new binding.component($el, binding.options);
            } catch (error) {
                console.error(`[App] Could not initialize “${binding.name}”`, $el, error);
            }
        });
    }

    bindAll($root) {
        this.bindings.forEach((binding) => {
            this.bind($root, binding);
        });
    }

    /**
     * Tears down every component bound within $root, including $root itself.
     * Components opt in by exposing a destroy() method.
     */
    unbind($root) {
        if (!this.selector) {
            return;
        }

        this.match($root, this.selector).forEach(($el) => {
            if (!$el.__APP__) {
                return;
            }

            Object.entries($el.__APP__).forEach(([name, instance]) => {
                try {
                    instance?.destroy?.();
                } catch (error) {
                    console.error(`[App] Could not destroy “${name}”`, $el, error);
                }
            });

            delete $el.__APP__;
        });
    }

    init() {
        this.mutationObserver = new MutationObserver((mutations) => {
            const $$added = new Set();
            const $$removed = new Set();

            mutations.forEach((mutationRecord) => {
                mutationRecord.addedNodes.forEach(($node) => {
                    if ($node instanceof Element) {
                        $$added.add($node);
                    }
                });

                mutationRecord.removedNodes.forEach(($node) => {
                    if ($node instanceof Element) {
                        $$removed.add($node);
                    }
                });
            });

            // A moved element is reported as a removal plus an addition, so only
            // tear down what actually left the document
            $$removed.forEach(($el) => {
                if (!document.contains($el)) {
                    this.unbind($el);
                }
            });

            const $$targets = Array.from($$added).filter(($el) => document.contains($el));

            if (!$$targets.length) {
                return;
            }

            $$targets.forEach(($el) => {
                this.bindAll($el);
            });

            document.body.dispatchEvent(
                new CustomEvent('domchanged', {
                    bubbles: true,
                    detail: {
                        targets: $$targets,
                    },
                })
            );
        });

        this.mutationObserver.observe(document.documentElement, {
            childList: true,
            subtree: true,
        });

        this.bindAll(document);
    }

    destroy() {
        this.mutationObserver?.disconnect();
        this.unbind(document.documentElement);
    }
}
