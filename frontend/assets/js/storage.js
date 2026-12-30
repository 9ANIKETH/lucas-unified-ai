/* =========================================================
   NEXUS — storage panel
   Virtual disk summary. Sits between SYSTEM and PROCESSES.
========================================================= */

(function () {
    "use strict";

    NX.on("theme", (payload) => {
        NXHELP.applyTheme(payload.name);
    });

    NX.ready();
})();