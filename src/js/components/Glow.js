/**
 * Glow — the page's soft circle of light, drawn in WebGL on a fixed,
 * full-screen canvas behind all content, and following the cursor.
 *
 * At rest the glow sits exactly where the CSS layer puts it: a soft circle,
 * centred horizontally with its centre on the viewport's top edge, so the top
 * half is off-canvas and it reads as a light source just above the page. It
 * eases toward the pointer while it is in the window, and drifts back to rest
 * when it leaves.
 *
 * The faster the pointer moves, the smaller the glow gets. It contracts quickly
 * and swells back slowly, so a flick reads as the light pulling together and a
 * pause lets it breathe out again.
 *
 * The colours are not this class's business: the root animates --backdrop-fg
 * in CSS, and every frame reads whatever value it has reached. That keeps the
 * palette and its timing in the stylesheet, and the canvas in step with the
 * CSS layer it replaces.
 *
 * The CSS layer in backdrop.scss is the baseline and stays visible until this
 * class has a context and has drawn a frame — so no JavaScript, no WebGL, a
 * lost context, touch, or reduced motion all leave a correctly coloured glow.
 */

const HOME_X = 0.5;      // centred across the viewport
const HOME_Y = 0;        // centre on the top edge, clipping the glow in half

// Radius as a fraction of the viewport's longer side, so the circle is as
// generous in portrait as in landscape. Matches the CSS layer's
// max(100vw, 100vh) diameter.
const RADIUS = 0.5;

// Edge softness in CSS px, matching the CSS layer's blur(80px). A Gaussian blur
// of a hard edge falls off over roughly two standard deviations either side.
const BLUR = 80;

// Pointer speed, in viewport widths per second, at which the glow is smallest.
const SPEED_MAX = 2;
const SCALE_MIN = 0.66;
const SHRINK_EASE = 0.12;  // contracting: quick
const GROW_EASE = 0.02;    // swelling back: slow

const EASE = 0.08;       // fraction of the remaining distance per 60Hz frame
const FRAME_MS = 1000 / 60;
const RETURN_MS = 3000;  // a fixed, unhurried drift back to rest
const MAX_DPR = 2;       // 3x displays are not worth the fill cost for a blur

const FALLBACK_COLOR = '#FFDEC5';

const VERTEX_SHADER = `
attribute vec2 a_position;

void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform vec2 u_center;
uniform float u_radius;
uniform vec3 u_color;
uniform float u_blur;

void main() {
    // gl_FragCoord counts up from the bottom; flip so the uniforms can be
    // expressed in the same coordinates as the DOM.
    vec2 p = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y);

    // Distance to the circle's edge in pixels.
    float edge = length(p - u_center) - u_radius;

    float a = 1.0 - smoothstep(-2.0 * u_blur, 2.0 * u_blur, edge);

    // Ordered jitter, well under one 8-bit step, to break up banding.
    float noise = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    a = clamp(a + (noise - 0.5) / 255.0, 0.0, 1.0);

    // Premultiplied, matching the context's premultipliedAlpha default.
    gl_FragColor = vec4(u_color * a, a);
}
`;

export default class Glow {
    constructor($el) {
        this.$el = $el;
        this.$canvas = $el.querySelector('.js-glowCanvas');

        if (!this.$canvas) {
            return;
        }

        // A pointer that can hover and point precisely. Excludes touch, where
        // there is nothing to follow, and coarse pointers where the effect
        // would only ever fire on tap.
        const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

        if (!canHover.matches || reduced.matches) {
            return;
        }

        if (!this.initContext()) {
            return;
        }

        this.inside = false;
        this.pointerX = 0;
        this.pointerY = 0;
        this.lastPointerX = null;
        this.lastPointerY = null;
        this.x = null;
        this.y = null;
        this.scale = 1;
        this.frame = null;
        this.lastTime = null;
        this.returnFrom = { x: 0, y: 0 };
        this.returnStart = 0;
        this.colorValue = null;
        this.color = Glow.resolveColor('', FALLBACK_COLOR);

        this.onMove = this.onMove.bind(this);
        this.onLeave = this.onLeave.bind(this);
        this.onContextLost = this.onContextLost.bind(this);
        this.tick = this.tick.bind(this);

        this.resizeObserver = new ResizeObserver(() => {
            this.resize();
            this.render();
        });
        this.resizeObserver.observe($el);

        // The canvas sits behind the content and takes no pointer events of its
        // own, so the whole window is what it listens to.
        this.$canvas.addEventListener('webglcontextlost', this.onContextLost);
        window.addEventListener('pointermove', this.onMove, { passive: true });
        window.addEventListener('pointerout', this.onLeave);

        this.resize();
        this.updateColor();
        this.render();

        // Only now hand over from the CSS layer, so a context that failed to
        // produce a frame never leaves the page bare.
        $el.classList.add('backdrop--glowLive');

        // The colours never stop changing, so the loop always runs; the
        // browser pauses it with the tab.
        this.start();
    }

