/* =========================================================
   LUCAS v4.1.0 — Hardened AI Full-Project Controller Bridge
   - Strict action allowlist & coordinate/length validation
   - Live project context injected into /api/ai/chat
   - Seamless voice-language forwarding (any language, male TTS)
========================================================= */

(function () {
    "use strict";

    const ALLOWED_THEMES = new Set([
        "blade", "tron", "cyborg", "matrix", "navy",
        "nord", "red", "interstellar", "apollo", "chalkboard"
    ]);
    const ALLOWED_STYLES = new Set(["normal", "crt", "retro", "nvg", "surveillance", "flir", "thermal", "noir", "anime"]);
    const ALLOWED_MAPS = new Set(["esri", "esri-imagery", "osm", "bing", "bing-aerial", "labels", "bing-labels", "3d", "photoreal"]);
    const ALLOWED_PRESETS = new Set(["global", "air", "naval", "space", "weather", "hazard", "intel", "clear"]);
    const ALLOWED_LANGS = new Set([
        "auto",
        "en-IN", "bn-IN", "bn-BD", "hi-IN", "ta-IN", "te-IN", "mr-IN",
        "gu-IN", "kn-IN", "ml-IN", "pa-IN", "or-IN", "as-IN", "ur-IN",
        "en-US", "en-GB", "es-ES", "fr-FR", "de-DE", "ja-JP", "ar-SA"
    ]);
    const ALLOWED_TERM_CMDS = new Set(["help", "ls", "sysinfo", "ping", "neofetch", "date", "whoami", "about", "clear"]);

    const history = [];
    const turnQueue = [];
    let busy = false;
    let reqSeq = 0;

    // Dedicated background Web Worker thread keeps UI / 3D Earth silky smooth
    let worker = null;
    const workerPending = new Map();
    try {
        if (typeof Worker === "function") {
            worker = new Worker("assets/js/voice-worker.js");
            worker.onmessage = (ev) => {
                const msg = ev.data;
                if (!msg || msg.type !== "chat_result") return;
                const resolver = workerPending.get(msg.id);
                if (resolver) {
                    workerPending.delete(msg.id);
                    resolver(msg);
                }
            };
            worker.onerror = () => {
                worker = null;
                for (const [, resolve] of workerPending) {
                    resolve({ ok: false, status: 0, error: "Worker fallback" });
                }
                workerPending.clear();
            };
        }
    } catch {
        worker = null;
    }

    function callChat(payload) {
        if (worker) {
            return new Promise((resolve) => {
                const id = ++reqSeq;
                const timer = setTimeout(() => {
                    if (workerPending.delete(id)) resolve({ ok: false, status: 504, error: "AI request timed out." });
                }, 28000);
                workerPending.set(id, (res) => {
                    clearTimeout(timer);
                    resolve(res);
                });
                worker.postMessage({
                    type: "chat",
                    id,
                    message: payload.message,
                    history: payload.history,
                    context: payload.context,
                    fallbackLang: payload.fallbackLang,
                });
            });
        }
        return fetch("/api/ai/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                message: payload.message,
                history: payload.history,
                context: payload.context,
            }),
        })
            .then(async (r) => ({
                ok: r.ok,
                status: r.status,
                data: await r.json().catch(() => null),
            }))
            .catch(() => ({ ok: false, status: 0, error: "Could not reach /api/ai/chat." }));
    }

    function gatherLiveContext() {
        const ctx = {
            version: "4.1.0",
            theme: (window.NXHELP && NXHELP.current) || "blade",
            speakerOn: window.NXVOICE ? NXVOICE.isSpeakerOn() : true,
            micOn: window.NXVOICE ? NXVOICE.isMicOn() : false,
            convMode: window.NXVOICE ? NXVOICE.isConvOn() : false,
            voiceLang: window.NXVOICE ? NXVOICE.getLang() : "en-IN",
        };
        if (window.NXGEV) {
            ctx.earthOnline = window.NXGEV.isOnline();
            ctx.earthView = window.NXGEV.getView();
            ctx.earthCounts = window.NXGEV.getCounts();
        }
        return ctx;
    }

    function executeAction(act) {
        if (!act || typeof act !== "object") return false;
        const type = String(act.type || "").toLowerCase();

        switch (type) {
            case "wake_ai":
                if (window.NX) NX.emit("ai-work", { cmd: "AI ACTIVE", duration: 18000 }, "brain");
                return true;
            case "sleep_ai":
                if (window.NX) NX.emit("ai-idle", {}, "brain");
                return true;
            case "conv_start":
                if (window.NXVOICE) window.NXVOICE.startConversation();
                return true;
            case "conv_stop":
                if (window.NXVOICE) window.NXVOICE.stopConversation();
                return true;
            case "set_speaker":
                if (window.NXVOICE) window.NXVOICE.setSpeaker(Boolean(act.value));
                return true;
            case "set_voice_lang": {
                const l = String(act.value || "");
                if (!ALLOWED_LANGS.has(l) || !window.NXVOICE) return false;
                window.NXVOICE.setLang(l);
                return true;
            }
            case "set_theme": {
                const th = String(act.value || "").toLowerCase();
                if (!ALLOWED_THEMES.has(th) || !window.NX) return false;
                NX.emit("theme-select", { name: th });
                return true;
            }
            case "earth_open":
                if (window.NXGEV) window.NXGEV.open();
                return true;
            case "earth_close":
                if (window.NXGEV) window.NXGEV.close();
                return true;
            case "earth_3d":
                if (window.NXGEV) window.NXGEV.setMode("3d");
                return true;
            case "earth_orbit":
                if (window.NXGEV) window.NXGEV.setMode("orbit");
                return true;
            case "earth_full":
                if (window.NXGEV) window.NXGEV.openFullApp();
                return true;
            case "earth_clear":
                if (window.NXGEV) window.NXGEV.clearAll();
                return true;
            case "earth_style": {
                const s = String(act.value || "").toLowerCase();
                if (!ALLOWED_STYLES.has(s) || !window.NXGEV) return false;
                window.NXGEV.setStyle(s);
                return true;
            }
            case "earth_map": {
                const m = String(act.value || "").toLowerCase();
                if (!ALLOWED_MAPS.has(m) || !window.NXGEV) return false;
                window.NXGEV.setMap(m);
                return true;
            }
            case "earth_layer": {
                if (!act.layer || !window.NXGEV) return false;
                const layer = String(act.layer).slice(0, 40);
                const enabled = typeof act.enabled === "boolean" ? act.enabled : undefined;
                return window.NXGEV.setLayer(layer, enabled).ok;
            }
            case "earth_preset": {
                const p = String(act.value || "").toLowerCase();
                if (!ALLOWED_PRESETS.has(p) || !window.NXGEV) return false;
                window.NXGEV.applyPreset(p);
                return true;
            }
            case "earth_fly": {
                if (!act.target || !window.NXGEV) return false;
                const target = String(act.target).slice(0, 80);
                const alt = Number(act.altKm);
                const safeAlt = Number.isFinite(alt) ? Math.min(20000, Math.max(0.2, alt)) : undefined;
                window.NXGEV.flyTo(target, safeAlt);
                return true;
            }
            case "earth_mark": {
                const lat = Number(act.lat);
                const lon = Number(act.lon);
                if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || !window.NXGEV) {
                    return false;
                }
                window.NXGEV.addMark(lat, lon, String(act.label || "").slice(0, 40));
                return true;
            }
            case "fullscreen":
                if (window.NX) NX.emit("fullscreen");
                return true;
            case "open_settings":
                if (window.NX) NX.emit("open-settings");
                return true;
            case "open_shortcuts":
                if (window.NX) NX.emit("open-shortcuts");
                return true;
            case "open_fuzzy":
                if (window.NX) NX.emit("open-fuzzy");
                return true;
            case "system_status":
                showSystemStatus();
                return true;
            case "show_manual":
                if (window.NX) NX.emit("execute", { cmd: "manual" }, "terminal");
                return true;
            case "terminal_cmd": {
                const c = String(act.cmd || "").trim().toLowerCase();
                if (!ALLOWED_TERM_CMDS.has(c) || !window.NX) return false;
                NX.emit("execute", { cmd: c }, "terminal");
                return true;
            }
            case "clear_terminal":
                if (window.NX) NX.emit("execute", { cmd: "clear" }, "terminal");
                return true;
            default:
                return false;
        }
    }

    function executeActions(actions) {
        if (!Array.isArray(actions)) return 0;
        let count = 0;
        actions.slice(0, 8).forEach((act) => {
            try {
                if (executeAction(act)) count++;
            } catch (e) {
                console.warn("[LUCAS AI] Action skipped:", e);
            }
        });
        return count;
    }

    async function status() {
        try {
            const r = await fetch("/api/ai/status", { cache: "no-store" });
            if (!r.ok) return { configured: false, provider: null, model: null };
            return await r.json();
        } catch {
            return { configured: false, provider: null, model: null };
        }
    }

    async function showSystemStatus() {
        try {
            const r = await fetch("/api/system/status", { cache: "no-store" });
            const d = await r.json();
            const msg = `LUCAS PROJECT STATUS (v${d.version || "4.1.0"})
AI:       ${d.ai?.configured ? "READY (" + d.ai.provider + " / " + d.ai.model + ")" : "KEY MISSING"}
EARTH:    ${d.earth?.online ? "ONLINE" : "OFFLINE"} (${d.earth?.providers || 0} OSINT APIs)
SECURITY: CSRF=${d.security?.csrfGuard ? "ON" : "OFF"} | LIMIT=${d.security?.rateLimitPerMin || 0}/min | DOTFILE=BLOCK
NODE:     ${d.runtime?.node || "N/A"} | MEM: ${d.runtime?.rssMB || 0} MB | UP: ${d.runtime?.uptimeSec || 0}s
THEME:    ${(window.NXHELP && NXHELP.current) || "blade"}
VOICE:    ${window.NXVOICE?.isConvOn() ? "CONVERSATION ON" : (window.NXVOICE?.isMicOn() ? "MIC ON" : "STANDBY")} | MALE TTS: ${window.NXVOICE?.isSpeakerOn() ? "ON" : "MUTED"}`;
            if (window.NX) NX.emit("ai-reply", { ok: true, reply: msg }, "terminal");
        } catch {
            if (window.NX) NX.emit("ai-reply", { ok: false, reply: "Could not read /api/system/status." }, "terminal");
        }
    }

    function callVoiceAudio(payload) {
        if (worker) {
            return new Promise((resolve) => {
                const id = ++reqSeq;
                const timer = setTimeout(() => {
                    if (workerPending.delete(id)) resolve({ ok: false, status: 504, error: "Voice AI timed out." });
                }, 28000);
                workerPending.set(id, (res) => {
                    clearTimeout(timer);
                    resolve(res);
                });
                worker.postMessage({
                    type: "voice_audio",
                    id,
                    audio: payload.audio,
                    mimeType: payload.mimeType,
                    history: payload.history,
                    context: payload.context,
                    fallbackLang: payload.fallbackLang,
                });
            });
        }
        return fetch("/api/ai/voice", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                audio: payload.audio,
                mimeType: payload.mimeType,
                history: payload.history,
                context: payload.context,
            }),
        })
            .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json().catch(() => null) }))
            .catch(() => ({ ok: false, status: 0, error: "Could not reach /api/ai/voice." }));
    }

    function askVoiceAudio(audioBase64, mimeType, opts) {
        if (!audioBase64) return;
        turnQueue.push({ kind: "voice_audio", audio: audioBase64, mimeType: mimeType || "audio/webm", opts: opts || {} });
        if (turnQueue.length > 4) turnQueue.shift();
        drainQueue();
    }

    function ask(text, opts) {
        const msg = String(text || "").trim().slice(0, 2000);
        if (!msg) return;
        turnQueue.push({ kind: "text", msg, opts: opts || {} });
        if (turnQueue.length > 6) turnQueue.shift();
        drainQueue();
    }

    async function drainQueue() {
        if (busy || !turnQueue.length) return;
        busy = true;
        const item = turnQueue.shift();
        const opts = item.opts || {};

        if (window.NX) NX.emit("ai-work", { cmd: item.kind === "voice_audio" ? "LISTENING" : "THINKING", duration: 18000 }, "brain");

        try {
            const isAudio = item.kind === "voice_audio";
            const res = isAudio
                ? await callVoiceAudio({
                    audio: item.audio,
                    mimeType: item.mimeType,
                    history: history.slice(-8),
                    context: gatherLiveContext(),
                    fallbackLang: opts.detectedLang || (window.NXVOICE ? window.NXVOICE.getLang() : "en-IN"),
                })
                : await callChat({
                    message: item.msg,
                    history: history.slice(-8),
                    context: gatherLiveContext(),
                    fallbackLang: opts.detectedLang || (window.NXVOICE ? window.NXVOICE.getLang() : "en-IN"),
                });
            const data = res && res.data;

            if (!res || !res.ok || !data || data.ok === false) {
                const errMsg = (data && data.error) || (res && res.error) || "Could not reach AI service.";
                if (window.NX) NX.emit("ai-reply", { ok: false, reply: errMsg }, "terminal");
                return;
            }

            if (isAudio) {
                const transcript = String(data.transcript || "").trim();
                const reply = String(data.reply || "").trim().slice(0, 600);
                // Ignore silence / background clicks cleanly
                if (!transcript && !reply) {
                    if (window.NXVOICE && typeof window.NXVOICE.resumeAfterQuiet === "function") {
                        window.NXVOICE.resumeAfterQuiet();
                    }
                    return;
                }
                if (transcript && window.NX) {
                    NX.emit("voice-final", { text: transcript, detectedLang: data.lang || res.langHint }, "terminal");
                }
                const finalReply = reply || "Done.";
                const actions = Array.isArray(data.actions) ? data.actions : [];
                const ran = executeActions(actions);
                history.push({ role: "user", text: transcript || "(voice)" });
                history.push({ role: "assistant", text: finalReply });
                if (history.length > 16) history.splice(0, history.length - 16);
                if (window.NX) NX.emit("ai-reply", { ok: true, reply: finalReply, actionCount: ran, provider: data.provider }, "terminal");
                if (window.NXVOICE && typeof window.NXVOICE.speak === "function") {
                    const keepAwake = !actions.some((a) => a && a.type === "sleep_ai");
                    window.NXVOICE.speak(finalReply, { wake: keepAwake, lang: data.lang || res.langHint || undefined });
                }
                return;
            }

            const reply = String(data.reply || "Done.").trim().slice(0, 600);
            const actions = Array.isArray(data.actions) ? data.actions : [];
            const ran = executeActions(actions);

            history.push({ role: "user", text: item.msg });
            history.push({ role: "assistant", text: reply });
            if (history.length > 16) history.splice(0, history.length - 16);

            if (window.NX) {
                NX.emit("ai-reply", { ok: true, reply, actionCount: ran, provider: data.provider }, "terminal");
            }
            const shouldSpeak = Boolean(opts.fromVoice || (window.NXVOICE && window.NXVOICE.isSpeakerOn && window.NXVOICE.isSpeakerOn()));
            if (shouldSpeak && window.NXVOICE && typeof window.NXVOICE.speak === "function") {
                const keepAwake = !actions.some((a) => a && a.type === "sleep_ai");
                const speakLang = data.lang || res.langHint || opts.detectedLang || undefined;
                window.NXVOICE.speak(reply, { wake: keepAwake, lang: speakLang });
            }
        } catch {
            if (window.NX) {
                NX.emit("ai-reply", { ok: false, reply: "Could not reach AI service. Ensure server is running." }, "terminal");
            }
        } finally {
            busy = false;
            if (turnQueue.length) {
                setTimeout(drainQueue, 80);
            }
        }
    }

    if (window.NX) {
        NX.on("ai-ask", (payload) => {
            const text = payload && (payload.text || payload.message || "");
            ask(text, payload);
        });
        NX.on("ai-status", () => showSystemStatus());
    }

    window.NXAI = { ask, askVoiceAudio, status, showSystemStatus, executeActions, gatherLiveContext };
})();
