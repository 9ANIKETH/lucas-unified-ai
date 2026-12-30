/* =========================================================
   LUCAS — GPU probe
   Requests a WebGL2 (high-performance) context so the
   browser hands the work to the discrete GPU when present.
   Surfaces the active renderer into the #gpuBadge element
   and answers "gpu" queries from the terminal over the bus.
========================================================= */

(function () {
    "use strict";

    function requestContext(preference) {
        try {
            const probe = document.createElement("canvas");

            return (
                probe.getContext("webgl2", {
                    powerPreference: preference,
                    failIfMajorPerformanceCaveat: true
                }) ||
                probe.getContext("webgl", {
                    powerPreference: preference,
                    failIfMajorPerformanceCaveat: true
                })
            );
        } catch (error) {
            return null;
        }
    }

    function probe() {
        const gl = requestContext("high-performance") ||
            requestContext("default");

        if (!gl) {
            return {
                kind: "CPU",
                renderer: "software fallback",
                version: "no WebGL context",
                note: "browser graphics acceleration is off"
            };
        }

        const dbg = gl.getExtension("WEBGL_debug_renderer_info");

        const renderer = dbg
            ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
            : String(gl.getParameter(gl.RENDERER));

        return {
            kind: typeof WebGL2RenderingContext !== "undefined" &&
                gl instanceof WebGL2RenderingContext
                ? "WEBGL2"
                : "WEBGL",
            renderer: renderer,
            version: String(gl.getParameter(gl.VERSION)),
            note: "hardware accelerated"
        };
    }

    const info = probe();

    window.NXGPU = info;

    /* short adapter name for the status row */
    function shortAdapter(renderer) {
        const match = renderer.match(/NVIDIA( GeForce RTX[\w ]*)?|AMD Radeon[\w ]*|Intel\(R\) (UHD|Iris)[\w ]*/i);

        if (!match) return renderer.slice(0, 28);

        const name = match[0]
            .replace(/GeForce RTX/, "RTX")
            .replace(/Radeon/, "RX");

        return name.slice(0, 30);
    }

    const badge = document.getElementById("gpuBadge");

    if (badge) {
        badge.textContent =
            info.kind === "CPU"
                ? "GPU SOFTWARE FALLBACK"
                : `${shortAdapter(info.renderer).toUpperCase()} / ${info.kind}`;

        badge.title = `${info.renderer}\n${info.version}`;
        badge.classList.toggle("gpu-off", info.kind === "CPU");
    }

    /* answer terminal "gpu" */
    NX.on("get-gpu", () => {
        NX.emit("gpu", info);
    });
})();