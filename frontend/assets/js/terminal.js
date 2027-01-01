/* =========================================================
   NEXUS — terminal core
   Up to 5 sessions (tabs), virtual filesystem, history,
   virtual-key routing, theme selection, cwd per session.
========================================================= */

(function () {
    "use strict";

    const $ = function (id) {
        return document.getElementById(id);
    };

    const input = $("command");
    const output = $("output");
    const terminalView = $("terminalView");
    const promptLabel = $("promptLabel");
    const chatModeBtn = $("chatModeBtn");
    const CHAT_KEY = "nexus3.terminalChatMode";

    let chatMode = true;
    try {
        const saved = localStorage.getItem(CHAT_KEY);
        if (saved === "cmd") chatMode = false;
    } catch { }

    const reducedMotion =
        matchMedia("(prefers-reduced-motion: reduce)");

const USER = "Lucas-AI";
const HOST = "user";

    let activeTab = 0;
    let commandCount = 0;

    const TABS = [0, 1, 2, 3, 4].map((id) => ({
        id,
        name: id === 0 ? "01 · AI" : `0${id + 1}`,
        cwd: "~",
        lines: [],
        hist: [],
        histIdx: 0,
        booted: id === 0,
        spawned: id === 0
    }));

    /* ---------- render helpers ---------- */

    function scrollTerminal() {
        requestAnimationFrame(() => {
            terminalView.scrollTop = terminalView.scrollHeight;
        });
    }

    function tab() {
        return TABS[activeTab];
    }

    function promptText() {
        return chatMode ? `LUCAS-CHAT:${tab().cwd}>` : `${USER}@${HOST}:${tab().cwd}$`;
    }

    function syncChatModeUI() {
        if (chatModeBtn) {
            chatModeBtn.classList.toggle("on", chatMode);
            chatModeBtn.setAttribute("aria-pressed", String(chatMode));
            chatModeBtn.textContent = chatMode ? "CHAT ON" : "CMD ONLY";
        }
        if (promptLabel) promptLabel.textContent = promptText();
        if (input) {
            input.placeholder = chatMode
                ? "Chat with LUCAS AI or type a command (hii, help, kolkata dekhao)..."
                : "Type command (help, manual, ls, gev, chat on)...";
        }
    }

    function setChatMode(on) {
        chatMode = Boolean(on);
        try { localStorage.setItem(CHAT_KEY, chatMode ? "chat" : "cmd"); } catch { }
        syncChatModeUI();
    }

    function render() {
        const t = tab();

        output.replaceChildren();

        t.lines.forEach((line) => {
            const el = document.createElement("div");

            el.className = "log-line " + line.type;
            el.textContent = line.text;

            output.appendChild(el);
        });

        while (output.children.length > 600) {
            output.firstElementChild.remove();
        }

        promptLabel.textContent = promptText();

        document.querySelectorAll("#shellTabs .tab").forEach((el) => {
            const id = Number(el.getAttribute("data-tab"));

            el.textContent = TABS[id].name;
            el.classList.toggle("active", id === activeTab);
        });

        scrollTerminal();

        input.focus({ preventScroll: true });
    }

    /* ---------- line writing ---------- */

    function print(text, type = "", target) {
        const t = target || tab();

        t.lines.push({ text, type });

        while (t.lines.length > 600) {
            t.lines.shift();
        }

        if (t.id === activeTab) render();
    }

    /* ---------- virtual filesystem ---------- */

    const virtualFiles = {
        documents:
            `project-notes.txt
architecture.md
release-plan.txt`,

        projects:
            `lucas-interface/
orbital-renderer/
terminal-core/`,

        downloads:
            `No downloads.
This is a virtual directory.`,

        config:
            `theme = ${NXHELP.current}
animations = enabled
earth = natural-earth
telemetry = simulated`,

        "readme.md":
            `LUCAS UNIFIED INTERFACE v4.1.0

Single-server AI Command Center with
integrated 3D Earth & 41 live OSINT APIs.

Features:
- Natural AI chat + voice (any language, male voice)
- 5 parallel terminal sessions (CHAT ON / CMD ONLY)
- Integrated 3D Earth (39 live layers, 6 shaders)
- 10 interface themes + GPU auto-acceleration

Developer: ANIKETH DEY`
    };

    function lsOf(cwd) {
        const names = Object.keys(virtualFiles);

        if (cwd === "~") return names.join("\n");

        const parts = cwd.split("/").filter(Boolean);

        if (!parts.length) return names.join("\n");

        const node = NXFS.byPath(parts);

        if (node && typeof node === "object") {
            return Object.keys(node).join("\n");
        }

        return "No such directory.";
    }

    function readPath(name) {
        if (Object.hasOwn(virtualFiles, name)) {
            return { ok: true, text: virtualFiles[name] };
        }

        const hit = NXFS.walk().find((item) => item.name === name);

        if (hit) {
            return {
                ok: true,
                text: hit.ref.desc || `Binary file: ${name}`
            };
        }

        const parts = name.split(/[\\/]/).filter((p) => p && p !== "C:");
        const node = NXFS.byPath(parts);

        if (node && node.desc) {
            return { ok: true, text: node.desc };
        }

        return { ok: false };
    }

    /* ---------- command parser ---------- */

    function execute(raw, target) {
        const value = raw.trim();
        const t = target || tab();

        if (!value) return;

        if (t.id === activeTab) {
            print(chatMode ? `YOU > ${value}` : `${USER}@${HOST}:$ ${value}`, chatMode ? "chat-user" : "command");
        }

        t.hist.push(value);

        if (t.hist.length > 100) t.hist.shift();

        t.histIdx = t.hist.length;

        commandCount++;
        const cc = $("commandCount");
        if (cc) cc.textContent = commandCount + " COMMANDS";

        const [cmd, ...args] = value.split(/\s+/);
        const arg = args.join(" ");
        const normalized = value.toLowerCase().replace(/\s+/g, " ");

        // Predefined voice / text commands to awaken or rest LUCAS full form
        if (
            normalized === "lucas full form e aso" ||
            normalized === "lucas full form" ||
            normalized === "full form e aso" ||
            normalized === "full form" ||
            normalized === "wake up lucas" ||
            normalized === "lucas wake up"
        ) {
            NX.emit("ai-work", { cmd: "FULL FORM", raw: value, duration: 20000 });
            NX.emit("tts", { text: "Engaging full form." });
            print("[ OK ] LUCAS engaging full form.", "success", t);
            NXAUDIO.play("input");
            return;
        }

        if (
            normalized === "lucas normal" ||
            normalized === "lucas standby" ||
            normalized === "lucas glass" ||
            normalized === "lucas sleep"
        ) {
            NX.emit("ai-idle");
            NX.emit("tts", { text: "Returning to standby mode.", wake: false });
            print("[ OK ] LUCAS returning to normal standby.", "muted", t);
            NXAUDIO.play("input");
            return;
        }

        if (
            normalized === "open godseye" ||
            normalized === "open gods eye" ||
            normalized === "open god's eye" ||
            normalized === "godseye kholo" ||
            normalized === "gods eye open"
        ) {
            NX.emit("ai-work", { cmd: "GOD'S EYE", raw: value, duration: 16000 });
            NX.emit("gev-cmd", { args: "open" });
            NX.emit("tts", { text: "Opening God's Eye View." });
            print("[ OK ] Launching God's Eye View 3D console...", "success", t);
            NXAUDIO.play("input");
            return;
        }

        if (
            normalized === "close godseye" ||
            normalized === "close gods eye" ||
            normalized === "close god's eye" ||
            normalized === "godseye bondho"
        ) {
            NX.emit("gev-cmd", { args: "close" });
            print("[ OK ] God's Eye View closed.", "muted", t);
            NXAUDIO.play("input");
            return;
        }

        // Wake the holographic AI panel into its true form when a command is given
        NX.emit("ai-work", { cmd: cmd.toLowerCase(), raw: value, duration: 14000 });

        switch (cmd.toLowerCase()) {

            case "help":
                print(`AVAILABLE COMMANDS

help | clear | ls
open <name> | cat <name>
cd <dir> | cwd | pwd
whoami | date | uptime | gpu
sysinfo | echo <text> | ping
theme          (cycle)
theme <name>   (blade apollo chalkboard
                cyborg interstellar matrix
                navy nord red tron)
fullscreen | about
neofetch

EARTH COMMANDS

earth | rotate | stop | resume

GOD'S EYE VIEW 3D

gev | godseye          (open 3D globe)
gev full               (full standalone app)
gev close | status | clear
gev style <normal|crt|nvg|flir|noir|anime>
gev map <esri|osm|bing|labels|3d>
gev layer <id> [on|off]
gev preset <global|air|naval|space|weather|hazard|intel>
gev fly <city|lat lon> | gev mark <lat> <lon>`, "muted", t);
                break;

            case "clear":
                t.lines = [];
                if (t.id === activeTab) render();
                break;

            case "ls":
                print(lsOf(t.cwd), "", t);
                break;

            case "cwd":
            case "pwd":
                print(t.cwd === "~" ? "/home/user" : "/home/user/" + t.cwd, "", t);
                break;

            case "cd":
                if (!arg) { t.cwd = "~"; }
                else if (arg === "..") {
                    t.cwd = t.cwd === "~" ? "~" : t.cwd.split("/").slice(0, -1).join("/") || "~";
                } else if (arg === ".") { /* stay */ }
                else { t.cwd = arg; }

                if (t.cwd.startsWith("/")) t.cwd = t.cwd.slice(1);
                if (t.id === activeTab) render();
                break;

            case "open":
            case "cat":
                {
                    const res = readPath(arg);

                    if (res.ok) print(res.text, "", t);
                    else print("Virtual file not found.", "warning", t);
                }
                break;

            case "whoami":
                print("guest / local browser sandbox", "success", t);
                break;

            case "date":
                print(new Date().toString(), "", t);
                break;

            case "uptime":
                print("[ INFO ] Requesting uptime from system module...", "muted", t);
                NX.emit("get-uptime");
                break;

            case "gpu":
                print("[ INFO ] Probing graphics accelerator...", "muted", t);
                NX.emit("get-gpu");
                break;

            case "echo":
                print(arg, "", t);
                break;

            case "theme":
                if (!arg) {
                    NX.emit("theme-next");
                    print("Interface palette updated.", "success", t);
                } else if (NXHELP.THEMES.some((th) => th.name === arg)) {
                    NXAUDIO.play("theme");
                    NX.emit("theme-select", { name: arg });
                    print(`Interface theme set to ${arg}.`, "success", t);
                } else {
                    print(`Unknown theme: ${arg}. Type help.`, "warning", t);
                }
                break;

            case "fullscreen":
                NX.emit("fullscreen");
                break;

            case "earth":
                NX.emit("earth");
                print("Earth renderer: REAL GEOGRAPHIC DATA", "success", t);
                break;

            case "rotate":
                NX.emit("rotate");
                print("Earth rotation resumed.", "success", t);
                break;

            case "resume":
                NX.emit("resume");
                print("Earth rotation resumed.", "success", t);
                break;

            case "stop":
                NX.emit("stop");
                print("Earth rotation paused.", "warning", t);
                break;

            case "gev":
            case "godseye":
                NX.emit("gev-cmd", { args: arg || "open" });
                break;

            case "manual":
                print(`LUCAS UNIFIED MANUAL (.env + AI + 3D EARTH)

1) AI API KEY (.env)
   File: c:\\Users\\Aniketh\\Desktop\\AI_UI\\.env
   Set GEMINI_API_KEY=... or OPENAI_API_KEY=...
   Then restart start-lucas.bat

2) AI FULL CONTROL (English / Bengali / Banglish)
   ai <command>      Ask LUCAS AI to control anything
   ai status         Check AI key & provider status
   Example: ai kolkata dekhao thermal mode e
   Example: ai flights ar satellites on koro
   Example: ai matrix theme dao
   Example: lucas full form e aso | lucas normal

3) 3D EARTH (GLOBAL UPLINK)
   gev | gev close | gev full | gev status | gev clear
   gev style <normal|crt|nvg|flir|noir|anime>
   gev map   <esri|osm|bing|labels|3d>
   gev preset <global|air|naval|space|weather|hazard|intel>
   gev layer <id> [on|off]
   gev fly <city | lat lon> | gev mark <lat> <lon> [label]

4) VOICE (Header MIC / SPK)
   Click MIC ON to speak commands (language in SETTINGS).
   Click SPK ON / MUTE to toggle audio FX + AI replies.`, "muted", t);
                break;

            case "ai":
                if (!arg || arg.toLowerCase() === "status") {
                    NX.emit("ai-status");
                } else {
                    print("[ .. ] LUCAS AI thinking...", "muted", t);
                    NX.emit("ai-ask", { text: arg });
                }
                break;

            case "chat":
                {
                    const sub = (arg || "").toLowerCase();
                    if (sub === "off" || sub === "cmd" || sub === "stop") {
                        setChatMode(false);
                        print("[ OK ] Terminal switched to CMD ONLY mode. Type 'chat on' to re-enable AI chat.", "muted", t);
                    } else if (sub === "on" || sub === "start") {
                        setChatMode(true);
                        print("[ OK ] AI CHAT mode enabled. Type anything to talk with LUCAS!", "success", t);
                    } else {
                        setChatMode(!chatMode);
                        print(chatMode ? "[ OK ] AI CHAT mode ON." : "[ OK ] CMD ONLY mode ON.", "success", t);
                    }
                }
                break;

            case "status":
                NX.emit("ai-status");
                break;

            case "conv":
                if ((arg || "").toLowerCase() === "off" || (arg || "").toLowerCase() === "stop") {
                    NX.emit("conv-stop");
                    print("[ OK ] Voice conversation mode stopped.", "muted", t);
                } else {
                    NX.emit("conv-start");
                    print("[ OK ] Voice conversation mode active (male voice, any language).", "success", t);
                }
                break;

            case "sysinfo":
                print(`RUNTIME       Browser / JavaScript
LOGICAL CORES ${navigator.hardwareConcurrency || "N/A"}
LANGUAGE      ${navigator.language}
VIEWPORT      ${innerWidth} × ${innerHeight}
PIXEL RATIO   ${devicePixelRatio}
SESSIONS      5 parallel
EARTH         D3 Orthographic
THEMES        ${NXHELP.THEMES.length} bundled
TELEMETRY     Simulated`, "", t);
                break;

            case "ping":
                print("SIMULATED TEST — no network request is made.", "warning", t);

                for (let i = 1; i <= 4; i++) {
                    print(
                        `demo-node: seq=${i} ttl=64 time=${(
                            12 + Math.random() * 9
                        ).toFixed(1)} ms`, "", t
                    );
                }

                print(
                    "Demo complete: 4/4 responses, 0% simulated loss.",
                    "success", t
                );
                break;

            case "neofetch":
                print(`        __.____.__            Lucas-AI@user
  _____/  |__  |__| ____      os       Browser / JavaScript
 /  _ \\   __\\  |  |/    \\     host     user (local sandbox)
(  <_> )  | |  |  |   |  \\    shell    element
 \\____/|__| |__|__|___|  /   kernel    v8 / chrome
                     \\/     uptime    since page load
theme     ${NXHELP.current}
cores     ${navigator.hardwareConcurrency || "N/A"}`, "success", t);
                break;

            case "about":
                print(`LUCAS UNIFIED v4.1.0

Advanced AI terminal interface + 3D Earth.
41 live OSINT APIs · 39 live layers.
Natural multilingual AI chat (male voice).
GPU auto-acceleration + hardened server.

Developer: ANIKETH DEY`, "success", t);
                break;

            default:
                if (chatMode) {
                    print("[ .. ] LUCAS AI thinking...", "muted", t);
                    NX.emit("ai-ask", { text: value });
                } else {
                    print(`Command not found: ${cmd}. Type help, manual, or chat on.`, "warning", t);
                }
        }

        NXAUDIO.play("input");
    }

    /* ---------- tabs ---------- */

    function bootTab(t) {
        if (t.lines.length) return;

        t.lines.push({ text: `[ OK ] Session ${t.id + 1} started.`, type: "success" });
        t.lines.push({ text: '[ INFO ] Type "help" for available commands.', type: "muted" });

        t.name = `0${t.id + 1} · AI`;
        t.booted = true;

        if (t.id === activeTab) render();
    }

    function focusTab(id) {
        if (activeTab === id) return;

        activeTab = id;
        render();

        const t = tab();

        if (!t.spawned) {
            t.spawned = true;
            t.lines.push({ text: "LOADING...", type: "muted" });
            render();

            setTimeout(() => bootTab(t), 480);
        }
    }

    if (chatModeBtn) {
        chatModeBtn.addEventListener("click", () => {
            setChatMode(!chatMode);
            print(chatMode ? "[ OK ] AI CHAT mode ON — type anything to talk with LUCAS." : "[ OK ] CMD ONLY mode ON.", "muted");
            input.focus({ preventScroll: true });
        });
    }

    if (terminalView) {
        terminalView.addEventListener("click", () => {
            const sel = window.getSelection ? String(window.getSelection()) : "";
            if (!sel) input.focus({ preventScroll: true });
        });
    }

    syncChatModeUI();

    document.querySelectorAll("#shellTabs .tab").forEach((el) => {
        el.addEventListener("click", () => {
            focusTab(Number(el.getAttribute("data-tab")));
        });
    });

    /* ---------- history ---------- */

    function navigateHistory(direction) {
        const t = tab();

        t.histIdx = Math.max(
            0,
            Math.min(t.hist.length, t.histIdx + direction)
        );

        input.value = t.hist[t.histIdx] || "";

        requestAnimationFrame(() => {
            input.setSelectionRange(input.value.length, input.value.length);
        });
    }

    /* ---------- input events ---------- */

    $("commandForm").addEventListener("submit", (event) => {
        event.preventDefault();

        const value = input.value;
        input.value = "";

        execute(value);
    });

    input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            navigateHistory(event.key === "ArrowUp" ? -1 : 1);
        }

        if (
            event.ctrlKey &&
            event.key.toLowerCase() === "l"
        ) {
            event.preventDefault();
            tab().lines = [];
            render();
        }

        if (event.ctrlKey && event.key.toLowerCase() === "p") {
            event.preventDefault();
            NX.emit("open-fuzzy");
        }

        if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "s") {
            event.preventDefault();
            NX.emit("open-settings");
        }

        if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "h") {
            event.preventDefault();
            NX.emit("open-shortcuts");
        }
    });

    /* ---------- virtual key routing (from keyboard panel) ---------- */

    let shift = false;
    let caps = false;

    function virtualKey(key) {
        input.focus({ preventScroll: true });

        let start = input.selectionStart;
        let end = input.selectionEnd;

        if (key === "Enter") {
            $("commandForm").requestSubmit();
            return;
        }

        if (key === "Shift") { shift = !shift; return; }
        if (key === "CapsLock") { caps = !caps; return; }
        if (key === "Escape") { input.value = ""; return; }

        if (key === "ArrowUp" || key === "ArrowDown") {
            navigateHistory(key === "ArrowUp" ? -1 : 1);
            return;
        }

        if (key === "ArrowLeft" || key === "ArrowRight") {
            const pos = Math.max(
                0,
                Math.min(input.value.length, start + (key === "ArrowLeft" ? -1 : 1))
            );

            input.setSelectionRange(pos, pos);
            return;
        }

        if (key === "Control" || key === "Alt") return;

        if (key === "Backspace") {
            if (start === end) start = Math.max(0, start - 1);
            input.setRangeText("", start, end, "end");
            return;
        }

        if (key === "Tab") key = "  ";

        if (key.length === 1 && /[a-z]/i.test(key)) {
            key = (caps !== shift) ? key.toUpperCase() : key;
        }

        input.setRangeText(key, start, end, "end");

        shift = false;
    }

    /* ---------- AppBus ---------- */

    NX.on("key", ({ key }) => virtualKey(key));

    NX.on("open", (payload) => execute("open " + payload.name));

    NX.on("open-file", (payload) => execute("open " + payload.path));

    NX.on("execute", (payload) => execute(payload.cmd));

    NX.on("uptime", (payload) => {
        print("Session uptime: " + payload.value, "success");
    });

    NX.on("gev-reply", (payload) => {
        if (!payload || !payload.msg) return;
        print(payload.msg, payload.ok === false ? "warning" : "success");
    });

    NX.on("ai-reply", (payload) => {
        if (!payload || !payload.reply) return;
        const suffix = payload.actionCount ? ` (${payload.actionCount} action executed)` : "";
        const prefix = payload.ok === false ? "" : "LUCAS > ";
        print(prefix + payload.reply + suffix, payload.ok === false ? "warning" : "chat-ai");
    });

    NX.on("voice-interim", (payload) => {
        if (!input) return;
        const txt = payload && typeof payload.text === "string" ? payload.text : "";
        if (txt) {
            input.value = txt;
            input.classList.add("voice-live");
        } else {
            if (input.classList.contains("voice-live")) input.value = "";
            input.classList.remove("voice-live");
        }
    });

    NX.on("voice-final", (payload) => {
        const txt = payload && typeof payload.text === "string" ? payload.text.trim() : "";
        if (!txt) return;
        if (input) {
            input.value = "";
            input.classList.remove("voice-live");
        }
        const t = tab();
        print(`YOU (VOICE) > ${txt}`, "chat-user voice-user", t);
        print("[ ANALYZING ] Understanding speech & project context...", "muted analyzing", t);
        t.hist.push(txt);
        if (t.hist.length > 100) t.hist.shift();
        t.histIdx = t.hist.length;
    });

    NX.on("voice-state", (payload) => {
        const listening = Boolean(payload && payload.listening);
        if (promptLabel) promptLabel.classList.toggle("mic-live", listening);
    });

    NX.on("voice-info", (payload) => {
        if (!payload || !payload.text) return;
        print(payload.text, payload.tone || "muted");
    });

    NX.on("theme", (payload) => {
        NXHELP.applyTheme(payload.name);
    });

    NX.on("gpu", (payload) => {
        if (!payload) return;

        if (payload.kind === "CPU") {
            print("[ WARN ] No GPU — software rendering.", "warning");
            return;
        }

        print(
            `Renderer: ${payload.renderer}\nAPI: ${payload.kind}\nBackend: ${payload.version}`,
            "success"
        );
    });

    /* ---------- session boot ---------- */

    (function bootSequence() {
        const bootMessages = [
            ["[ OK ] Interface modules initialized.", "success"],
            ["[ OK ] Virtual filesystem mounted.", "success"],
            ["[ OK ] Geographic renderer initialized.", "success"],
            ["[ INFO ] Natural Earth geographic data loading...", "muted"],
            ['[ INFO ] Type "earth" for globe status.', "muted"],
            ["[ OK ] Developer — ANIKETH DEY.", "success"],
            ['Welcome, operator. Type "help" to get started.', ""]
        ];

        bootMessages.forEach(([text, type], i) => {
            setTimeout(() => {
                print(text, type);
                NXAUDIO.play("stdout");
            }, reducedMotion.matches ? 0 : 120 + i * 160);
        });
    })();

    render();
    NX.ready();
})();