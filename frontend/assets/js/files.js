/* =========================================================
   NEXUS — file explorer panel
   Navigable virtual filesystem (dirs, disks, back).
   Interacts with terminal / globe / theme through AppBus.
========================================================= */

(function () {
    "use strict";

    const $ = function (id) {
        return document.getElementById(id);
    };

    const host = $("files");
    const pathEl = $("fsPath");

    const ROOT_PARTS = ["Users", "Aniketh", "Desktop", "AI_UI"];

    let parts = ROOT_PARTS.slice();
    let viewingDisks = false;

    const folderIcon =
        `<svg viewBox="0 0 32 26">
<path d="M2 7V3h11l3 4h14v16H2Z"/>
<path d="M2 9h28"/>
</svg>`;

    const fileIcon =
        `<svg viewBox="0 0 32 26">
<path d="M8 2h11l6 6v16H8Z"/>
<path d="M19 2v7h6M12 14h9M12 18h9"/>
</svg>`;

    const themeIcon =
        `<svg viewBox="0 0 32 26">
<circle cx="12" cy="13" r="7"/>
<circle cx="23" cy="9" r="7" opacity=".55"/>
</svg>`;

    function displayPath() {
        return viewingDisks
            ? "C:\\"
            : "C:\\" + parts.join("\\");
    }

    function render() {
        const node = NXFS.byPath(parts);

        pathEl.textContent = displayPath();

        host.replaceChildren();

        let entries = [];

        if (viewingDisks) {
            entries = NXFS.DISKS.map((d) => ({
                name: d.name,
                label: d.label,
                kind: d.kind
            }));
        } else if (node && typeof node === "object") {
            entries = Object.keys(node).map((name) => {
                const ref = node[name];
                return {
                    name,
                    ref,
                    kind: ref.kind || (ref.dir ? "dir" : "dir")
                };
            });
        }

        if (!entries.length) {
            const hint = document.createElement("div");

            hint.className = "empty-hint";
            hint.textContent = "EMPTY DIRECTORY";

            host.appendChild(hint);
            return;
        }

        entries.forEach((entry, index) => {

            const button = document.createElement("button");

            button.type = "button";
            button.className = "file";
            button.style.setProperty("--d", (index * 0.035).toFixed(3) + "s");

            if (entry.kind === "theme") {
                button.innerHTML = themeIcon;
            } else if (entry.kind === "img") {
                const thumb = document.createElement("div");
                thumb.className = "thumb";
                button.appendChild(thumb);
            } else {
                button.innerHTML =
                    entry.kind === "dir" || entry.kind === "disk" || entry.kind === "rom" || entry.kind === "usb"
                        ? folderIcon
                        : fileIcon;
            }

            const label = document.createElement("span");
            label.textContent = entry.label || entry.name;
            button.appendChild(label);

            button.addEventListener("click", () => {
                button.classList.remove("hit");
                void button.offsetWidth;
                button.classList.add("hit");
                open(entry);
            });

            host.appendChild(button);
        });
    }

    function open(entry) {
        switch (entry.kind) {

            case "dir":
                parts.push(entry.name);
                viewingDisks = false;
                NXAUDIO.play("folder");
                render();
                break;

            case "disk":
            case "rom":
            case "usb":
                NXAUDIO.play("folder");
                break;

            case "theme":
                NXAUDIO.play("theme");
                NX.emit("theme-select", { name: entry.ref.theme });
                break;

            case "img":
                NXAUDIO.play("folder");
                NX.emit("preview-image", { name: entry.name });
                break;

            default:
                NXAUDIO.play("key");
                NX.emit("open-file", { path: displayPath() + "\\" + entry.name });
        }
    }

    $("fsUp").addEventListener("click", () => {
        if (viewingDisks) {
            viewingDisks = false;
        } else if (parts.length) {
            parts.pop();
        }

        NXAUDIO.play("folder");
        render();
    });

    $("fsDrives").addEventListener("click", () => {
        viewingDisks = true;
        NXAUDIO.play("folder");
        render();
    });

    /* ---------- AppBus ---------- */

    NX.on("fs-goto", (payload) => {
        parts = payload.path.split("\\");
        viewingDisks = false;
        render();
    });

    NX.on("theme", (payload) => {
        NXHELP.applyTheme(payload.name);
    });

    render();
    NX.ready();
})();