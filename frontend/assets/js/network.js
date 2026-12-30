/* =========================================================
   NEXUS — network panel
   Simulated download / upload / latency, activity bars and
   up/down sparkline charts.
========================================================= */

(function () {
    "use strict";

    const $ = function (id) {
        return document.getElementById(id);
    };

    const reducedMotion =
        matchMedia("(prefers-reduced-motion: reduce)");

    for (let i = 0; i < 28; i++) {
        $("activity").appendChild(document.createElement("i"));
    }

    /* ---------- sparkline charts ---------- */

    const downCanvas = $("downChart");
    const upCanvas = $("upChart");
    const downSeries = new Array(64).fill(80);
    const upSeries = new Array(64).fill(12);

    function drawChart(canvas, series, color, mirror) {
        if (!canvas || !canvas.getContext) return;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = canvas.clientWidth || 300;
        const h = canvas.clientHeight || 40;

        if (canvas.width !== Math.round(w * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const max = 120;
        const step = w / (series.length - 1);

        ctx.beginPath();
        series.forEach((v, i) => {
            const x = i * step;
            const y = mirror
                ? 3 + (v / max) * (h - 8)
                : h - 3 - (v / max) * (h - 8);

            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });

        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.globalAlpha = 0.07;
        ctx.fillStyle = color;
        ctx.lineTo(w, mirror ? 0 : h);
        ctx.lineTo(0, mirror ? 0 : h);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = 1;
    }

    function redrawCharts() {
        const cyan =
            getComputedStyle(document.documentElement)
                .getPropertyValue("--cyan").trim() || "#76edff";

        drawChart(downCanvas, downSeries, cyan, false);
        drawChart(upCanvas, downSeries, cyan, true);
    }

    /* ---------- telemetry ---------- */

    function updateTelemetry() {
        const down = (70 + Math.random() * 24).toFixed(1);
        const up = (9 + Math.random() * 8).toFixed(1);

        $("download").textContent = down;
        $("upload").textContent = up;
        $("latency").textContent = Math.round(12 + Math.random() * 12);

        [...$("activity").children].forEach((node) => {
            node.style.opacity = .15 + Math.random() * .85;
        });

        downSeries.push(Number(down));
        downSeries.shift();

        upSeries.push(Number(up));
        upSeries.shift();

        redrawCharts();
    }

    updateTelemetry();

    setInterval(() => {
        if (!document.hidden && !reducedMotion.matches) {
            updateTelemetry();
        }
    }, 1800);

    /* ---------- AppBus ---------- */

    NX.on("theme", (payload) => {
        NXHELP.applyTheme(payload.name);
        redrawCharts();
    });

    NX.ready();
})();