/* =========================================================
   LUCAS — binary stream panel
   Falling 0/1/hex glyph rain. When the browser supports it,
   the whole raind renders inside a Web Worker on an
   OffscreenCanvas — zero main-thread cost — and the panel
   is just a transfer-control handle. Falls back to the
   classic main-thread raind on older browsers.
========================================================= */

(function () {
    "use strict";

    const cv = document.getElementById("binary");

    const reducedMotion =
        matchMedia("(prefers-reduced-motion: reduce)");

    const workerSupport =
        typeof Worker === "function" &&
        typeof OffscreenCanvas === "function" &&
        typeof cv.transferControlToOffscreen === "function";

    let ctx = null;
    let offscreen = null;

    function themeTrail() {
            return NXHELP.rgba(NXHELP.active().bg, 0.16);
        }

    function fallbackTheme() {
        NX.on("theme", (payload) => NXHELP.applyTheme(payload.name));
        NX.ready();
        return;
    }

    /* ---------------- Web Worker renderer ---------------- */

    if (workerSupport && !reducedMotion.matches) {

        const WORKER_SRC = `
        /* raind core — runs off the main thread */
        const CHARS = "0123456789ABCDEF" + "01" + "01234567";
        let cw = 0;
        let ch = 0;
        let fontSize = 9;
        let columns = 0;
        let cyan = "#00f5ff";
        let trail = "rgba(2, 8, 12, 0.16)";
        let glyphs = [];
        let canvas = null;
        let last = 0;

        const nextGlyph = () =>
            CHARS[Math.floor(Math.random() * CHARS.length)];

        self.onmessage = (e) => {
            const msg = e.data;

            if (msg.type === "init") {
                canvas = msg.canvas;
                cyan = msg.cyan;
                trail = msg.trail || trail;
            }

            if (msg.type === "resize") {
                cw = msg.w;
                ch = msg.h;
                canvas.width = cw;
                canvas.height = ch;
                columns = Math.max(1, Math.ceil(cw / fontSize));
                glyphs = new Array(columns).fill(0).map(() =>
                    Math.floor(Math.random() * (ch / fontSize))
                );
            }

            if (msg.type === "theme") {
                cyan = msg.cyan;
                trail = msg.trail || trail;
            }
        };

        function paint() {
            if (!canvas || !cw || !ch) return;
            const g = canvas.getContext("2d");
            if (!g) return;

            g.fillStyle = trail;
            g.fillRect(0, 0, cw, ch);
            g.font = "bold " + fontSize + "px monospace";
            g.textAlign = "center";

            for (let i = 0; i < columns; i++) {
                const x = i * fontSize + fontSize / 2;
                let y = glyphs[i] * fontSize;

                for (let s = 0; s < 3; s++) {
                    const yy = y - s * fontSize;
                    if (yy < 0) break;
                    g.fillStyle = cyan;
                    g.globalAlpha = s === 0 ? 1 : 0.22 / (s + 1);
                    g.fillText(nextGlyph(), x, yy);
                }

                g.globalAlpha = 1;

                if (y > ch + fontSize * 2 && Math.random() > 0.96) {
                    glyphs[i] = 0;
                } else {
                    glyphs[i] += 1;
                }

                if (Math.random() < 0.12) {
                    g.globalAlpha = 0.05;
                    g.fillText(
                        nextGlyph(),
                        Math.random() * cw,
                        Math.random() * ch
                    );
                    g.globalAlpha = 1;
                }
            }
        }

        function frame(t) {
            if (t - last >= 33) {
                last = t;
                paint();
            }
            self.postMessage({ type: "frame" });
            self.requestAnimationFrame(frame);
        }

        (function start() {
            self.requestAnimationFrame = (cb) =>
                setTimeout(() => cb(performance.now()), 16);
            frame(0);
        })();
        `;

        try {
            const blob = new Blob([WORKER_SRC], { type: "application/javascript" });
            const url = URL.createObjectURL(blob);

            const worker = new Worker(url);

            offscreen = cv.transferControlToOffscreen();

            const palette =
                (NXHELP && NXHELP.active && NXHELP.active().cyan) || "#00f5ff";

            worker.postMessage(
                { type: "init", canvas: offscreen, cyan: palette, trail: themeTrail() },
                [offscreen]
            );

            function sendSize() {
                const r = cv.parentElement.getBoundingClientRect();

                worker.postMessage({
                    type: "resize",
                    w: Math.max(1, Math.floor(r.width)),
                    h: Math.max(1, Math.floor(r.height))
                });
            }

            sendSize();
            addEventListener("resize", sendSize);

            if (window.ResizeObserver) {
                new ResizeObserver(sendSize).observe(cv.parentElement);
            }

            NX.on("theme", (payload) => {
                NXHELP.applyTheme(payload.name);

                worker.postMessage({
                    type: "theme",
                    cyan:
                        (NXHELP && NXHELP.active && NXHELP.active().cyan) ||
                        "#00f5ff",
                    trail: themeTrail()
                });
            });

            NX.ready();
            return;
        } catch (error) {
            offscreen = null;
        }
    }

    /* ---------------- fallback: classic main-thread raind ---------------- */

    ctx = cv && typeof cv.getContext === "function"
        ? cv.getContext("2d")
        : null;

    if (!ctx) {
        fallbackTheme();
        return;
    }

    const CHARS = "0123456789ABCDEF" + "01" + "01234567";

    let cw = 0;
    let ch = 0;
    let fontSize = 9;
    let columns = 0;
    let cyan = "#00f5ff";
    let frame = 0;
    let skip = 0;
    let glyphs = [];

    function readTheme() {
        cyan = (NXHELP && NXHELP.active && NXHELP.active().cyan) || "#00f5ff";
    }

    function resize() {
        const r = cv.parentElement.getBoundingClientRect();
        cw = cv.width = Math.max(1, Math.floor(r.width));
        ch = cv.height = Math.max(1, Math.floor(r.height));
        columns = Math.ceil(cw / fontSize);
        glyphs = new Array(columns).fill(0).map(() =>
            Math.floor(Math.random() * ch / fontSize)
        );
        paint();
    }

    function nextGlyph() {
        return CHARS[Math.floor(Math.random() * CHARS.length)];
    }

    function paint() {
        readTheme();

        frame += 1;

        ctx.fillStyle = themeTrail();
        ctx.fillRect(0, 0, cw, ch);

        ctx.font = `bold ${fontSize}px "Cascadia Mono", monospace`;
        ctx.textAlign = "center";

        for (let i = 0; i < columns; i++) {
            const x = i * fontSize + fontSize / 2;
            let y = glyphs[i] * fontSize;
            const step = 1;

            for (let s = 0; s < 3; s++) {
                const yy = y - s * fontSize;
                if (yy < 0) break;

                ctx.fillStyle = cyan;
                ctx.globalAlpha = s === 0 ? 1 : 0.22 / (s + 1);
                ctx.fillText(nextGlyph(), x, yy);

                if (yy > ch) break;
            }

            ctx.globalAlpha = 1;

            if (y > ch + fontSize * 2 && Math.random() > 0.96) {
                glyphs[i] = 0;
            } else {
                glyphs[i] += step;
            }

            if (Math.random() < 0.12) {
                const rx = Math.random() * cw;
                const ry = Math.random() * ch;
                ctx.globalAlpha = 0.05;
                ctx.fillText(nextGlyph(), rx, ry);
                ctx.globalAlpha = 1;
            }
        }
    }

    function tick() {
        if (document.hidden) return requestAnimationFrame(tick);

        if (++skip < 2) return requestAnimationFrame(tick);

        skip = 0;
        paint();
        requestAnimationFrame(tick);
    }

    resize();
    addEventListener("resize", resize);

    if (window.ResizeObserver) {
        new ResizeObserver(resize).observe(cv.parentElement);
    }

    if (reducedMotion.matches) {
        paint();
    } else {
        requestAnimationFrame(tick);
    }

    NX.on("theme", (payload) => {
        NXHELP.applyTheme(payload.name);
        readTheme();
        if (reducedMotion.matches) {
            paint();
        }
    });

    NX.ready();
})();