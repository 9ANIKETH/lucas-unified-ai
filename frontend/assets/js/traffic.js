/* =========================================================
   LUCAS — Real Live Server / AI / Earth Telemetry Feed
   Replaces simulated packets with genuine request & latency
   logs from GET /api/logs on the unified LUCAS server.
========================================================= */

(function () {
    "use strict";

    const feed = document.getElementById("trafficFeed");
    const metaEl = document.getElementById("telemetryMeta");
    const MAX_LINES = 6;

    function renderEvents(data) {
        if (!feed) return;
        const events = (data && Array.isArray(data.events)) ? data.events.slice(0, MAX_LINES) : [];

        if (metaEl && data) {
            metaEl.textContent = `${data.earthProviders || 0} API · ${data.rssMB || 0} MB · UP ${data.uptimeSec || 0}s`;
        }

        if (!events.length) {
            const empty = document.createElement("div");
            empty.className = "line";
            empty.textContent = "Waiting for live server activity...";
            feed.replaceChildren(empty);
            return;
        }

        const frag = document.createDocumentFragment();
        events.forEach((ev) => {
            const div = document.createElement("div");
            div.className = "line";

            const t = document.createElement("span");
            t.className = "t";
            t.textContent = ev.time || "";

            const p = document.createElement("span");
            const tag = String(ev.tag || "SYS").toUpperCase();
            p.className = "p tag-" + tag.toLowerCase();
            p.textContent = tag.padEnd(5, " ");

            const i = document.createElement("span");
            i.className = "i";
            i.textContent = `${ev.method || "GET"}  ->  ${ev.path || "/"}`;

            const s = document.createElement("span");
            const status = Number(ev.status || 200);
            s.className = "s" + (status >= 400 ? " err" : "");
            s.textContent = `${ev.ms ?? 0}ms [${status}]`;

            div.append(t, p, i, s);
            frag.appendChild(div);
        });
        feed.replaceChildren(frag);
    }

    async function pollLogs() {
        try {
            const r = await fetch("/api/logs", { cache: "no-store" });
            if (!r.ok) return;
            const data = await r.json();
            if (data && data.ok) renderEvents(data);
        } catch {
            if (metaEl) metaEl.textContent = "SERVER OFFLINE";
        }
    }

    pollLogs();
    setInterval(() => {
        if (!document.hidden) pollLogs();
    }, 2000);

    /* ---------- AppBus ---------- */

    if (window.NX) {
        NX.on("theme", (payload) => {
            NXHELP.applyTheme(payload.name);
        });
        NX.ready();
    }
})();