    /**
     * @returns {boolean} whether a usable context and program were created
     */
    initContext() {
        const options = {
            alpha: true,
            antialias: false,
            depth: false,
            stencil: false,
            powerPreference: 'low-power',
            premultipliedAlpha: true,
        };

        const gl = this.$canvas.getContext('webgl', options)
            || this.$canvas.getContext('experimental-webgl', options);

        if (!gl) {
            return false;
        }

        const program = Glow.createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);

        if (!program) {
            return false;
        }

        gl.useProgram(program);

        // One quad covering clip space; the shader does the rest per pixel.
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW,
        );

        const position = gl.getAttribLocation(program, 'a_position');
        gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

        this.gl = gl;
        this.uniforms = {
            resolution: gl.getUniformLocation(program, 'u_resolution'),
            center: gl.getUniformLocation(program, 'u_center'),
            radius: gl.getUniformLocation(program, 'u_radius'),
            color: gl.getUniformLocation(program, 'u_color'),
            blur: gl.getUniformLocation(program, 'u_blur'),
        };

        return true;
    }

    static createProgram(gl, vertexSource, fragmentSource) {
        const compile = (type, source) => {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);

            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                gl.deleteShader(shader);
                return null;
            }

            return shader;
        };

        const vertex = compile(gl.VERTEX_SHADER, vertexSource);
        const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);

        if (!vertex || !fragment) {
            return null;
        }

        const program = gl.createProgram();
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        gl.linkProgram(program);

        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.deleteProgram(program);
            return null;
        }

        return program;
    }

    /**
     * Resolves any CSS colour to normalised RGB by letting a 2D context do the
     * parsing, so the token can be written in whatever notation the stylesheet
     * prefers. An unparseable value leaves fillStyle untouched, so the fallback
     * survives.
     *
     * @returns {number[]} [r, g, b] in 0..1
     */
    static resolveColor(value, fallback) {
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });

        ctx.fillStyle = fallback;
        ctx.fillStyle = value;
        ctx.fillRect(0, 0, 1, 1);

        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;

        return [r / 255, g / 255, b / 255];
    }

    /**
     * Picks up wherever the CSS animation of --backdrop-fg has got to. A
     * registered colour property computes to rgb(), which is parsed directly;
     * anything else goes through resolveColor, and an unchanged value is
     * skipped.
     */
    updateColor() {
        const value = getComputedStyle(this.$el).getPropertyValue('--backdrop-fg').trim();

        if (value === this.colorValue) {
            return;
        }

        this.colorValue = value;

        const match = value.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);

        this.color = match
            ? match.slice(1, 4).map((channel) => Number(channel) / 255)
            : Glow.resolveColor(value, FALLBACK_COLOR);
    }

    onMove(event) {
        // A touch that reports through the pointer API still has no hover
        // state worth following.
        if (event.pointerType === 'touch') {
            return;
        }

        this.pointerX = event.clientX;
        this.pointerY = event.clientY;

        // Re-entering mid-drift picks up from wherever the glow has got to,
        // rather than restarting the return or jumping.
        if (!this.inside) {
            this.lastPointerX = this.pointerX;
            this.lastPointerY = this.pointerY;
        }

        this.inside = true;
    }

    onLeave(event) {
        // pointerout fires between every pair of elements; only one with
        // nowhere to go has left the window.
        if (!this.inside || event.relatedTarget) {
            return;
        }

        this.inside = false;
        this.returnFrom = { x: this.x ?? 0, y: this.y ?? 0 };
        this.returnStart = performance.now();
    }

    onContextLost(event) {
        // Nothing can be drawn until it is restored, and the last frame is
        // gone, so hand back to the CSS layer rather than showing an empty
        // canvas.
        event.preventDefault();
        this.stop();
        this.$el.classList.remove('backdrop--glowLive');
    }

    resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        const rect = this.$el.getBoundingClientRect();

        this.dpr = dpr;
        this.width = rect.width;
        this.height = rect.height;

        const width = Math.max(1, Math.round(rect.width * dpr));
        const height = Math.max(1, Math.round(rect.height * dpr));

        if (this.$canvas.width !== width || this.$canvas.height !== height) {
            this.$canvas.width = width;
            this.$canvas.height = height;
            this.gl.viewport(0, 0, width, height);
        }
    }

    start() {
        if (this.frame === null) {
            this.frame = requestAnimationFrame(this.tick);
        }
    }

    stop() {
        if (this.frame !== null) {
            cancelAnimationFrame(this.frame);
            this.frame = null;
        }

        this.lastTime = null;
    }

    /**
     * @param {number} [now] frame timestamp; rAF supplies it, tests pass it in
     */
    tick(now) {
        const time = typeof now === 'number' ? now : performance.now();

        // Clamped so a backgrounded tab returning to focus does not resolve one
        // enormous step.
        const delta = this.lastTime === null ? FRAME_MS : Math.min(time - this.lastTime, 100);
        this.lastTime = time;

        // Exponential easing, resolved against elapsed time so the weight feels
        // the same on a 60Hz and a 120Hz display.
        const ease = (amount) => 1 - Math.pow(1 - amount, delta / FRAME_MS);

        const rect = this.$el.getBoundingClientRect();
        const homeX = rect.width * HOME_X;
        const homeY = rect.height * HOME_Y;

        // Seed from rest rather than 0,0, so the first hover eases out of where
        // the glow already is instead of flying in from the corner.
        if (this.x === null) {
            this.x = homeX;
            this.y = homeY;
        }

        let speed = 0;

        if (this.inside) {
            const targetX = this.pointerX - rect.left;
            const targetY = this.pointerY - rect.top;
            const factor = ease(EASE);

            this.x += (targetX - this.x) * factor;
            this.y += (targetY - this.y) * factor;

            // Only the pointer itself counts: scrolling the page under a still
            // pointer moves neither it nor the fixed canvas.
            const distance = Math.hypot(
                this.pointerX - this.lastPointerX,
                this.pointerY - this.lastPointerY,
            );

            speed = distance / (rect.width || 1) / (delta / 1000);
            this.lastPointerX = this.pointerX;
            this.lastPointerY = this.pointerY;
        } else {
            // Returning is a fixed-duration drift rather than a decay, so it
            // takes the same unhurried three seconds however far it has to go —
            // and actually arrives, instead of approaching rest asymptotically.
            const progress = Math.min(1, (time - this.returnStart) / RETURN_MS);
            const eased = progress * progress * (3 - 2 * progress);

            this.x = this.returnFrom.x + (homeX - this.returnFrom.x) * eased;
            this.y = this.returnFrom.y + (homeY - this.returnFrom.y) * eased;
        }

        const targetScale = 1 - (1 - SCALE_MIN) * Math.min(1, speed / SPEED_MAX);
        const scaleEase = targetScale < this.scale ? SHRINK_EASE : GROW_EASE;

        this.scale += (targetScale - this.scale) * ease(scaleEase);

        this.updateColor();
        this.render();

        this.frame = requestAnimationFrame(this.tick);
    }

    render() {
        const { gl, uniforms, dpr } = this;

        if (!gl || gl.isContextLost()) {
            return;
        }

        const x = this.x === null ? this.width * HOME_X : this.x;
        const y = this.y === null ? this.height * HOME_Y : this.y;
        const scale = this.scale ?? 1;

        gl.uniform2f(uniforms.resolution, this.$canvas.width, this.$canvas.height);
        gl.uniform2f(uniforms.center, x * dpr, y * dpr);
        gl.uniform1f(uniforms.radius, Math.max(this.width, this.height) * RADIUS * scale * dpr);
        gl.uniform3fv(uniforms.color, this.color);
        gl.uniform1f(uniforms.blur, BLUR * dpr);

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    destroy() {
        this.stop();
        this.resizeObserver?.disconnect();
        this.$canvas?.removeEventListener('webglcontextlost', this.onContextLost);
        window.removeEventListener('pointermove', this.onMove);
        window.removeEventListener('pointerout', this.onLeave);
        this.$el.classList.remove('backdrop--glowLive');
    }
}
