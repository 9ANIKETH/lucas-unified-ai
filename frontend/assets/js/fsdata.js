/* =========================================================
   NEXUS — shared virtual filesystem data
   Mirrors the AI_UI project directory so the filesystem
   browser, terminal and fuzzy finder all agree.
   Exposes window.NXFS = { TREE, walk(), find(), name() }
========================================================= */

(function () {
    "use strict";

    function node(meta) {
        return meta || {};
    }

    const TREE = {

        "Program Files (x86)": node({ dir: true }),
        Windows: node({ dir: true }),

        Users: node({
            dir: true,
            Aniketh: node({
                dir: true,
                Desktop: node({
                    dir: true,
                    AI_UI: node({
                        dir: true,
                        "index.html": node({ kind: "txt", desc: "LUCAS entry page (single-file)." }),
                        "edex.html": node({ kind: "txt", desc: "Full eDEX-UI web clone, single file." }),
                        "main.py": node({ kind: "py", desc: "Orbital Ops — OpenGL console backend." }),
                        "readme.md": node({ kind: "txt", desc: "Project notes." }),
                        media: node({
                            dir: true,
                            "earth.jpg": node({ kind: "img" }),
                            "orbit.png": node({ kind: "img" }),
                            "station.svg": node({ kind: "img" })
                        }),
                        themes: node({
                            dir: true,
                            "blade.json": node({ kind: "theme", theme: "blade" }),
                            "matrix.json": node({ kind: "theme", theme: "matrix" }),
                            "tron.json": node({ kind: "theme", theme: "tron" }),
                            "apollo.json": node({ kind: "theme", theme: "apollo" }),
                            "navy.json": node({ kind: "theme", theme: "navy" }),
                            "cyborg.json": node({ kind: "theme", theme: "cyborg" })
                        }),
                        notes: node({
                            dir: true,
                            "project-notes.txt": node({ kind: "txt", desc: "Scratchpad for the interface rebuild." }),
                            "architecture.md": node({ kind: "txt", desc: "How the panels are wired together." }),
                            "release-plan.txt": node({ kind: "txt", desc: "v3 roadmap." })
                        })
                    })
                })
            })
        })
    };

    const DISKS = [
        { name: "C:", kind: "disk", label: "DRIVE C:" },
        { name: "D:", kind: "rom", label: "OPTICAL D:" },
        { name: "E:", kind: "usb", label: "REMOVABLE E:" }
    ];

    /* walk the tree -> flat list of {name, path, kind, nodeRef} */
    const MEMO = { list: null };

    const META = new Set(["dir"]);

    function childEntries(node) {
        const out = {};

        Object.keys(node).forEach((name) => {
            if (!META.has(name)) out[name] = node[name];
        });

        return out;
    }

    function walk() {
        if (MEMO.list) return MEMO.list;

        const out = [];

        (function rec(folder, prefix) {
            Object.keys(folder).forEach((name) => {
                if (META.has(name)) return;

                const ref = folder[name];
                const path = prefix + (prefix ? "\\" : "") + name;
                out.push({
                    name,
                    path,
                    kind: ref.kind || (ref.dir ? "dir" : "dir"),
                    ref
                });
                if (ref.dir && typeof ref === "object") {
                    rec(ref, path);
                }
            });
        })(TREE, "");

        MEMO.list = out;
        return out;
    }

    function find(name) {
        return walk().find((item) => item.name === name) || null;
    }

    function byPath(parts) {
        let cursor = TREE;

        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (!cursor[part]) return null;
            cursor = cursor[part];
        }

        return cursor && typeof cursor === "object"
            ? childEntries(cursor)
            : cursor;
    }

    window.NXFS = {
        TREE,
        DISKS,
        walk,
        find,
        byPath
    };
})();