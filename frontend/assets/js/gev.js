/* =========================================================
   LUCAS — Unified Earth Panel (God's Eye View 3D + Orbit)
   Runs ONE live Cesium 3D globe directly inside the left-
   column Earth slot AND expands smoothly to full-screen
   tactical mode without reloading or duplicating WebGL.
========================================================= */

(function () {
    "use strict";

    const STORAGE_KEY = "nexus3.gevUrl";
    const DEFAULT_URL = (location.protocol === "http:" || location.protocol === "https:")
        ? (location.origin + "/earth")
        : "http://127.0.0.1:5173/earth";
    const $ = (id) => document.getElementById(id);

    const STYLES = [
        { id: "normal", label: "NORMAL" },
        { id: "retro", label: "CRT" },
        { id: "surveillance", label: "NVG" },
        { id: "thermal", label: "FLIR" },
        { id: "noir", label: "NOIR" },
        { id: "anime", label: "ANIME" }
    ];

    const STYLE_ALIASES = {
        normal: "normal", norm: "normal",
        crt: "retro", retro: "retro",
        nvg: "surveillance", night: "surveillance", "night-vision": "surveillance", surveillance: "surveillance",
        flir: "thermal", thermal: "thermal",
        noir: "noir",
        anime: "anime"
    };

    const MAPS = [
        { id: "esri-imagery", label: "ESRI SAT" },
        { id: "osm", label: "OSM" },
        { id: "bing-aerial", label: "BING" },
        { id: "bing-labels", label: "LABELS" },
        { id: "photoreal", label: "3D" }
    ];

    const MAP_ALIASES = {
        esri: "esri-imagery", "esri-imagery": "esri-imagery", sat: "esri-imagery", satellite: "esri-imagery",
        osm: "osm",
        bing: "bing-aerial", "bing-aerial": "bing-aerial",
        labels: "bing-labels", "bing-labels": "bing-labels",
        "3d": "photoreal", google: "photoreal", photoreal: "photoreal"
    };

    const LAYERS = [
        { id: "flights", label: "FLIGHTS", group: "AIR" },
        { id: "military", label: "MILITARY", group: "AIR" },
        { id: "satellites", label: "SATELLITES", group: "SPACE" },
        { id: "rocket-launches", label: "LAUNCHES", group: "SPACE" },
        { id: "ais-live-vessels", label: "VESSELS", group: "SEA" },
        { id: "telegeography-submarine-cables", label: "CABLES", group: "SEA" },
        { id: "shipwrecks", label: "WRECKS", group: "SEA" },
        { id: "earthquakes", label: "QUAKES", group: "HAZARD" },
        { id: "local-firms", label: "FIRES", group: "HAZARD" },
        { id: "fire-perimeters", label: "PERIMETERS", group: "HAZARD" },
        { id: "weather-radar", label: "RADAR", group: "WEATHER" },
        { id: "weather-satellite", label: "CLOUDS", group: "WEATHER" },
        { id: "weather-lightning", label: "LIGHTNING", group: "WEATHER" },
        { id: "weather-cyclones", label: "CYCLONES", group: "WEATHER" },
        { id: "wind", label: "WIND", group: "WEATHER" },
        { id: "air-quality", label: "AIR AQI", group: "WEATHER" },
        { id: "cctv", label: "CCTV", group: "INTEL" },
        { id: "radio", label: "RADIO", group: "INTEL" },
        { id: "military-installations", label: "BASES", group: "INTEL" },
        { id: "alpr-cameras", label: "ALPR", group: "INTEL" },
        { id: "gnss-integrity", label: "GNSS", group: "INTEL" },
        { id: "news", label: "NEWS", group: "INTEL" },
        { id: "traffic", label: "TRAFFIC", group: "INFRA" },
        { id: "transit", label: "TRANSIT", group: "INFRA" },
        { id: "rail", label: "RAIL", group: "INFRA" },
        { id: "bikeshare", label: "BIKE", group: "INFRA" },
        { id: "local-datacenters", label: "DATACENTER", group: "INFRA" },
        { id: "local-dams", label: "DAMS", group: "INFRA" },
        { id: "drone-airspace", label: "DRONE AIR", group: "INFRA" },
        { id: "wildlife-sightings", label: "WILDLIFE", group: "INTEL" },
        { id: "military-awareness", label: "AWARENESS", group: "INTEL" },
        { id: "recent-imagery", label: "IMAGERY", group: "SPACE" },
        { id: "s2-ghostmaps", label: "GHOSTMAPS", group: "INTEL" },
        { id: "sea-marks", label: "SEA MARKS", group: "SEA" },
        { id: "ski-pistes", label: "SKI PISTES", group: "INFRA" },
        { id: "street-level", label: "STREET VIEW", group: "INTEL" },
        { id: "directions", label: "DIRECTIONS", group: "INFRA" },
        { id: "bhote-koshi-2026", label: "BHOTE FLOOD", group: "HAZARD" },
        { id: "bhote-koshi-locator", label: "NEPAL LOC", group: "HAZARD" }
    ];

    const LAYER_ALIASES = {
        flight: "flights", flights: "flights", planes: "flights", aircraft: "flights",
        mil: "military", military: "military",
        sat: "satellites", sats: "satellites", satellite: "satellites", satellites: "satellites",
        launch: "rocket-launches", launches: "rocket-launches", rocket: "rocket-launches",
        ship: "ais-live-vessels", ships: "ais-live-vessels", vessel: "ais-live-vessels", vessels: "ais-live-vessels", ais: "ais-live-vessels",
        cable: "telegeography-submarine-cables", cables: "telegeography-submarine-cables", submarine: "telegeography-submarine-cables",
        wreck: "shipwrecks", wrecks: "shipwrecks", shipwrecks: "shipwrecks",
        quake: "earthquakes", quakes: "earthquakes", earthquake: "earthquakes", earthquakes: "earthquakes",
        fire: "local-firms", fires: "local-firms", firms: "local-firms",
        perimeter: "fire-perimeters", perimeters: "fire-perimeters",
        radar: "weather-radar", rain: "weather-radar",
        cloud: "weather-satellite", clouds: "weather-satellite",
        lightning: "weather-lightning",
        cyclone: "weather-cyclones", cyclones: "weather-cyclones", storm: "weather-cyclones",
        wind: "wind",
        aqi: "air-quality", air: "air-quality", "air-quality": "air-quality",
        cctv: "cctv", cam: "cctv", cams: "cctv", camera: "cctv", cameras: "cctv",
        radio: "radio",
        base: "military-installations", bases: "military-installations", installations: "military-installations",
        alpr: "alpr-cameras",
        gnss: "gnss-integrity", gps: "gnss-integrity",
        news: "news",
        traffic: "traffic",
        transit: "transit", bus: "transit",
        rail: "rail", train: "rail", trains: "rail",
        bike: "bikeshare", bikeshare: "bikeshare",
        datacenter: "local-datacenters", datacenters: "local-datacenters",
        dam: "local-dams", dams: "local-dams",
        drone: "drone-airspace", drones: "drone-airspace",
        wildlife: "wildlife-sightings",
        awareness: "military-awareness", "military-awareness": "military-awareness",
        imagery: "recent-imagery", "recent-imagery": "recent-imagery", sentinel: "recent-imagery",
        ghostmaps: "s2-ghostmaps", ghost: "s2-ghostmaps", "s2-ghostmaps": "s2-ghostmaps",
        seamarks: "sea-marks", "sea-marks": "sea-marks", buoys: "sea-marks",
        ski: "ski-pistes", "ski-pistes": "ski-pistes",
        street: "street-level", streetview: "street-level", "street-level": "street-level",
        directions: "directions", route: "directions",
        flood: "bhote-koshi-2026", "bhote-koshi-2026": "bhote-koshi-2026",
        nepal: "bhote-koshi-locator", "bhote-koshi-locator": "bhote-koshi-locator"
    };

    const PRESETS = {
        global: {
            label: "GLOBAL",
            style: "normal",
            layers: ["flights", "satellites", "earthquakes", "ais-live-vessels"],
            camera: { lat: 20.5, lon: 78.9, altitude_m: 14500000, heading_deg: 0, pitch_deg: -90 }
        },
        air: {
            label: "AIR OPS",
            style: "normal",
            layers: ["flights", "military", "drone-airspace", "wind"]
        },
        naval: {
            label: "MARITIME",
            style: "normal",
            layers: ["ais-live-vessels", "telegeography-submarine-cables", "shipwrecks"]
        },
        space: {
            label: "ORBIT",
            style: "normal",
            layers: ["satellites", "rocket-launches", "gnss-integrity"],
            camera: { lat: 15.0, lon: 72.0, altitude_m: 18000000, heading_deg: 0, pitch_deg: -90 }
        },
        weather: {
            label: "WEATHER",
            style: "normal",
            layers: ["weather-radar", "weather-satellite", "weather-lightning", "weather-cyclones", "wind"]
        },
        hazard: {
            label: "HAZARDS",
            style: "thermal",
            layers: ["earthquakes", "local-firms", "fire-perimeters", "weather-cyclones"]
        },
        intel: {
            label: "INTEL",
            style: "surveillance",
            layers: ["military", "military-installations", "cctv", "alpr-cameras", "gnss-integrity", "news"]
        },
        clear: {
            label: "CLEAR",
            style: "normal",
            layers: [],
            annotations: []
        }
    };

    const PLACES = {
        world: { lat: 20.0, lon: 78.0, altitude_m: 16000000, heading_deg: 0, pitch_deg: -90, label: "WORLD" },
        kolkata: { lat: 22.5726, lon: 88.3639, altitude_m: 45000, heading_deg: 0, pitch_deg: -58, label: "KOLKATA" },
        calcutta: { lat: 22.5726, lon: 88.3639, altitude_m: 45000, heading_deg: 0, pitch_deg: -58, label: "KOLKATA" },
        india: { lat: 22.3511, lon: 78.6677, altitude_m: 4200000, heading_deg: 0, pitch_deg: -90, label: "INDIA" },
        delhi: { lat: 28.6139, lon: 77.2090, altitude_m: 50000, heading_deg: 0, pitch_deg: -55, label: "NEW DELHI" },
        mumbai: { lat: 19.0760, lon: 72.8777, altitude_m: 45000, heading_deg: 0, pitch_deg: -55, label: "MUMBAI" },
        bengaluru: { lat: 12.9716, lon: 77.5946, altitude_m: 45000, heading_deg: 0, pitch_deg: -55, label: "BENGALURU" },
        bangalore: { lat: 12.9716, lon: 77.5946, altitude_m: 45000, heading_deg: 0, pitch_deg: -55, label: "BENGALURU" },
        chennai: { lat: 13.0827, lon: 80.2707, altitude_m: 45000, heading_deg: 0, pitch_deg: -55, label: "CHENNAI" },
        dhaka: { lat: 23.8103, lon: 90.4125, altitude_m: 45000, heading_deg: 0, pitch_deg: -55, label: "DHAKA" },
        london: { lat: 51.5072, lon: -0.1276, altitude_m: 38000, heading_deg: 0, pitch_deg: -55, label: "LONDON" },
        "new york": { lat: 40.7128, lon: -74.0060, altitude_m: 35000, heading_deg: 15, pitch_deg: -52, label: "NEW YORK" },
        nyc: { lat: 40.7128, lon: -74.0060, altitude_m: 35000, heading_deg: 15, pitch_deg: -52, label: "NEW YORK" },
        "san francisco": { lat: 37.7749, lon: -122.4194, altitude_m: 28000, heading_deg: 25, pitch_deg: -48, label: "SAN FRANCISCO" },
        sf: { lat: 37.7749, lon: -122.4194, altitude_m: 28000, heading_deg: 25, pitch_deg: -48, label: "SAN FRANCISCO" },
        tokyo: { lat: 35.6762, lon: 139.6503, altitude_m: 38000, heading_deg: 0, pitch_deg: -52, label: "TOKYO" },
        dubai: { lat: 25.2048, lon: 55.2708, altitude_m: 32000, heading_deg: 20, pitch_deg: -50, label: "DUBAI" },
        singapore: { lat: 1.3521, lon: 103.8198, altitude_m: 32000, heading_deg: 0, pitch_deg: -55, label: "SINGAPORE" },
        paris: { lat: 48.8566, lon: 2.3522, altitude_m: 30000, heading_deg: 0, pitch_deg: -52, label: "PARIS" },
        moscow: { lat: 55.7558, lon: 37.6173, altitude_m: 45000, heading_deg: 0, pitch_deg: -55, label: "MOSCOW" },
        beijing: { lat: 39.9042, lon: 116.4074, altitude_m: 48000, heading_deg: 0, pitch_deg: -55, label: "BEIJING" },
        sydney: { lat: -33.8688, lon: 151.2093, altitude_m: 40000, heading_deg: 0, pitch_deg: -52, label: "SYDNEY" },
        washington: { lat: 38.9072, lon: -77.0369, altitude_m: 30000, heading_deg: 0, pitch_deg: -52, label: "WASHINGTON DC" },
        hormuz: { lat: 26.5667, lon: 56.2500, altitude_m: 260000, heading_deg: 0, pitch_deg: -62, label: "STRAIT OF HORMUZ" },
        suez: { lat: 30.5852, lon: 32.2654, altitude_m: 180000, heading_deg: 0, pitch_deg: -60, label: "SUEZ CANAL" },
        panama: { lat: 9.0800, lon: -79.6800, altitude_m: 160000, heading_deg: 0, pitch_deg: -60, label: "PANAMA CANAL" },
        nepal: { lat: 28.2500, lon: 85.9000, altitude_m: 420000, heading_deg: 0, pitch_deg: -62, label: "NEPAL" },
        everest: { lat: 27.9881, lon: 86.9250, altitude_m: 42000, heading_deg: 0, pitch_deg: -42, label: "MT EVEREST" }
    };

    /* ---------- state ---------- */

    function loadUrl() {
        try {
            const saved = (localStorage.getItem(STORAGE_KEY) || "").trim().replace(/\/+$/, "");
            // Auto-migrate legacy port-4173 dual-server URL to unified same-origin /earth
            if (!saved || saved.includes(":4173")) return DEFAULT_URL;
            return saved;
        } catch {
            return DEFAULT_URL;
        }
    }

    let gevUrl = loadUrl();
    let gevOnline = false;
    let earthMode = "3d";     // "3d" (live God's Eye View) or "orbit" (fallback D3 globe)
    let expanded = false;
    let dockOpen = false;
    let frameReady = false;
    let frameLoaded = false;
    let pollTimer = null;
    let postDebounce = null;
    let msgSeq = 0;
    let pendingView = null;
    let lastCounts = {};

    const view = {
        camera: { lat: 22.5726, lon: 88.3639, altitude_m: 12000000, heading_deg: 0, pitch_deg: -90 },
        layers: ["flights", "satellites", "earthquakes"],
        style: "normal",
        map: "esri-imagery",
        annotations: []
    };

    const hub = $("earthHub");
    const backdrop = $("earthBackdrop");
    const gevFrame = $("gevFrame");
    const orbitFrame = $("orbitFrame");
    const linkDot = $("gevLinkDot");
    const linkText = $("gevLinkText");
    const headerCounts = $("gevHeaderCounts");
    const tickerCounts = $("earthTickerCounts");
    const dockEl = $("gevDock");
    const dockToggleBtn = $("gevDockToggle");
    const mode3dBtn = $("earthMode3d");
    const modeOrbitBtn = $("earthModeOrbit");
    const expandBtn = $("earthExpandBtn");
    const closeBtn = $("earthCloseBtn");
    const fullAppBtn = $("gevFullAppBtn");
    const flyInput = $("gevFlyInput");
    const quickRow = $("earthQuickRow");
    const navBtn = $("gevButton");
    const setGevUrl = $("setGevUrl");

    function isHttpServed() {
        return location.protocol === "http:" || location.protocol === "https:";
    }

    function embedUrl() {
        return gevUrl + "/?embed=1";
    }

    function syncVisibility() {
        const show3d = earthMode === "3d" && gevOnline;
        if (hub) {
            hub.classList.toggle("is-3d", show3d);
            hub.classList.toggle("is-orbit", !show3d);
            hub.classList.toggle("expanded", expanded);
            hub.classList.toggle("dock-open", dockOpen);
        }
        if (backdrop) backdrop.classList.toggle("open", expanded);
        if (mode3dBtn) mode3dBtn.classList.toggle("active", earthMode === "3d");
        if (modeOrbitBtn) modeOrbitBtn.classList.toggle("active", earthMode === "orbit");
        if (dockToggleBtn) {
            dockToggleBtn.classList.toggle("active", dockOpen);
            dockToggleBtn.textContent = dockOpen ? "CONTROLS ▴" : "CONTROLS ▾";
        }
        if (linkDot) linkDot.classList.toggle("live", gevOnline);
        if (linkText) {
            linkText.textContent = gevOnline
                ? (frameReady ? "LIVE 3D" : (frameLoaded ? "SYNCING..." : "READY"))
                : "ORBIT";
        }
        if (expandBtn) expandBtn.title = expanded ? "Dock back into Earth panel" : "Expand God's Eye View full screen";
    }

    function formatCount(n) {
        if (!Number.isFinite(n) || n <= 0) return "—";
        if (n >= 1000) return (n / 1000).toFixed(1) + "k";
        return String(n);
    }

    function renderCounts(countsArr) {
        lastCounts = {};
        if (Array.isArray(countsArr)) {
            countsArr.forEach((row) => {
                if (row && row.layerId) lastCounts[row.layerId] = row.count;
            });
        }
        const pairs = [
            ["FLT", lastCounts["flights"]],
            ["SAT", lastCounts["satellites"]],
            ["VES", lastCounts["ais-live-vessels"]],
            ["FIRE", lastCounts["local-firms"]],
            ["CCTV", lastCounts["cctv"]]
        ];
        if (headerCounts) {
            headerCounts.innerHTML = pairs
                .map(([k, v]) => `<span class="gev-chip-stat">${k} <b>${formatCount(v)}</b></span>`)
                .join("");
        }
        if (tickerCounts) {
            tickerCounts.innerHTML = pairs
                .map(([k, v]) => `<span>${k} <b>${formatCount(v)}</b></span>`)
                .join("");
        }
    }

    /* ---------- Server polling ---------- */

    async function probeStatus() {
        if (isHttpServed()) {
            try {
                const r = await fetch("/api/gev/layer-counts", { cache: "no-store" });
                if (r.ok) {
                    const data = await r.json();
                    const online = data ? (data.online !== undefined ? Boolean(data.online) : Array.isArray(data.counts)) : false;
                    gevOnline = online;
                    renderCounts(data && data.counts);
                    if (online && earthMode === "3d" && !frameLoaded) {
                        loadFrame();
                    }
                    syncVisibility();
                    return online;
                }
            } catch {
                /* fall through to direct probe */
            }
        }

        try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 1600);
            await fetch(gevUrl + "/", { mode: "no-cors", signal: ctrl.signal });
            clearTimeout(timer);
            gevOnline = true;
            if (earthMode === "3d" && !frameLoaded) loadFrame();
            syncVisibility();
            return true;
        } catch {
            gevOnline = false;
            syncVisibility();
            return false;
        }
    }

    function startPolling() {
        clearInterval(pollTimer);
        probeStatus();
        pollTimer = setInterval(() => {
            if (!document.hidden) probeStatus();
        }, 15000);
    }

    /* ---------- Single-instance Cesium ?embed=1 bridge ---------- */

    function loadFrame(force) {
        if (!gevFrame) return;
        if (force || !frameLoaded) {
            frameReady = false;
            frameLoaded = true;
            gevFrame.src = embedUrl();
            syncVisibility();
        }
    }

    function postCurrentView() {
        clearTimeout(postDebounce);
        postDebounce = setTimeout(() => {
            const payload = {
                type: "gev:view",
                id: "lucas-" + (++msgSeq),
                view: {
                    camera: { ...view.camera },
                    layers: [...view.layers],
                    style: view.style,
                    map: view.map,
                    annotations: [...view.annotations]
                }
            };
            if (!gevFrame || !gevFrame.contentWindow || !frameReady) {
                pendingView = payload;
                return;
            }
            try {
                gevFrame.contentWindow.postMessage(payload, "*");
                pendingView = null;
            } catch { }
        }, 90);
    }

    window.addEventListener("message", (event) => {
        if (!gevFrame || event.source !== gevFrame.contentWindow) return;
        const msg = event.data;
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "gev:ready") {
            frameReady = true;
            gevOnline = true;
            syncVisibility();
            if (pendingView) {
                try { gevFrame.contentWindow.postMessage(pendingView, "*"); } catch { }
                pendingView = null;
            } else {
                postCurrentView();
            }
        } else if (msg.type === "gev:view-applied") {
            if (linkText && gevOnline) {
                linkText.textContent = msg.ok ? "LIVE 3D LINK" : "PARTIAL SYNC";
            }
        }
    });

    /* ---------- Tactical Controls Dock ---------- */

    function syncControlStates() {
        document.querySelectorAll("[data-gev-style]").forEach((el) => {
            el.classList.toggle("active", el.getAttribute("data-gev-style") === view.style);
        });
        document.querySelectorAll("[data-gev-map]").forEach((el) => {
            el.classList.toggle("active", el.getAttribute("data-gev-map") === view.map);
        });
        const on = new Set(view.layers);
        document.querySelectorAll("[data-gev-layer]").forEach((el) => {
            el.classList.toggle("active", on.has(el.getAttribute("data-gev-layer")));
        });
    }

    function buildDock() {
        const presetBox = $("gevPresets");
        const styleBox = $("gevStyles");
        const mapBox = $("gevMaps");
        const layerBox = $("gevLayers");
        const placeBox = $("gevPlaces");

        if (presetBox) {
            presetBox.innerHTML = Object.entries(PRESETS)
                .map(([key, p]) => `<button type="button" class="gev-btn" data-gev-preset="${key}">${p.label}</button>`)
                .join("");
            presetBox.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-gev-preset]");
                if (btn) applyPreset(btn.getAttribute("data-gev-preset"));
            });
        }

        if (styleBox) {
            styleBox.innerHTML = STYLES
                .map((s) => `<button type="button" class="gev-btn" data-gev-style="${s.id}">${s.label}</button>`)
                .join("");
            styleBox.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-gev-style]");
                if (btn) setStyle(btn.getAttribute("data-gev-style"));
            });
        }

        if (mapBox) {
            mapBox.innerHTML = MAPS
                .map((m) => `<button type="button" class="gev-btn" data-gev-map="${m.id}">${m.label}</button>`)
                .join("");
            mapBox.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-gev-map]");
                if (btn) setMap(btn.getAttribute("data-gev-map"));
            });
        }

        if (layerBox) {
            layerBox.innerHTML = LAYERS
                .map((l) => `<button type="button" class="gev-btn gev-layer" data-gev-layer="${l.id}" title="${l.group}">${l.label}</button>`)
                .join("");
            layerBox.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-gev-layer]");
                if (btn) toggleLayer(btn.getAttribute("data-gev-layer"));
            });
        }

        if (placeBox) {
            const quick = ["world", "india", "kolkata", "delhi", "mumbai", "london", "new york", "tokyo", "dubai", "hormuz", "suez"];
            placeBox.innerHTML = quick
                .map((k) => `<button type="button" class="gev-btn" data-gev-place="${k}">${PLACES[k].label}</button>`)
                .join("");
            placeBox.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-gev-place]");
                if (btn) flyTo(btn.getAttribute("data-gev-place"));
            });
        }

        syncControlStates();
    }

    /* ---------- Actions ---------- */

    function setMode(mode) {
        earthMode = mode === "orbit" ? "orbit" : "3d";
        if (earthMode === "3d" && gevOnline && !frameLoaded) loadFrame();
        syncVisibility();
    }

    function open(forceReload) {
        expanded = true;
        // Auto-open dock only on wide viewports so the 3D Earth is never covered on narrow panes
        dockOpen = window.innerWidth >= 940;
        if (earthMode !== "3d") earthMode = "3d";
        if (window.NXAUDIO) NXAUDIO.play("granted");
        syncVisibility();
        probeStatus().then((online) => {
            if (online || forceReload) loadFrame(Boolean(forceReload));
        });
    }

    function close() {
        if (!expanded && !dockOpen) return;
        expanded = false;
        dockOpen = false;
        syncVisibility();
    }

    function toggleExpand() {
        if (expanded) close();
        else open();
    }

    function toggleDock() {
        dockOpen = !dockOpen;
        syncVisibility();
    }

    function openFullApp() {
        window.open(gevUrl + "/", "_blank", "noopener,noreferrer");
    }

    function setUrl(next) {
        const clean = String(next || "").trim().replace(/\/+$/, "") || DEFAULT_URL;
        gevUrl = clean;
        try { localStorage.setItem(STORAGE_KEY, gevUrl); } catch { }
        frameLoaded = false;
        frameReady = false;
        if (setGevUrl) setGevUrl.value = gevUrl;
        probeStatus().then((online) => {
            if (online && earthMode === "3d") loadFrame(true);
        });
    }

    function setStyle(raw) {
        const id = STYLE_ALIASES[String(raw || "").toLowerCase()] || null;
        if (!id) return { ok: false, msg: "Unknown style. Try: normal, crt, nvg, flir, noir, anime." };
        view.style = id;
        earthMode = "3d";
        syncControlStates();
        syncVisibility();
        postCurrentView();
        return { ok: true, msg: `God's Eye sensor style → ${id.toUpperCase()}` };
    }

    function setMap(raw) {
        const id = MAP_ALIASES[String(raw || "").toLowerCase()] || null;
        if (!id) return { ok: false, msg: "Unknown map. Try: esri, osm, bing, labels, 3d." };
        view.map = id;
        earthMode = "3d";
        syncControlStates();
        syncVisibility();
        postCurrentView();
        return { ok: true, msg: `God's Eye map stack → ${id}` };
    }

    function setLayer(raw, enabled) {
        const id = LAYER_ALIASES[String(raw || "").toLowerCase()] || (LAYERS.some((l) => l.id === raw) ? raw : null);
        if (!id) return { ok: false, msg: `Unknown layer: ${raw}` };
        const set = new Set(view.layers);
        const nextOn = enabled === undefined ? !set.has(id) : Boolean(enabled);
        if (nextOn) set.add(id);
        else set.delete(id);
        view.layers = [...set];
        earthMode = "3d";
        syncControlStates();
        syncVisibility();
        postCurrentView();
        return { ok: true, msg: `Layer ${id}: ${nextOn ? "ON" : "OFF"}` };
    }

    function toggleLayer(id) {
        return setLayer(id);
    }

    function applyPreset(name) {
        const key = String(name || "").toLowerCase();
        const p = PRESETS[key];
        if (!p) return { ok: false, msg: "Unknown preset. Try: global, air, naval, space, weather, hazard, intel, clear." };
        if (p.style) view.style = p.style;
        if (Array.isArray(p.layers)) view.layers = [...p.layers];
        if (Array.isArray(p.annotations)) view.annotations = [...p.annotations];
        if (p.camera) view.camera = { ...p.camera };
        earthMode = "3d";
        syncControlStates();
        syncVisibility();
        postCurrentView();
        return { ok: true, msg: `God's Eye preset → ${p.label}` };
    }

    function addMark(lat, lon, label, color) {
        const la = Number(lat);
        const lo = Number(lon);
        if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
            return { ok: false, msg: "Invalid coordinates (lat -90..90, lon -180..180)." };
        }
        view.annotations = [
            ...view.annotations.slice(-11),
            { type: "pin", latitude: la, longitude: lo, label: label || `${la.toFixed(2)}, ${lo.toFixed(2)}`, color: color || "cyan" }
        ];
        postCurrentView();
        return { ok: true, msg: `Pinned ${label || la.toFixed(2) + "," + lo.toFixed(2)}` };
    }

    function clearAll() {
        view.layers = [];
        view.annotations = [];
        view.style = "normal";
        syncControlStates();
        postCurrentView();
        return { ok: true, msg: "Cleared God's Eye layers and annotations." };
    }

    function flyTo(query, maybeAltKm) {
        const q = String(query || "").trim();
        if (!q) return { ok: false, msg: "Provide a city name or lat, lon." };

        const coordMatch = q.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
        if (coordMatch) {
            const lat = Number(coordMatch[1]);
            const lon = Number(coordMatch[2]);
            if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
                return { ok: false, msg: "Coordinates out of range." };
            }
            const altM = Number.isFinite(maybeAltKm) && maybeAltKm > 0 ? maybeAltKm * 1000 : 120000;
            view.camera = { lat, lon, altitude_m: Math.min(20000000, Math.max(200, altM)), heading_deg: 0, pitch_deg: -60 };
            addMark(lat, lon, `${lat.toFixed(3)}, ${lon.toFixed(3)}`, "cyan");
            return { ok: true, msg: `Flying to ${lat.toFixed(3)}, ${lon.toFixed(3)}` };
        }

        const key = q.toLowerCase();
        const place = PLACES[key];
        if (place) {
            view.camera = {
                lat: place.lat,
                lon: place.lon,
                altitude_m: Number.isFinite(maybeAltKm) && maybeAltKm > 0 ? maybeAltKm * 1000 : place.altitude_m,
                heading_deg: place.heading_deg,
                pitch_deg: place.pitch_deg
            };
            if (key !== "world" && key !== "india") {
                addMark(place.lat, place.lon, place.label, "amber");
            } else {
                postCurrentView();
            }
            return { ok: true, msg: `Flying to ${place.label}` };
        }

        view.annotations = [{ type: "pin", target: q, label: q.toUpperCase(), color: "cyan" }];
        postCurrentView();
        return { ok: true, msg: `Locating "${q}" in God's Eye View...` };
    }

    function statusSummary() {
        const active = view.layers.length ? view.layers.join(", ") : "none";
        const countLines = Object.entries(lastCounts)
            .map(([k, v]) => `  ${k}: ${v}`)
            .join("\n");
        return `GOD'S EYE VIEW: ${gevOnline ? "ONLINE" : "OFFLINE"}
MODE:   ${earthMode.toUpperCase()} (${expanded ? "EXPANDED" : "EARTH PANEL"})
URL:    ${gevUrl}
EMBED:  ${frameReady ? "CONNECTED" : "STANDBY"}
STYLE:  ${view.style.toUpperCase()}
MAP:    ${view.map}
LAYERS: ${active}${countLines ? "\nLIVE COUNTS:\n" + countLines : ""}`;
    }

    function runCommand(rawArgs) {
        const parts = String(rawArgs || "").trim().split(/\s+/).filter(Boolean);
        const sub = (parts[0] || "open").toLowerCase();
        const rest = parts.slice(1).join(" ");

        switch (sub) {
            case "open":
            case "show":
                open();
                return { ok: true, msg: "Expanded God's Eye View 3D Earth." };
            case "full":
            case "app":
                openFullApp();
                return { ok: true, msg: `Opening full God's Eye View at ${gevUrl}` };
            case "close":
            case "hide":
            case "dock":
                close();
                return { ok: true, msg: "Docked God's Eye View back to Earth panel." };
            case "orbit":
                setMode("orbit");
                return { ok: true, msg: "Switched Earth panel to Orbit globe." };
            case "3d":
                setMode("3d");
                return { ok: true, msg: "Switched Earth panel to live God's Eye 3D." };
            case "status":
                return { ok: true, msg: statusSummary() };
            case "style":
            case "shader":
                return setStyle(parts[1]);
            case "map":
                return setMap(parts[1]);
            case "layer": {
                const action = (parts[2] || "").toLowerCase();
                const on = action === "on" || action === "1" || action === "show"
                    ? true
                    : action === "off" || action === "0" || action === "hide"
                        ? false
                        : undefined;
                return setLayer(parts[1], on);
            }
            case "preset":
                return applyPreset(parts[1]);
            case "fly":
            case "goto": {
                if (parts.length >= 3 && !isNaN(Number(parts[1])) && !isNaN(Number(parts[2]))) {
                    return flyTo(`${parts[1]}, ${parts[2]}`, Number(parts[3]));
                }
                return flyTo(rest);
            }
            case "mark":
            case "pin": {
                if (parts.length >= 3) {
                    return addMark(parts[1], parts[2], parts.slice(3).join(" "));
                }
                return { ok: false, msg: "Usage: gev mark <lat> <lon> [label]" };
            }
            case "clear":
                return clearAll();
            case "help":
            default:
                return {
                    ok: true,
                    msg: `GOD'S EYE VIEW COMMANDS
gev | godseye          Expand live 3D Earth
gev close | dock       Dock back to Earth panel
gev orbit | gev 3d     Switch Orbit / 3D mode
gev full               Open full standalone app
gev status             Connection & live counts
gev style <mode>       normal | crt | nvg | flir | noir | anime
gev map <stack>        esri | osm | bing | labels | 3d
gev layer <id> [on|off] Toggle any live layer
gev preset <name>      global | air | naval | space | weather | hazard | intel | clear
gev fly <city|lat lon> Fly camera & pin target
gev mark <lat> <lon>   Drop pin annotation
gev clear              Clear layers & pins`
                };
        }
    }

    /* ---------- Wire DOM & AppBus ---------- */

    if (navBtn) navBtn.addEventListener("click", toggleExpand);
    if (expandBtn) expandBtn.addEventListener("click", toggleExpand);
    if (closeBtn) closeBtn.addEventListener("click", close);
    if (backdrop) backdrop.addEventListener("click", close);
    if (dockToggleBtn) dockToggleBtn.addEventListener("click", toggleDock);
    if (mode3dBtn) mode3dBtn.addEventListener("click", () => setMode("3d"));
    if (modeOrbitBtn) modeOrbitBtn.addEventListener("click", () => setMode("orbit"));
    if (fullAppBtn) fullAppBtn.addEventListener("click", openFullApp);
    if (flyInput) {
        flyInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                const q = flyInput.value.trim();
                if (q) flyTo(q);
                flyInput.value = "";
            }
        });
    }
    if (setGevUrl) setGevUrl.value = gevUrl;
    if (quickRow) {
        quickRow.addEventListener("click", (e) => {
            const st = e.target.closest("[data-gev-style]");
            if (st) { setStyle(st.getAttribute("data-gev-style")); return; }
            const pr = e.target.closest("[data-gev-preset]");
            if (pr) { applyPreset(pr.getAttribute("data-gev-preset")); return; }
            const ly = e.target.closest("[data-gev-layer]");
            if (ly) { toggleLayer(ly.getAttribute("data-gev-layer")); }
        });
    }

    if (window.NX) {
        NX.on("gev-cmd", (payload) => {
            const args = payload && payload.args !== undefined ? payload.args : "open";
            const res = runCommand(args);
            NX.emit("gev-reply", res, "terminal");
        });
        NX.on("gev-open", () => open());
        NX.on("gev-close", () => close());
    }

    buildDock();
    renderCounts([]);
    syncVisibility();
    startPolling();

    window.NXGEV = {
        open,
        close,
        toggleExpand,
        toggleDock,
        setMode,
        openFullApp,
        setUrl,
        getUrl: () => gevUrl,
        isOnline: () => gevOnline,
        setStyle,
        setMap,
        setLayer,
        applyPreset,
        flyTo,
        addMark,
        clearAll,
        runCommand,
        statusSummary,
        getView: () => ({ ...view, layers: [...view.layers] }),
        getCounts: () => ({ ...lastCounts })
    };
})();
