/* =========================================================
   NEXUS — virtual keyboard panel
   Renders the US-QWERTY matrix and forwards every press to
   the terminal panel through AppBus. Physical keys only
   light up locally (the terminal iframe handles real input).
========================================================= */

(function () {
    "use strict";

    const rows = [

        [
            "Escape", "1", "2", "3", "4", "5",
            "6", "7", "8", "9", "0", "-", "=",
            "Backspace"
        ],

        [
            "Tab", "q", "w", "e", "r", "t", "y",
            "u", "i", "o", "p", "[", "]", "\\"
        ],

        [
            "CapsLock", "a", "s", "d", "f", "g",
            "h", "j", "k", "l", ";", "'", "Enter"
        ],

        [
            "Shift", "z", "x", "c", "v", "b",
            "n", "m", ",", ".", "/", "ArrowUp",
            "Shift"
        ],

        [
            "Control", "Alt", " ", "Alt",
            "Control", "ArrowLeft",
            "ArrowDown", "ArrowRight"
        ]
    ];

    const keyLabels = {
        Escape: "ESC",
        Backspace: "BACK",
        Tab: "TAB",
        CapsLock: "CAPS",
        Enter: "ENTER",
        Shift: "SHIFT",
        Control: "CTRL",
        Alt: "ALT",
        " ": "SPACE",
        ArrowUp: "↑",
        ArrowDown: "↓",
        ArrowLeft: "←",
        ArrowRight: "→"
    };

    const host = document.getElementById("keyboard");
    const keyButtons = [];

    function flashKey(button) {
        button.classList.add("pressed");

        clearTimeout(button.releaseTimer);

        button.releaseTimer = setTimeout(() => {
            button.classList.remove("pressed");
        }, 140);
    }

    rows.forEach((keys) => {

        const row = document.createElement("div");
        row.className = "key-row";

        keys.forEach((key) => {

            const button = document.createElement("button");

            button.type = "button";

            button.className =
                "key" +
                (key === " " ? " space" : key.length > 1 ? " wide" : "");

            button.textContent = keyLabels[key] || key.toUpperCase();

            button.setAttribute(
                "aria-label",
                key === " " ? "Space" : key
            );

            button.addEventListener(
                "pointerdown",
                (event) => event.preventDefault()
            );

            button.addEventListener("click", () => {
                flashKey(button);
                NX.emit("key", { key });
            });

            row.appendChild(button);

            keyButtons.push({ key, button });
        });

        host.appendChild(row);
    });

    /* ---------- physical key flash ---------- */

    document.addEventListener("keydown", (event) => {
        if (event.repeat) return;

        keyButtons.forEach(({ key, button }) => {
            if (key.toLowerCase() === event.key.toLowerCase()) {
                flashKey(button);
            }
        });
    });

    /* ---------- AppBus ---------- */

    NX.on("theme", (payload) => {
        NXHELP.applyTheme(payload.name);
    });

    NX.ready();
})();