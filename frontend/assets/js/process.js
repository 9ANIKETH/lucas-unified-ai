/* =========================================================
   NEXUS — processes panel
   Fake process list mirroring eDEX-UI. Clicking the panel
   opens the full process table modal in the shell.
========================================================= */

(function () {
    "use strict";

    const reducedMotion =
        matchMedia("(prefers-reduced-motion: reduce)");

    const PROCNAMES = [
        "powershell.exe",
        "python.exe",
        "explorer.exe",
        "chrome.exe",
        "node.exe",
        "msedge.exe",
        "code.exe",
        "svchost.exe",
        "dwm.exe",
        "servicehost.exe",
        "terminal.exe",
        "orbitalops.exe"
    ];

    function fakeProcs(count) {
        const out = [];

        for (let i = 0; i < count; i++) {
            const pid = 1000 + Math.floor(Math.random() * 32000);
            const cpu = Math.random() * 42;
            const mem = Math.random() * 3.6;

            out.push({
                pid,
                name: PROCNAMES[Math.floor(Math.random() * PROCNAMES.length)],
                cpu: cpu.toFixed(1),
                mem: mem.toFixed(1),
                user: "Aniketh"
            });
        }

        return out;
    }

    function render() {
        const rows = fakeProcs(11);

        document.getElementById("procTable").innerHTML =
            rows.map((p) =>
                `<tr>
                    <td>${p.pid}</td>
                    <td>${p.name}</td>
                    <td>${p.mem}%</td>
                    <td>${p.cpu}%</td>
                </tr>`
            ).join("");
    }

    render();

    setInterval(() => {
        if (!document.hidden && !reducedMotion.matches) {
            render();
        }
    }, 2000);

    document.querySelector(".proc-table").addEventListener(
        "click",
        () => NX.emit("show-processes")
    );

    /* ---------- AppBus ---------- */

    NX.on("theme", (payload) => {
        NXHELP.applyTheme(payload.name);
    });

    NX.ready();
})();