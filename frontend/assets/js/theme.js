/* =========================================================
   NEXUS — theme registry (v3 full-palette)
   Every theme is a complete professional colour system:
     --bg / --panel / --panel2   surfaces
     --cyan / --bright / --dim   text + primary accent
     --line                      borders
     --accent                    status / highlights
     --glow                      ambient radial glow
     --warn / --muted            alerts + secondary text
   The shell owns the pick and persists it; every panel page
   applies its selected theme through the AppBus "theme"
   event. JS-side renderers (globe / brain / binary) read the
   live palette from NXHELP.
========================================================= */

(function () {
    "use strict";

    const KEYS = [
        "--bg",
        "--panel",
        "--panel2",
        "--cyan",
        "--bright",
        "--dim",
        "--line",
        "--accent",
        "--glow",
        "--warn",
        "--muted"
    ];

    /* total-page background stays the fixed dark blue in every theme —
       only the content / accent colours follow the selected theme */
    const FIXED_BG = "#05121a";

    const THEMES = [
        {
            name: "blade",
            bg: "#05121a", panel: "#0a1d26", panel2: "#07151d",
            cyan: "#2fd3e8", bright: "#c9f5fa", dim: "#57929e",
            line: "#163f4a", accent: "#8bf7ff", glow: "#10394a",
            warn: "#ffc857", muted: "#3d5a63"
        },
        {
            name: "tron",
            bg: "#020c12", panel: "#061921", panel2: "#04121a",
            cyan: "#2ce6f5", bright: "#d2f6fa", dim: "#498f99",
            line: "#0d4650", accent: "#e8ea72", glow: "#0a4250",
            warn: "#f0c869", muted: "#2f5f68"
        },
        {
            name: "cyborg",
            bg: "#03120d", panel: "#07201a", panel2: "#051711",
            cyan: "#2de5b8", bright: "#c8f7ec", dim: "#479e89",
            line: "#12483c", accent: "#a396f0", glow: "#0f4236",
            warn: "#f0c869", muted: "#336355"
        },
        {
            name: "matrix",
            bg: "#021008", panel: "#06180f", panel2: "#04130b",
            cyan: "#34d982", bright: "#cef7de", dim: "#42855c",
            line: "#103c26", accent: "#9be07a", glow: "#0d301f",
            warn: "#f0c869", muted: "#316145"
        },
        {
            name: "navy",
            bg: "#040b16", panel: "#0a1a2e", panel2: "#071322",
            cyan: "#409dff", bright: "#d0eeff", dim: "#3f6f9e",
            line: "#16385c", accent: "#7de8ff", glow: "#123150",
            warn: "#ffc857", muted: "#2f5272"
        },
        {
            name: "nord",
            bg: "#101821", panel: "#16222e", panel2: "#121c26",
            cyan: "#88c0d0", bright: "#e5e9f0", dim: "#6d8f9e",
            line: "#2e4050", accent: "#a3be8c", glow: "#2a3c4c",
            warn: "#ebcb8b", muted: "#4c6272"
        },
        {
            name: "interstellar",
            bg: "#0e081a", panel: "#1c0f2e", panel2: "#150a24",
            cyan: "#c084fc", bright: "#f0e6ff", dim: "#8a6ba3",
            line: "#37245c", accent: "#ffc76a", glow: "#2a1745",
            warn: "#ffb86c", muted: "#5d4670"
        },
        {
            name: "apollo",
            bg: "#15090a", panel: "#221114", panel2: "#1a0d0f",
            cyan: "#ff8a4d", bright: "#ffd9c4", dim: "#a5735a",
            line: "#4a2a20", accent: "#ffd257", glow: "#41201a",
            warn: "#ffb054", muted: "#6e4a3e"
        },
        {
            name: "red",
            bg: "#140608", panel: "#260b10", panel2: "#1d080c",
            cyan: "#e6485c", bright: "#f7e6e8", dim: "#c48a91",
            line: "#5e1c26", accent: "#f08076", glow: "#4d131f",
            warn: "#f0c869", muted: "#9e666e"
        },
        {
            name: "chalkboard",
            bg: "#15161a", panel: "#1f2128", panel2: "#191b21",
            cyan: "#c9c2b8", bright: "#f4f0e8", dim: "#8a8378",
            line: "#3a3733", accent: "#ffb86c", glow: "#2c2a2e",
            warn: "#e6c07c", muted: "#6e685f"
        },
        {
            name: "aurora",
            bg: "#04131c", panel: "#0a2231", panel2: "#071a25",
            cyan: "#5ce1c8", bright: "#d8fff4", dim: "#4f8e86",
            line: "#1d524f", accent: "#b29cff", glow: "#1b4f50",
            warn: "#ffd166", muted: "#3c6865"
        },
        {
            name: "sakura",
            bg: "#180a13", panel: "#24111d", panel2: "#1c0d16",
            cyan: "#ff8fb3", bright: "#ffe9f0", dim: "#a86e85",
            line: "#52303f", accent: "#ffd76a", glow: "#4a1f30",
            warn: "#ffb86c", muted: "#6b4657"
        },
        {
            name: "moss",
            bg: "#080f0a", panel: "#12211a", panel2: "#0d1a14",
            cyan: "#8ecf9a", bright: "#e2f5e6", dim: "#6d8f7a",
            line: "#2c4a36", accent: "#e0b45c", glow: "#1d3a28",
            warn: "#ffc857", muted: "#4d6b57"
        },
        {
            name: "phantom",
            bg: "#0a0c10", panel: "#141821", panel2: "#0f1218",
            cyan: "#cfd8ea", bright: "#f2f6ff", dim: "#79869c",
            line: "#2a3444", accent: "#6ef0ff", glow: "#1a222e",
            warn: "#ffd166", muted: "#4c5666"
        }
    ];

    let currentName = "blade";
    let activeTheme = THEMES[0];

    function applyTheme(name) {
        const theme =
            THEMES.find((t) => t.name === name) || THEMES[0];

        currentName = theme.name;
        activeTheme = theme;

        const root = document.documentElement;

        KEYS.forEach((key) => {
            root.style.setProperty(key, theme[key.slice(2)]);
        });

        root.style.setProperty("--bg", FIXED_BG);

        root.setAttribute("data-theme", currentName);

        return theme;
    }

    function next(name) {
        const index = THEMES.findIndex((t) => t.name === name);
        return THEMES[(index + 1) % THEMES.length].name;
    }

    /* hex -> "rgba(r, g, b, a)" for canvas / overlay work */
    function rgba(hex, alpha) {
        const h = String(hex).replace(/^#/, "");

        if (h.length !== 6) return "rgba(255,255,255," + alpha + ")";

        const r = parseInt(h.slice(0, 2), 16);
        const g = parseInt(h.slice(2, 4), 16);
        const b = parseInt(h.slice(4, 6), 16);

        return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
    }

    /* hex -> {r,g,b} 0..255 */
    function rgb(hex) {
        const h = String(hex).replace(/^#/, "");

        if (h.length !== 6) return { r: 255, g: 255, b: 255 };

        return {
            r: parseInt(h.slice(0, 2), 16),
            g: parseInt(h.slice(2, 4), 16),
            b: parseInt(h.slice(4, 6), 16)
        };
    }

    /* blend two hex colors; t 0..1 (t=0 -> a, t=1 -> b) */
    function mix(a, b, t) {
        const A = rgb(a);
        const B = rgb(b);
        const k = Math.max(0, Math.min(1, Number(t) || 0));

        return "#" +
            [A.r, A.g, A.b]
                .map((v, i) => {
                    const channels = [B.r, B.g, B.b];
                    const m = Math.round(v + (channels[i] - v) * k);
                    return m.toString(16).padStart(2, "0");
                })
                .join("");
    }

    window.NXHELP = {
        THEMES: THEMES,
        PALETTES: THEMES,
        get current() {
            return currentName;
        },
        active() {
            return activeTheme;
        },
        applyTheme,
        next,
        rgba,
        rgb,
        mix
    };
})();