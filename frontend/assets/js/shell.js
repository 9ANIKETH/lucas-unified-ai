/* =========================================================
   NEXUS — shell controller
   Boot sequence, theme picker, settings/fuzzy/process/image
   overlays, fullscreen, clock, and AppBus routing.
========================================================= */

(function () {
    "use strict";

    const $ = function (id) {
        return document.getElementById(id);
    };

    /* ---------- settings store ---------- */

    const KEY = "nexus3";

    function defaults() {
        return {
            theme: "blade",
            clockHours: 24,
            audio: true,
            nointro: false,
            termFontSize: 13,
            allowWindowed: true,
            keyboard: true
        };
    }

    function loadStore() {
        try {
            const raw = JSON.parse(localStorage.getItem(KEY));
            return Object.assign(defaults(), raw || {});
        } catch (e) {
            return defaults();
        }
    }

    const STORE = loadStore();

    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(STORE));
        } catch (e) { }
    }

/* ---------- register child panels ---------- */

    const frames = document.querySelectorAll("iframe[data-panel]");

    frames.forEach((frame) => {
        NX.register(frame.getAttribute("data-panel"), frame);
    });

    $("sessionStatus").textContent =
        "ONLINE · " + frames.length + " MODULES";

    /* ---------- AppBus routing ---------- */

    NX.forward("key", "terminal");
    NX.forward("open", "terminal");
    NX.forward("open-file", "terminal");
    NX.forward("execute", "terminal");
    NX.forward("get-uptime", "system");
    NX.forward("uptime", "terminal");
    NX.forward("rotate", "globe");
    NX.forward("stop", "globe");
    NX.forward("resume", "globe");
    NX.forward("earth", "globe");
    NX.forward("fs-goto", "files");
    NX.forward("gpu", "terminal");
    NX.forward("get-gpu", "gpu");
    NX.forward("ai-work", "brain");
    NX.forward("ai-idle", "brain");
    NX.forward("speak", "brain");
    NX.forward("speak-state", "brain");
    NX.forward("voice-interim", "terminal");
    NX.forward("voice-final", "terminal");
    NX.forward("voice-state", "terminal");

    /* ---------- theme ---------- */

    const themeList = $("themeList");

    function buildPicker() {
        NXHELP.THEMES.forEach((theme) => {
            const btn = document.createElement("button");

            btn.type = "button";
            btn.setAttribute("data-theme", theme.name);

            const swatch = document.createElement("span");
            swatch.className = "swatch";
            swatch.style.background =
                `linear-gradient(135deg, ${theme.bg} 0%, ${theme.cyan} 48%, ${theme.accent} 100%)`;

            const name = document.createElement("span");
            name.textContent = theme.name.toUpperCase();

            btn.appendChild(swatch);
            btn.appendChild(name);

            btn.addEventListener("click", () => {
                setTheme(theme.name);
                $("themePicker").classList.remove("open");
            });

            themeList.appendChild(btn);
        });

        const actions = document.createElement("div");
        actions.className = "picker-actions";

        const cycleBtn = document.createElement("button");
        cycleBtn.type = "button";
        cycleBtn.id = "themeCycleBtn";
        cycleBtn.textContent = "AUTO CYCLE ▶";

        cycleBtn.addEventListener("click", toggleCycle);

        actions.appendChild(cycleBtn);
        $("themePicker").appendChild(actions);
    }

    /* ---------- themed sweep + auto-cycle ---------- */

    function sweep(name) {
        const el = $("themeSweep");

        if (!el) return;

        const t = NXHELP.THEMES.find((x) => x.name === name);

        el.style.background =
            "radial-gradient(ellipse at 50% 40%, " +
            NXHELP.rgba(t.accent, 0.55) + " 0%, " +
            NXHELP.rgba(t.cyan, 0.32) + " 16%, transparent 70%)";

        el.classList.remove("on");
        void el.offsetWidth;
        el.classList.add("on");

        clearTimeout(el._t);
        el._t = setTimeout(() => el.classList.remove("on"), 740);
    }

    let cycleTimer = null;

    function toggleCycle() {
        if (cycleTimer) {
            clearInterval(cycleTimer);
            cycleTimer = null;
            $("themeCycleBtn").textContent = "AUTO CYCLE ▶";
            return;
        }

        $("themeCycleBtn").textContent = "AUTO CYCLE ■ ON";

        cycleTimer = setInterval(() => {
            setTheme(NXHELP.next(NXHELP.current));
        }, 2600);
    }

    function syncPicker() {
        themeList.querySelectorAll("button").forEach((btn) => {
            btn.classList.toggle(
                "active",
                btn.getAttribute("data-theme") === NXHELP.current
            );
        });
    }

    function setTheme(name) {
        if (!NXHELP.THEMES.some((t) => t.name === name)) return;

        NXHELP.applyTheme(name);
        STORE.theme = name;
        save();
        NXAUDIO.play("theme");

        const metaColor =
            document.querySelector('meta[name="theme-color"]');
        if (metaColor) {
            metaColor.content = NXHELP.active().bg;
        }

        sweep(name);

        NX.emit("theme", { name });

        syncPicker();
    }

    NX.on("theme-next", () => setTheme(NXHELP.next(NXHELP.current)));
    NX.on("theme-select", (payload) => setTheme(payload.name));

    /* a panel that mounts late still needs the current theme */
    NX.on("ready", (payload) => {
        if (payload && payload.page) {
            NX.emit("theme", { name: NXHELP.current }, payload.page);
        }
    });

    $("themeButton").addEventListener("click", (event) => {
        event.stopPropagation();
        $("themePicker").classList.toggle("open");
    });

    /* ---------- overlays ---------- */

    document.addEventListener("click", (event) => {
        const picker = $("themePicker");

        if (picker.classList.contains("open") &&
            !picker.contains(event.target) &&
            event.target !== $("themeButton")) {
            picker.classList.remove("open");
        }
    });

    function openOverlay(id) {
        closeOverlays();
        $(id).classList.add("open");
    }

    function closeOverlays() {
        document.querySelectorAll(".overlay.open").forEach((o) => {
            o.classList.remove("open");
        });
    }

    document.querySelectorAll("[data-close]").forEach((btn) => {
        btn.addEventListener("click", () => {
            $(btn.getAttribute("data-close")).classList.remove("open");
        });
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            closeOverlays();
            if (window.NXGEV && window.NXGEV.close) window.NXGEV.close();
            $("themePicker").classList.remove("open");
        }
    });

    /* ---------- fullscreen ---------- */

    async function toggleFullscreen() {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else {
                await document.documentElement.requestFullscreen();
            }
        } catch (e) {
            console.error("Fullscreen blocked:", e);
        }
    }

    NX.on("fullscreen", () => toggleFullscreen());

    $("fullscreenButton").addEventListener("click", toggleFullscreen);

    /* ---------- clock ---------- */

    const pad = (n) => String(n).padStart(2, "0");

    function updateClock() {
        const now = new Date();
        let hours = now.getHours();
        let suffix = "";

        if (STORE.clockHours === 12) {
            suffix = hours >= 12 ? " PM" : " AM";
            hours = hours % 12 || 12;
        }

        $("clock").textContent =
            `${pad(hours)}:${pad(now.getMinutes())}:${pad(now.getSeconds())}${suffix}`;

        $("date").textContent =
            now
                .toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "2-digit"
                })
                .toUpperCase();
    }

    updateClock();

    setInterval(() => {
        if (!document.hidden) updateClock();
    }, 1000);

    document.addEventListener("visibilitychange", () => updateClock());

    /* ---------- architectural boot intro ---------- */

    const BOOT_STAGES = [
        { pct: 18, chip: 0, label: "INITIALIZING CORE KERNEL",     meta: "Unified single-server runtime v4.1.0 ready" },
        { pct: 38, chip: 1, label: "CALIBRATING MIRROR OPTICS",    meta: "Smoked obsidian glass & 14 balanced palettes" },
        { pct: 60, chip: 2, label: "MOUNTING 3D EARTH ENGINE",     meta: "Cesium WebGL2 · 39 live layers · auto GPU tier" },
        { pct: 80, chip: 3, label: "LINKING OSINT TELEMETRY",      meta: "41 live API providers · security guards armed" },
        { pct: 94, chip: 4, label: "ARMING VOICE & AI MATRIX",     meta: "Gemini chat + multilingual male voice control" },
        { pct: 100, chip: 4, label: "SYSTEM ONLINE",               meta: "Welcome, operator." }
    ];

    const bootLogEl = $("bootLog");
    const bootStageEl = $("bootStage");
    const bootPctEl = $("bootPct");
    const bootFillEl = $("bootFill");
    const bootTimers = [];
    let bootFinished = false;

    function runBoot() {
        const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (STORE.nointro || reduced) {
            finishBoot(true);
            return;
        }

        const chips = Array.from(document.querySelectorAll("#bootChips .boot-chip"));
        NXAUDIO.play("granted");

        BOOT_STAGES.forEach((step, i) => {
            bootTimers.push(
                setTimeout(() => {
                    if (bootFinished) return;
                    if (bootStageEl) bootStageEl.textContent = step.label;
                    if (bootPctEl) bootPctEl.textContent = step.pct + "%";
                    if (bootFillEl) bootFillEl.style.width = step.pct + "%";
                    if (bootLogEl) bootLogEl.textContent = step.meta;
                    chips.forEach((el, ci) => {
                        if (ci <= step.chip) el.classList.add("on");
                    });
                    if (i === BOOT_STAGES.length - 1) {
                        NXAUDIO.play("granted");
                        bootTimers.push(setTimeout(() => finishBoot(false), 420));
                    } else {
                        NXAUDIO.play("stdout");
                    }
                }, 140 + i * 380)
            );
        });
    }

    function finishBoot(instant) {
        if (bootFinished) return;
        bootFinished = true;
        bootTimers.forEach((t) => clearTimeout(t));
        bootTimers.length = 0;

        const screen = $("bootScreen");
        if (!screen) return;

        screen.classList.add("gone");

        setTimeout(() => {
            screen.remove();
        }, instant ? 20 : 580);
    }

    $("bootSkip").addEventListener("click", () => finishBoot(true));
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !bootFinished) finishBoot(true);
    });

    /* ---------- settings ---------- */

    function initSettings() {
        const themeSelect = $("setTheme");

        NXHELP.THEMES.forEach((theme) => {
            const opt = document.createElement("option");
            opt.value = theme.name;
            opt.textContent = theme.name;
            themeSelect.appendChild(opt);
        });

        themeSelect.value = STORE.theme;
        $("setHours").value = String(STORE.clockHours);
        $("setAudio").checked = STORE.audio;
        $("setIntro").checked = !STORE.nointro;
        $("setFont").value = STORE.termFontSize;
        $("setWindowed").checked = STORE.allowWindowed;

        $("settingsButton").addEventListener("click", () => {
            openOverlay("settingsOverlay");
        });

        $("settingsSave").addEventListener("click", () => {
            STORE.theme = themeSelect.value;
            STORE.clockHours = Number($("setHours").value);
            STORE.audio = $("setAudio").checked;
            STORE.nointro = !$("setIntro").checked;
            STORE.termFontSize = Number($("setFont").value) || 13;
            STORE.allowWindowed = $("setWindowed").checked;

            save();
            NXAUDIO.set(STORE.audio);
            if (window.NXVOICE && window.NXVOICE.syncSpeaker) window.NXVOICE.syncSpeaker();
            const gevInput = $("setGevUrl");
            if (gevInput && window.NXGEV && window.NXGEV.setUrl) window.NXGEV.setUrl(gevInput.value);
            setTheme(STORE.theme);
            updateClock();
            closeOverlays();
        });

        $("settingsReload").addEventListener("click", () => {
            location.reload();
        });
    }

    /* ---------- shortcuts overlay ---------- */

    function openShortcuts() {
        openOverlay("shortcutsOverlay");
    }

    /* ---------- fuzzy finder ---------- */

    const FUZZY_COMMANDS = [
        "help", "clear", "ls", "open", "cat", "cd",
        "whoami", "date", "uptime", "gpu", "sysinfo",
        "whoami", "date", "uptime", "echo", "theme", "fullscreen",
        "sysinfo", "ping", "neofetch", "about", "earth", "rotate", "stop"
    ];

    function fuzzyItems() {
        const out = [];

        NXFS.walk().forEach((item) => {
            out.push({
                label: item.name,
                sub: "C:\\" + item.path,
                kindLabel: item.kind === "theme" ? "THEME" :
                    item.kind === "img" ? "IMG" :
                        item.ref.dir ? "DIR" : "FILE",
                type: "fs",
                kind: item.kind,
                name: item.name,
                path: item.path
            });
        });

        FUZZY_COMMANDS.forEach((cmd) => {
            out.push({
                label: cmd,
                sub: "shell command",
                kindLabel: "CMD",
                type: "cmd"
            });
        });

        return out;
    }

    const fuzzItems = fuzzyItems();
    let fuzzHover = 0;

    function renderFuzzy(query) {
        const q = query.toLowerCase();
        const list = $("fuzzyList");

        list.replaceChildren();

        const matches = fuzzItems.filter((it) =>
            (it.label + " " + it.sub).toLowerCase().includes(q)
        ).slice(0, 28);

        if (!matches.length) {
            const empty = document.createElement("div");
            empty.className = "fuzzy-item";
            empty.textContent = "No matches.";
            list.appendChild(empty);
            return;
        }

        fuzzHover = 0;

        matches.forEach((it, i) => {

            const row = document.createElement("div");

            row.className = "fuzzy-item" + (i === 0 ? " hover" : "");
            row.innerHTML = "";
            row.setAttribute("data-i", i);

            const label = document.createElement("span");
            label.textContent = it.label;

            const kind = document.createElement("span");
            kind.className = "kind";
            kind.textContent = it.kindLabel;

            row.appendChild(label);
            row.appendChild(kind);

            row.addEventListener("dblclick", () => actFuzzy(it));

            row.addEventListener("click", () => actFuzzy(it));

            list.appendChild(row);
        });

        rehover();
    }

    function rehover() {
        const list = $("fuzzyList");

        list.querySelectorAll(".fuzzy-item").forEach((row) => {
            row.classList.toggle("hover", Number(row.getAttribute("data-i")) === fuzzHover);
        });

        const current = list.querySelector(".fuzzy-item.hover");
        if (current) current.scrollIntoView({ block: "nearest" });
    }

    function actFuzzy(it) {
        closeOverlays();

        if (it.type === "cmd") {
            NX.emit("execute", { cmd: it.label });
            return;
        }

        if (it.kind === "theme") {
            setTheme(it.name);
            NX.emit("fs-goto", { path: it.path.replace("\\" + it.name, "") });
            return;
        }

        if (it.kind === "img") {
            $("imageStage").innerHTML = "";
            openImage(it.name);
            return;
        }

        if (it.ref && it.ref.dir) {
            NX.emit("fs-goto", { path: it.path });
            return;
        }

        NX.emit("execute", { cmd: "open " + it.path });
    }

    NX.on("open-fuzzy", () => {
        openOverlay("fuzzyOverlay");
        renderFuzzy("");
        const input = $("fuzzyInput");
        input.value = "";
        setTimeout(() => input.focus(), 50);
    });

    $("fuzzyInput").addEventListener("input", (event) => {
        renderFuzzy(event.target.value);
    });

    $("fuzzyInput").addEventListener("keydown", (event) => {
        const list = $("fuzzyList");
        const count = list.querySelectorAll(".fuzzy-item").length;

        if (event.key === "ArrowDown") {
            event.preventDefault();
            fuzzHover = Math.min(fuzzHover + 1, count - 1);
            rehover();
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            fuzzHover = Math.max(fuzzHover - 1, 0);
            rehover();
        } else if (event.key === "Enter") {
            event.preventDefault();
            const current = list.querySelector(".fuzzy-item.hover");
            if (current) current.click();
        }
    });

    /* ---------- process modal ---------- */

    const PROCNAMES = [
        "powershell.exe", "python.exe", "explorer.exe", "chrome.exe",
        "node.exe", "msedge.exe", "code.exe", "svchost.exe",
        "dwm.exe", "servicehost.exe", "terminal.exe", "orbitalops.exe"
    ];

    function fakeProcs(count) {
        const out = [];

        for (let i = 0; i < count; i++) {
            out.push({
                pid: 1000 + Math.floor(Math.random() * 32000),
                name: PROCNAMES[Math.floor(Math.random() * PROCNAMES.length)],
                cpu: Math.random() * 42,
                mem: Math.random() * 3.6,
                user: "Aniketh",
                state: Math.random() > .88 ? "BLOCKED" : "RUNNING"
            });
        }

        return out.sort((a, b) => a.cpu - b.cpu).reverse();
    }

    const processTimers = [];

    function renderProcesses() {
        const table = $("processTable");

        table.innerHTML = fakeProcs(16).map((p) =>
            `<tr>
                <td>${p.pid}</td>
                <td>${p.name}</td>
                <td>${p.user}</td>
                <td>${p.cpu.toFixed(1)}</td>
                <td>${p.mem.toFixed(1)}</td>
                <td>${p.state}</td>
            </tr>`
        ).join("");
    }

    NX.on("show-processes", () => {
        openOverlay("processOverlay");
        renderProcesses();

        processTimers.forEach((t) => clearInterval(t));
        processTimers.length = 0;

        processTimers.push(
            setInterval(() => {
                if ($("processOverlay").classList.contains("open")) {
                    renderProcesses();
                }
            }, 1000)
        );
    });

    /* ---------- image preview ---------- */

    const PRETEXTS = [
        "ORBITAL CAPTURE", "UPLINK FRAME", "REMOTE SENSOR", "SCAN RESULT"
    ];

    function openImage(name) {
        const stage = $("imageStage");

        stage.replaceChildren();

        const accent =
            getComputedStyle(document.documentElement)
                .getPropertyValue("--cyan").trim() || "#76edff";

        const theme = NXHELP.active();
        const deep = NXHELP.mix(theme.bg, theme.panel, 0.55);

        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 440 240");

        svg.innerHTML = `
            <defs>
                <radialGradient id="imgGlow" cx="50%" cy="45%" r="55%">
                    <stop offset="0%" stop-color="${accent}" stop-opacity="0.45"/>
                    <stop offset="60%" stop-color="${deep}"/>
                    <stop offset="100%" stop-color="${theme.bg}"/>
                </radialGradient>
            </defs>
            <rect width="440" height="240" fill="${theme.bg}"/>
            <circle cx="220" cy="116" r="78" fill="url(#imgGlow)"/>
            <ellipse cx="220" cy="116" rx="78" ry="24" fill="none" stroke="${accent}" stroke-opacity="0.35"/>
            <circle cx="196" cy="98" r="9" fill="${accent}" fill-opacity="0.9"/>`;

        const title = document.createElement("small");
        title.textContent =
            PRETEXTS[Math.floor(Math.random() * PRETEXTS.length)] +
            " / " + name.toUpperCase();

        stage.appendChild(svg);
        stage.appendChild(title);

        openOverlay("imageOverlay");
    }

    NX.on("preview-image", (payload) => openImage(payload.name));

    /* ---------- shell-level shortcuts ---------- */

    document.addEventListener("keydown", (event) => {
        if (event.ctrlKey && event.key.toLowerCase() === "p") {
            event.preventDefault();
            $("themePicker").classList.remove("open");
            NX.emit("open-fuzzy");
        }

        if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "s") {
            event.preventDefault();
            openOverlay("settingsOverlay");
        }

        if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "h") {
            event.preventDefault();
            openShortcuts();
        }

        if (event.key === "F11") {
            event.preventDefault();
            toggleFullscreen();
        }
    });

    /* ---------- 10s keep-alive ping (keeps cloud instance warm) ---------- */

    function startClientKeepAlive() {
        if (location.protocol !== "http:" && location.protocol !== "https:") return;
        const ping = () => {
            fetch("/api/health?ka=1", { cache: "no-store" }).catch(() => { });
        };
        setInterval(ping, 10000);
    }

    /* ---------- init ---------- */

    buildPicker();
    setTheme(STORE.theme);
    initSettings();
    runBoot();
    startClientKeepAlive();
})();