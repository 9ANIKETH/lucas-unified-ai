/* =========================================================
   LUCAS v4.1.0 — Dedicated Voice & AI Web Worker Thread
   Runs off the main UI/WebGL2 thread so 3D Earth & hologram
   stay silky smooth while detecting language, normalizing
   transcripts, queueing turns, and calling /api/ai/chat.
========================================================= */

"use strict";

const BANGLISH_CUES = /\b(kemon|ache|acho|tumi|ami|amar|tomar|koro|korbe|dekhao|bolo|chalu|bondho|kotha|ekhon|bhalo|kichu|shob|puro|jabe|lagbe|chai|hobe|korbo|koto|boss|ki|keno|kothay)\b/i;
const HINGLISH_CUES = /\b(kaise|kaisa|mera|meri|tera|kya|karo|dikhao|bolo|bhai|yaar|accha|theek|abhi|hai|hoon|hain|nahi|chalu|band|mujhe|batao)\b/i;

function detectLang(text, fallback) {
    const s = String(text || "");
    if (/[\u09F0\u09F1]/.test(s)) return "as-IN";
    if (/[\u0980-\u09FF]/.test(s)) return "bn-IN";
    if (/[\u0900-\u097F]/.test(s)) return "hi-IN";
    if (/[\u0B00-\u0B7F]/.test(s)) return "or-IN";
    if (/[\u0600-\u06FF]/.test(s)) return "ar-SA";
    if (/[\u3040-\u30FF]/.test(s)) return "ja-JP";
    if (/[\uAC00-\uD7AF]/.test(s)) return "ko-KR";
    if (/[\u4E00-\u9FFF]/.test(s)) return "zh-CN";
    if (/[\u0400-\u04FF]/.test(s)) return "ru-RU";
    if (/[\u0B80-\u0BFF]/.test(s)) return "ta-IN";
    if (/[\u0C00-\u0C7F]/.test(s)) return "te-IN";
    if (/[\u0A80-\u0AFF]/.test(s)) return "gu-IN";
    if (/[\u0A00-\u0A7F]/.test(s)) return "pa-IN";
    if (/[\u0C80-\u0CFF]/.test(s)) return "kn-IN";
    if (/[\u0D00-\u0D7F]/.test(s)) return "ml-IN";
    if (BANGLISH_CUES.test(s)) return "bn-IN";
    if (HINGLISH_CUES.test(s)) return "hi-IN";
    return fallback || "en-IN";
}

async function fetchJsonWithRetry(url, payload) {
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const r = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await r.json().catch(() => null);
            if (r.status >= 502 && r.status <= 504 && attempt === 0) {
                await new Promise((res) => setTimeout(res, 600));
                continue;
            }
            return { ok: r.ok && Boolean(data && data.ok !== false), status: r.status, data };
        } catch (err) {
            lastErr = err;
            if (attempt === 0) await new Promise((res) => setTimeout(res, 500));
        }
    }
    return { ok: false, status: 0, error: (lastErr && lastErr.message) || "Network error" };
}

self.onmessage = async (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "detect_lang") {
        self.postMessage({
            type: "detect_lang_result",
            id: msg.id,
            lang: detectLang(msg.text, msg.fallback),
        });
        return;
    }

    if (msg.type === "chat") {
        const cleanText = String(msg.message || "").trim().slice(0, 2000);
        const langHint = detectLang(cleanText, msg.fallbackLang || "en-IN");
        const res = await fetchJsonWithRetry("/api/ai/chat", {
            message: cleanText,
            history: Array.isArray(msg.history) ? msg.history.slice(-8) : [],
            context: msg.context && typeof msg.context === "object" ? msg.context : null,
        });
        self.postMessage({
            type: "chat_result",
            id: msg.id,
            langHint,
            ...res,
        });
        return;
    }

    if (msg.type === "voice_audio") {
        const res = await fetchJsonWithRetry("/api/ai/voice", {
            audio: String(msg.audio || ""),
            mimeType: String(msg.mimeType || "audio/webm"),
            history: Array.isArray(msg.history) ? msg.history.slice(-8) : [],
            context: msg.context && typeof msg.context === "object" ? msg.context : null,
        });
        const transcript = (res && res.data && res.data.transcript) || "";
        const langHint = detectLang(transcript, msg.fallbackLang || "en-IN");
        self.postMessage({
            type: "chat_result",
            id: msg.id,
            langHint,
            ...res,
        });
    }
};
