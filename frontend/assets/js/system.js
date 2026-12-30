/* =========================================================
   NEXUS — system telemetry panel
   Compact single-view telemetry: CPU / RAM / GPU / WEB /
   process list. Real battery when available. Serves
   "get-uptime".
========================================================= */

(function () {
    "use strict";

    const $ = function (id) {
        return document.getElementById(id);
    };

    const started = Date.now();
    const reducedMotion =
        matchMedia("(prefers-reduced-motion: reduce)");

    let uptimeText = "00:00:00";
    let packets = 0;

    /* ---------- logical cores ---------- */

    $("threads").textContent =
        navigator.hardwareConcurrency || "N/A";

    /* ---------- process list ---------- */

    const PROC_NAMES = [
        "LUCAS CORE",
        "RENDER FX",
        "NEURAL SYNC",
        "STREAM FETCH"
    ];

    const procs = PROC_NAMES.map((name) => {
        const node = document.createElement("div");

        node.className = "proc";
        node.innerHTML =
            `<span>${name}</span><b>0%</b><i><em></em></i>`;

        $("procList").appendChild(node);

        return {
            b: node.querySelector("b"),
            fill: node.querySelector("em"),
            pct: 10
        };
    });

    /* ---------- uptime ---------- */

    const pad = (n) => String(n).padStart(2, "0");

    function updateUptime() {
        const s = Math.floor((Date.now() - started) / 1000);

        uptimeText = [
            Math.floor(s / 3600),
            Math.floor(s / 60) % 60,
            s % 60
        ].map(pad).join(":");

        $("uptime").textContent = uptimeText;
    }

    /* ---------- telemetry ---------- */

    function updateTelemetry() {
        const cpu = Math.round(18 + Math.random() * 27);
        const memory = (5 + Math.random() * .8).toFixed(1);
        const gpu = Math.round(8 + Math.random() * 24);
        const dl = (2.2 + Math.random() * 3.8).toFixed(1);
        const up = (.4 + Math.random() * 1.4).toFixed(1);

        $("cpu").textContent = cpu;
        $("cpuMeter").style.width = cpu + "%";

        $("memory").textContent = memory;
        $("memoryMeter").style.width =
            (Number(memory) / 16 * 100) + "%";

        $("gpu").textContent = gpu;
        $("gpuMeter").style.width = gpu + "%";

        $("vram").textContent =
            (8 + Math.random() * 1.2).toFixed(1);

        $("dlRate").textContent = dl;
        $("upRate").textContent = up;
        $("webMeter").style.width = (Number(dl) / 8 * 100) + "%";

        $("latency").textContent =
            (28 + Math.round(Math.random() * 40));

        packets += Math.round(90 + Math.random() * 200);
        $("packets").textContent =
            packets.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " PKT";

        procs.forEach((node) => {
            node.pct = Math.max(6, Math.min(90,
                node.pct + Math.round(Math.random() * 18 - 9)));

            node.b.textContent = node.pct + "%";
            node.fill.style.width = node.pct + "%";
        });
    }

    /* ---------- battery (real) ---------- */

    const powerEl = $("power");

    function initBattery() {
        if (!navigator.getBattery) {
            powerEl.textContent = "SIM / CHG";
            return;
        }

        navigator.getBattery().then((battery) => {
            const render = () => {
                const pct = Math.round(battery.level * 100);
                const mode =
                    battery.charging
                        ? "CHG"
                        : "BATT";
                powerEl.textContent = pct + "% " + mode;
            };

            render();

            battery.addEventListener("levelchange", render);
            battery.addEventListener("chargingchange", render);
        }).catch(() => {
            powerEl.textContent = "N/A";
        });
    }

    /* ---------- start ---------- */

    updateUptime();
    updateTelemetry();
    initBattery();

    setInterval(() => {
        if (!document.hidden) updateUptime();
    }, 1000);

    setInterval(() => {
        if (!document.hidden && !reducedMotion.matches) {
            updateTelemetry();
        }
    }, 1600);

    /* ---------- AppBus ---------- */

    NX.on("get-uptime", () => {
        NX.emit("uptime", { value: uptimeText });
    });

    NX.on("theme", (payload) => {
        NXHELP.applyTheme(payload.name);
    });

    NX.ready();
})();