/*
 * Client-side false color for the Cinemate web GUI.
 *
 * The MJPEG <img> stays as the source. When a mode is selected, each frame is
 * uploaded to a WebGL texture and drawn through a fragment shader onto a canvas
 * that sits exactly on top of the image. With "Off" selected nothing runs.
 * All of this happens in the viewer's browser; the camera does no extra work.
 *
 * Needs: <img id="stream" crossorigin="anonymous">, <canvas id="fc-canvas">,
 * <select id="false-color-select">, <div id="fc-legend">, and the stream sent
 * with "Access-Control-Allow-Origin" (patched into cinepi-raw's MJPEG server).
 *
 * Levels are measured on the 8-bit preview image, not on the raw sensor data,
 * so "clipped" here means clipped in the preview.
 */
(function () {
    'use strict';

    const img = document.getElementById('stream');
    const canvas = document.getElementById('fc-canvas');
    const select = document.getElementById('false-color-select');
    const legend = document.getElementById('fc-legend');
    if (!img || !canvas || !select) { return; }

    const STORE_KEY = 'cinemate.falseColor';
    const FRAME_INTERVAL_MS = 1000 / 30;

    const VERTEX = `
        attribute vec2 a_pos;
        varying vec2 v_uv;
        void main() {
            v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
            gl_Position = vec4(a_pos, 0.0, 1.0);
        }`;

    const HEAD = `
        precision mediump float;
        varying vec2 v_uv;
        uniform sampler2D u_image;
        uniform vec2 u_texel;
        uniform float u_time;
        float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    `;

    // name -> { label, legend: [[css color, text], ...], frag }
    const MODES = {
        zones: {
            label: 'Exposure zones',
            legend: [
                ['#7300a0', '0-2% crushed'], ['#0033e6', '2-10%'], ['#3390e6', '10-20%'],
                ['#1fbf33', '38-42% mid grey'], ['#ff8ca6', '52-56% skin'],
                ['#f2e61a', '85-95%'], ['#ff8000', '95-99%'], ['#ff0000', '99%+ clipped'],
            ],
            frag: HEAD + `
                void main() {
                    vec3 c = texture2D(u_image, v_uv).rgb;
                    float y = luma(c);
                    vec3 o = vec3(y);
                    if (y < 0.02) o = vec3(0.45, 0.0, 0.63);
                    else if (y < 0.10) o = vec3(0.0, 0.2, 0.9);
                    else if (y < 0.20) o = vec3(0.2, 0.565, 0.9);
                    else if (y >= 0.38 && y < 0.42) o = vec3(0.12, 0.75, 0.2);
                    else if (y >= 0.52 && y < 0.56) o = vec3(1.0, 0.55, 0.65);
                    else if (y >= 0.99) o = vec3(1.0, 0.0, 0.0);
                    else if (y >= 0.95) o = vec3(1.0, 0.5, 0.0);
                    else if (y >= 0.85) o = vec3(0.95, 0.9, 0.1);
                    gl_FragColor = vec4(o, 1.0);
                }`,
        },
        clipping: {
            label: 'Clipping only',
            legend: [['#0033e6', 'crushed (2% or less)'], ['#ff0000', 'clipped (any channel 99%+)']],
            frag: HEAD + `
                void main() {
                    vec3 c = texture2D(u_image, v_uv).rgb;
                    float y = luma(c);
                    if (max(c.r, max(c.g, c.b)) >= 0.99) c = vec3(1.0, 0.0, 0.0);
                    else if (y <= 0.02) c = vec3(0.0, 0.2, 0.9);
                    gl_FragColor = vec4(c, 1.0);
                }`,
        },
        zebra: {
            label: 'Zebras (95%+)',
            legend: [['#000000', 'moving stripes: 95% and above']],
            frag: HEAD + `
                void main() {
                    vec3 c = texture2D(u_image, v_uv).rgb;
                    if (luma(c) >= 0.95) {
                        float s = mod((gl_FragCoord.x + gl_FragCoord.y) * 0.125 + u_time * 4.0, 2.0);
                        if (s < 1.0) c = vec3(0.0);
                    }
                    gl_FragColor = vec4(c, 1.0);
                }`,
        },
        heatmap: {
            label: 'Heat map',
            legend: [['#0000ff', 'dark'], ['#00ffff', '25%'], ['#00ff00', '50%'], ['#ffff00', '75%'], ['#ff0000', 'bright']],
            frag: HEAD + `
                void main() {
                    float y = luma(texture2D(u_image, v_uv).rgb);
                    vec3 o = clamp(vec3(4.0 * y - 2.0, 2.0 - abs(4.0 * y - 2.0), 2.0 - 4.0 * y), 0.0, 1.0);
                    gl_FragColor = vec4(o, 1.0);
                }`,
        },
        peaking: {
            label: 'Focus peaking',
            legend: [['#ff2020', 'sharp edges']],
            frag: HEAD + `
                float l(vec2 d) { return luma(texture2D(u_image, v_uv + d * u_texel).rgb); }
                void main() {
                    vec3 c = texture2D(u_image, v_uv).rgb;
                    float gx = l(vec2(1.0, 0.0)) - l(vec2(-1.0, 0.0));
                    float gy = l(vec2(0.0, 1.0)) - l(vec2(0.0, -1.0));
                    float edge = sqrt(gx * gx + gy * gy);
                    vec3 o = mix(vec3(luma(c)), c, 0.35);
                    if (edge > 0.12) o = vec3(1.0, 0.12, 0.12);
                    gl_FragColor = vec4(o, 1.0);
                }`,
        },
        skin: {
            label: 'Skin tone',
            legend: [['#ff00ff', 'skin-tone hues'], ['#808080', 'everything else']],
            frag: HEAD + `
                vec3 rgb2hsv(vec3 c) {
                    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
                    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
                    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
                    float d = q.x - min(q.w, q.y);
                    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1.0e-6)), d / (q.x + 1.0e-6), q.x);
                }
                void main() {
                    vec3 c = texture2D(u_image, v_uv).rgb;
                    vec3 hsv = rgb2hsv(c);
                    vec3 o = vec3(luma(c));
                    if (hsv.x <= 0.14 && hsv.y > 0.2 && hsv.z > 0.2) o = vec3(1.0, 0.0, 1.0);
                    gl_FragColor = vec4(o, 1.0);
                }`,
        },
    };

    // ---- menu ----------------------------------------------------------
    select.innerHTML = '';
    select.appendChild(new Option('Off', 'none'));
    Object.keys(MODES).forEach((key) => select.appendChild(new Option(MODES[key].label, key)));

    let gl = null;
    let programs = {};
    let texture = null;
    let mode = 'none';
    let rafId = 0;
    let lastDraw = 0;
    const startTime = performance.now();

    function status(text) {
        if (!legend) { return; }
        legend.textContent = text;
        legend.style.display = text ? 'flex' : 'none';
    }

    function showLegend(entries) {
        if (!legend) { return; }
        legend.innerHTML = '';
        entries.forEach(([color, text]) => {
            const item = document.createElement('span');
            const swatch = document.createElement('i');
            swatch.style.borderColor = color;   // not background: the page repaints every element's background
            item.appendChild(swatch);
            item.appendChild(document.createTextNode(text));
            legend.appendChild(item);
        });
        legend.style.display = entries.length ? 'flex' : 'none';
    }

    function compile(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error('false color shader:', gl.getShaderInfoLog(shader));
            return null;
        }
        return shader;
    }

    function buildProgram(frag) {
        const vs = compile(gl.VERTEX_SHADER, VERTEX);
        const fs = compile(gl.FRAGMENT_SHADER, frag);
        if (!vs || !fs) { return null; }
        const program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.bindAttribLocation(program, 0, 'a_pos');
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.error('false color program:', gl.getProgramInfoLog(program));
            return null;
        }
        return {
            program,
            texel: gl.getUniformLocation(program, 'u_texel'),
            time: gl.getUniformLocation(program, 'u_time'),
            image: gl.getUniformLocation(program, 'u_image'),
        };
    }

    function initGL() {
        if (gl) { return true; }
        gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: false });
        if (!gl) { return false; }
        const quad = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; programs = {}; });
        return true;
    }

    function stop(message) {
        mode = 'none';
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        canvas.style.display = 'none';
        status(message || '');
    }

    function draw(now) {
        rafId = requestAnimationFrame(draw);
        if (now - lastDraw < FRAME_INTERVAL_MS) { return; }
        lastDraw = now;
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h || !gl) { return; }   // stream not delivering yet (or reloading)
        const p = programs[mode];
        if (!p) { return; }
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        try {
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        } catch (err) {
            // SecurityError: the stream was served without the cross-origin header.
            console.error('false color:', err);
            select.value = 'none';
            stop('False color unavailable: the stream does not allow pixel access (cinepi-raw needs the cross-origin header patch).');
            return;
        }
        gl.viewport(0, 0, w, h);
        gl.useProgram(p.program);
        gl.uniform1i(p.image, 0);
        gl.uniform2f(p.texel, 1 / w, 1 / h);
        gl.uniform1f(p.time, (now - startTime) / 1000);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function setMode(next) {
        if (next === 'none' || !MODES[next]) { stop(''); return; }
        if (!initGL()) { select.value = 'none'; stop('False color unavailable: this browser has no WebGL.'); return; }
        if (!programs[next]) { programs[next] = buildProgram(MODES[next].frag); }
        if (!programs[next]) { select.value = 'none'; stop('False color unavailable: shader failed to compile.'); return; }
        mode = next;
        canvas.style.display = 'block';
        showLegend(MODES[next].legend);
        if (!rafId) { rafId = requestAnimationFrame(draw); }
    }

    select.addEventListener('change', function () {
        try { localStorage.setItem(STORE_KEY, this.value); } catch (e) { /* private mode */ }
        setMode(this.value);
    });

    // If the stream cannot be loaded with cross-origin access at all (old cinepi-raw),
    // fall back to a plain image so the preview still works, and disable the menu.
    let corsFallbackDone = false;
    img.addEventListener('error', function () {
        if (corsFallbackDone || !img.crossOrigin || img.naturalWidth) { return; }
        // A stream that is simply down (camera restarting) also fires "error". Only fall back
        // when the server answers a plain request but refuses a cross-origin one.
        const url = img.src.split('?')[0];
        const probe = (fetchMode) => {
            const ctl = new AbortController();
            return fetch(url, { mode: fetchMode, cache: 'no-store', signal: ctl.signal })
                .then(() => { ctl.abort(); return true; }, () => false);
        };
        // Checked in sequence and twice, so a stream that drops between two probes is not misread.
        const refused = () => probe('cors').then((corsOk) => (corsOk ? false : probe('no-cors')));
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        refused()
            .then((first) => (first ? wait(1500).then(refused) : false))
            .then((second) => (second ? probe('cors').then((corsOk) => !corsOk) : false))
            .then((noCors) => {
                if (!noCors || corsFallbackDone) { return; }
                corsFallbackDone = true;
                const src = img.src;
                img.removeAttribute('crossorigin');
                img.src = src;
                select.value = 'none';
                select.disabled = true;
                stop('');
            });
    });

    let saved = 'none';
    try { saved = localStorage.getItem(STORE_KEY) || 'none'; } catch (e) { /* ignore */ }
    // A link such as http://cinepi.local:5000/?fc=zones opens straight into a mode.
    const fromUrl = new URLSearchParams(location.search).get('fc');
    if (fromUrl && (fromUrl === 'none' || MODES[fromUrl])) { saved = fromUrl; }
    if (MODES[saved]) { select.value = saved; setMode(saved); }
})();
