/* =========================================================
   LUCAS — real Earth engine v3 (GPU-composited)
   The whole rotating view (land, borders, graticule, cities)
   is rendered ONCE per scale into an oversized base layer.
   Every animation frame is then just a GPU image blit rotated
   about the globe center — no per-frame D3 geoPath, and the
   main thread nearly idles. Static shell + starfield are also
   prerendered. Adaptive frame budget; DPR capped at 1.75.
========================================================= */

(function () {
    "use strict";

    const canvas = document.getElementById("globe");

    if (!canvas || typeof d3 === "undefined" || !d3.geoOrthographic) {
        console.warn("[ LUCAS ] Globe engine unavailable (d3 missing).");
        return;
    }

    const ctx = canvas.getContext("2d", {
        alpha: true,
        desynchronized: true
    });

    const reducedMotion =
        matchMedia("(prefers-reduced-motion: reduce)");

    const posLabel = document.getElementById("globePos");

    const RAD = Math.PI / 180;

    let globeWidth = 0;
    let globeHeight = 0;
    let globeDpr = 1;

    let projection;      // used for readouts + coordinates only
    let baseLayer = null; // oversized rotating layer (bitmap)

    let worldLand = null;
    let worldMesh = null;

    let starsCanvas = null;
    let shellCanvas = null;

    let earthRotationEnabled = true;
    let earthAngle = 0;

    let dragging = false;
    let lastPointerX = 0;
    let lastFrame = 0;
    let frameBudget = 33;

    const NX_HELP = window.NXHELP;

    function activeColor() {
        const cyan = getComputedStyle(document.documentElement)
            .getPropertyValue("--cyan").trim();
        const fallback =
            NX_HELP && NX_HELP.PALETTES && NX_HELP.PALETTES[0]
                ? NX_HELP.PALETTES[0].cyan
                : "#00a4b3";
        return cyan || fallback;
    }

    /* theme-derived shades for ocean / land / specular */
    function themeShades() {
        let t = null;

        if (NX_HELP && NX_HELP.active) t = NX_HELP.active();

        const mix = NXHELP && NXHELP.mix ? NXHELP.mix : null;
        const rgba = NXHELP && NXHELP.rgba ? NXHELP.rgba : null;

        return {
            oceanTop: t && mix ? mix(t.bg, t.cyan, .42) : "#123b46",
            oceanMid: t && mix ? mix(t.bg, t.cyan, .2) : "#08242d",
            oceanDeep: t && mix ? mix(t.bg, t.cyan, .1) : "#04131a",
            oceanEdge: t ? t.bg : "#02080c",
            land: t && mix ? mix(t.bg, t.cyan, .3) : "#0b313b",
            specular: t && rgba ? rgba(t.bright, .08) : "#ffffff14",
            specularNone: t && rgba ? rgba(t.bright, 0) : "#ffffff00"
        };
    }

    projection =
        d3.geoOrthographic()
            .precision(.2)
            .clipAngle(90);

    /* major uplink cities — real coordinates */
    const CITIES = [
        [40.71, -74.01], [34.05, -118.24], [19.43, -99.13],
        [-12.05, -77.04], [-33.45, -70.67], [-23.55, -46.63],
        [51.51, -0.13], [48.86, 2.35], [52.52, 13.40],
        [6.52, 3.38], [30.04, 31.24], [-1.29, 36.82],
        [-33.92, 18.42], [55.76, 37.62], [41.01, 28.98],
        [25.20, 55.27], [24.86, 67.01], [19.08, 72.88],
        [28.61, 77.21], [13.76, 100.50], [1.35, 103.82],
        [22.32, 114.17], [31.23, 121.47], [39.90, 116.40],
        [35.68, 139.69], [22.57, 88.36], [23.81, 90.41],
        [-33.87, 151.21]
    ];

    /* ---------- load real world map (50m) ---------- */

    async function loadWorld() {
        try {
            const response = await fetch(
                "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json"
            );

            if (!response.ok) {
                throw new Error("World map download failed");
            }

            const topology = await response.json();

            worldLand =
                topojson.feature(
                    topology,
                    topology.objects.countries
                );

            worldMesh =
                topojson.mesh(
                    topology,
                    topology.objects.countries,
                    (a, b) => a !== b
                );

            buildBaseLayer();
        } catch (error) {
            console.error(error);
        }
    }

    /* ---------- offscreen helpers ---------- */

    function makeLayer(size) {
        const layer = document.createElement("canvas");

        layer.width = Math.round(size * globeDpr);
        layer.height = Math.round(size * globeDpr);

        const layerCtx = layer.getContext("2d");
        layerCtx.setTransform(
            globeDpr, 0, 0, globeDpr, 0, 0
        );

        return { layer, layerCtx };
    }

    /* ---------- starfield (prerendered, static) ---------- */

    function buildStars() {
        const { layer, layerCtx: s } = makeLayer(globeWidth);
        s.clearRect(0, 0, globeWidth, globeHeight);

        const count =
            Math.round((globeWidth * globeHeight) / 4200);

        for (let i = 0; i < count; i++) {
            s.globalAlpha = Math.random() * .55 + .15;
            s.fillStyle = "#ffffff";
            s.beginPath();
            s.arc(
                Math.random() * globeWidth,
                Math.random() * globeHeight,
                Math.random() * .9 + .25,
                0,
                Math.PI * 2
            );
            s.fill();
        }

        s.globalAlpha = 1;
        starsCanvas = layer;
    }

    /* ---------- static shell (ocean/limb/highlight) ---------- */

    function drawShell() {
        const { layer, layerCtx: s } = makeLayer(globeWidth);
        s.clearRect(0, 0, globeWidth, globeHeight);

        const cx = globeWidth / 2;
        const cy = globeHeight / 2;
        const radius = projection.scale();
        const color = activeColor();

        const shellPath = d3.geoPath(projection, s);

        const glow = s.createRadialGradient(
            cx, cy, radius * .72,
            cx, cy, radius * 1.35
        );

        glow.addColorStop(0, color + "14");
        glow.addColorStop(.65, color + "08");
        glow.addColorStop(1, color + "00");

        s.fillStyle = glow;
        s.fillRect(0, 0, globeWidth, globeHeight);

        s.beginPath();
        s.arc(cx, cy, radius * 1.07, 0, Math.PI * 2);
        s.strokeStyle = color;
        s.globalAlpha = .12;
        s.lineWidth = .6;
        s.stroke();

        s.beginPath();
        s.moveTo(cx - radius * 1.24, cy);
        s.lineTo(cx + radius * 1.24, cy);
        s.moveTo(cx, cy - radius * 1.24);
        s.lineTo(cx, cy + radius * 1.24);

        s.strokeStyle = color;
        s.globalAlpha = .05;
        s.lineWidth = 1;
        s.stroke();

        /* ocean gradient */
        const shades = themeShades();

        const ocean = s.createRadialGradient(
            cx - radius * .38, cy - radius * .42, radius * .05,
            cx, cy, radius * 1.08
        );

        ocean.addColorStop(0, shades.oceanTop);
        ocean.addColorStop(.42, shades.oceanMid);
        ocean.addColorStop(.78, shades.oceanDeep);
        ocean.addColorStop(1, shades.oceanEdge);

        s.beginPath();
        shellPath({ type: "Sphere" });
        s.fillStyle = ocean;
        s.fill();

        /* limb */
        s.beginPath();
        shellPath({ type: "Sphere" });
        s.strokeStyle = color;
        s.globalAlpha = .85;
        s.lineWidth = .8;
        s.stroke();

        /* upper-left highlight */
        const highlight = s.createRadialGradient(
            cx - radius * .38, cy - radius * .43, 0,
            cx - radius * .38, cy - radius * .43, radius * .9
        );

        highlight.addColorStop(0, shades.specular);
        highlight.addColorStop(1, shades.specularNone);

        s.save();
        s.beginPath();
        shellPath({ type: "Sphere" });
        s.clip();
        s.fillStyle = highlight;
        s.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        s.restore();

        s.globalAlpha = 1;
        shellCanvas = layer;
    }

    /* ---------- rotating base layer (rendered once per scale) ---------- */

    function lineAtLat(lat) {
        const coords = [];

        for (let lon = -180; lon <= 180; lon += 1.5) {
            coords.push([lon, lat]);
        }

        return { type: "LineString", coordinates: coords };
    }

    function buildBaseLayer() {
        const size =
            Math.ceil(Math.hypot(globeWidth, globeHeight) * 1.04);

        const { layer, layerCtx: s } = makeLayer(size);

        s.clearRect(0, 0, size, size);

        const color = activeColor();

        /* separate projection centered in the oversized layer */
        const baseProjection =
            d3.geoOrthographic()
                .precision(.2)
                .clipAngle(90)
                .translate([size / 2, size / 2])
                .scale(projection.scale())
                .rotate([0, -8, 0]);

        const basePath = d3.geoPath(baseProjection, s);

        /* graticule */
        const graticule = d3.geoGraticule().step([15, 15]);

        s.beginPath();
        basePath(graticule());
        s.strokeStyle = color;
        s.globalAlpha = .1;
        s.lineWidth = .4;
        s.stroke();
        s.globalAlpha = 1;

        /* tropics */
        [-23.44, 23.44].forEach((lat) => {
            s.beginPath();
            basePath(lineAtLat(lat));
            s.strokeStyle = color;
            s.globalAlpha = .08;
            s.lineWidth = .4;
            s.stroke();
        });

        s.globalAlpha = 1;

        /* land */
        if (worldLand) {

            s.beginPath();
            basePath(worldLand);
            s.fillStyle = themeShades().land;
            s.globalAlpha = .82;
            s.fill();

            s.beginPath();
            basePath(worldLand);
            s.strokeStyle = color;
            s.globalAlpha = .5;
            s.lineWidth = .5;
            s.stroke();

            if (worldMesh) {
                s.beginPath();
                basePath(worldMesh);
                s.strokeStyle = color;
                s.globalAlpha = .12;
                s.lineWidth = .35;
                s.stroke();
            }

            s.save();
            s.shadowColor = color;
            s.shadowBlur = 5;

            s.beginPath();
            basePath(worldLand);
            s.strokeStyle = color;
            s.globalAlpha = .25;
            s.lineWidth = .8;
            s.stroke();

            s.restore();
        }

        /* cities */
        s.save();
        s.shadowColor = color;
        s.shadowBlur = 3.5;

        for (const city of CITIES) {
            const point = baseProjection(city);
            if (!point) continue;

            s.beginPath();
            s.arc(point[0], point[1], 1.25, 0, Math.PI * 2);
            s.fillStyle = color;
            s.globalAlpha = .85;
            s.fill();

            s.beginPath();
            s.arc(point[0], point[1], 2.5, 0, Math.PI * 2);
            s.strokeStyle = color;
            s.globalAlpha = .3;
            s.lineWidth = .5;
            s.stroke();
        }

        s.restore();
        s.globalAlpha = 1;

        /* equator */
        const equator = d3.geoGraticule().step([360, 0]);

        s.beginPath();
        basePath(equator());
        s.strokeStyle = color;
        s.globalAlpha = .25;
        s.lineWidth = .7;
        s.stroke();
        s.globalAlpha = 1;

        baseLayer = layer;
    }

    /* ---------- globe resize ---------- */

    function fitGlobe() {
        const rect = canvas.getBoundingClientRect();

        globeWidth = Math.max(1, rect.width);
        globeHeight = Math.max(1, rect.height);

        globeDpr = Math.min(window.devicePixelRatio || 1, 1.75);

        canvas.width = Math.round(globeWidth * globeDpr);
        canvas.height = Math.round(globeHeight * globeDpr);

        ctx.setTransform(globeDpr, 0, 0, globeDpr, 0, 0);

        projection
            .translate([globeWidth / 2, globeHeight / 2])
            .scale(Math.min(globeWidth, globeHeight) * .39)
            .rotate([earthAngle, -8, 0]);

        path = d3.geoPath(projection, ctx);

        buildStars();
        drawShell();
        buildBaseLayer();
        drawGlobe();
    }

    /* ---------- helpers ---------- */

    function formatPosition() {
        const [lon, lat] = projection.invert([
            globeWidth / 2,
            globeHeight / 2
        ]);

        const latStr =
            `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}`;

        const lonStr =
            `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? "E" : "W"}`;

        return `${latStr} / ${lonStr}`;
    }

    /* ---------- dynamic dashed ring (cheap, per frame) ---------- */

    function drawRing(time) {
        const cx = globeWidth / 2;
        const cy = globeHeight / 2;
        const radius = projection.scale();
        const color = activeColor();

        const offset = ((time || 0) * .00006) % (Math.PI * 2);

        ctx.save();
        ctx.setLineDash([2.5, 7]);
        ctx.lineDashOffset = -offset * radius;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.14, 0, Math.PI * 2);
        ctx.strokeStyle = color;
        ctx.globalAlpha = .18;
        ctx.lineWidth = .7;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
    }

    /* ---------- main draw (GPU image blits only) ---------- */

    function drawGlobe(time) {
        if (!ctx || !globeWidth || !globeHeight) return;

        const cx = globeWidth / 2;
        const cy = globeHeight / 2;

        projection.rotate([earthAngle, -8, 0]);

        ctx.clearRect(0, 0, globeWidth, globeHeight);

        if (starsCanvas) {
            ctx.drawImage(starsCanvas, 0, 0, globeWidth, globeHeight);
        }

        if (shellCanvas) {
            ctx.drawImage(shellCanvas, 0, 0, globeWidth, globeHeight);
        }

        if (baseLayer) {
            ctx.save();

            ctx.translate(cx, cy);
            ctx.rotate(-earthAngle * RAD);

            const size = baseLayer.width / globeDpr;

            ctx.drawImage(
                baseLayer,
                -size / 2,
                -size / 2,
                size,
                size
            );

            ctx.restore();
        }

        drawRing(time);

        if (posLabel) {
            posLabel.textContent = formatPosition();
        }
    }

    /* ---------- adaptive rotation loop ---------- */

    function animateEarth(time) {
        if (time - lastFrame >= frameBudget) {

            const started = performance.now();
            const delta = Math.min((time - lastFrame) / 1000, .1);

            lastFrame = time;

            if (
                earthRotationEnabled &&
                !document.hidden &&
                !reducedMotion.matches
            ) {
                earthAngle += delta * 4;

                if (earthAngle > 360) earthAngle -= 360;
                if (earthAngle < 0) earthAngle += 360;
            }

            drawGlobe(time);

            const cost = performance.now() - started;

            if (cost > 26 && frameBudget < 60) {
                frameBudget = Math.min(60, Math.ceil(cost * 1.5));
            } else if (cost < 14 && frameBudget > 33) {
                frameBudget = 33;
            } else if (cost > 26) {
                frameBudget = 45;
            }
        }

        requestAnimationFrame(animateEarth);
    }

    /* ---------- drag rotation ---------- */

    canvas.addEventListener("pointerdown", (event) => {
        dragging = true;
        lastPointerX = event.clientX;
        canvas.setPointerCapture(event.pointerId);
    });

    canvas.addEventListener("pointermove", (event) => {
        if (!dragging) return;

        const dx = event.clientX - lastPointerX;
        lastPointerX = event.clientX;

        earthAngle += dx * .35;

        if (earthAngle > 360) earthAngle -= 360;
        if (earthAngle < 0) earthAngle += 360;

        drawGlobe(performance.now());
    });

    canvas.addEventListener("pointerup", (event) => {
        dragging = false;

        try {
            canvas.releasePointerCapture(event.pointerId);
        } catch (error) { }
    });

    canvas.addEventListener("pointerleave", () => {
        dragging = false;
    });

    /* ---------- wheel zoom ---------- */

    canvas.addEventListener(
        "wheel",
        (event) => {
            event.preventDefault();

            const oldScale = projection.scale();
            const newScale =
                oldScale * (event.deltaY > 0 ? .92 : 1.08);

            const minScale =
                Math.min(globeWidth, globeHeight) * .28;

            const maxScale =
                Math.min(globeWidth, globeHeight) * .48;

            projection.scale(
                Math.max(
                    minScale,
                    Math.min(maxScale, newScale)
                )
            );

            drawShell();
            buildBaseLayer();
            drawGlobe(performance.now());
        },
        { passive: false }
    );

    /* ---------- resize + visibility ---------- */

    new ResizeObserver(fitGlobe).observe(canvas);

    document.addEventListener("visibilitychange", () => {
        drawGlobe(performance.now());
    });

    /* ---------- AppBus ---------- */

    NX.on("rotate", () => { earthRotationEnabled = true; });
    NX.on("resume", () => { earthRotationEnabled = true; });
    NX.on("stop", () => { earthRotationEnabled = false; });
    NX.on("earth", () => { earthRotationEnabled = true; });

    NX.on("theme", (payload) => {
        NXHELP.applyTheme(payload.name);
        drawShell();
        buildBaseLayer();
        drawGlobe(performance.now());
    });

    NX.ready();

    /* ---------- start ---------- */

    fitGlobe();
    loadWorld();
    requestAnimationFrame(animateEarth);
})();
