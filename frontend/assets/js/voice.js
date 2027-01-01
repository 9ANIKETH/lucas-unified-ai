/* =========================================================
   LUCAS v4.1.0 — Speech Control & Multilingual Male Voice Engine
   - Full speech-based control (AI, Earth 3D, 39 Layers, Shaders,
     Themes, Language Switching, Mute/Unmute, Settings, Fullscreen)
   - Auto language detection (14 scripts + Banglish / Hinglish cues)
   - STRICT MALE VOICE selection across all languages (XSS-safe)
   - Hands-free Conversation Mode (zero echo loop: pauses mic while speaking)
========================================================= */

(function () {
    "use strict";

    const LANG_KEY = "nexus3.voiceLang";
    const VOICE_KEY = "nexus3.maleVoiceName";
    const TONE_KEY = "nexus3.voiceTone";
    const $ = (id) => document.getElementById(id);

    const micBtn = $("micButton");
    const micLabel = $("micLabel");
    const spkBtn = $("speakerButton");
    const spkLabel = $("speakerLabel");
    const convBtn = $("convButton");
    const convLabel = $("convLabel");
    const statusEl = $("voiceStatus");
    const langSelect = $("setVoiceLang");
    const voiceSelect = $("setMaleVoice");
    const toneSelect = $("setVoiceTone");
    const toneTestBtn = $("testVoiceTone");

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    let recognition = null;
    let micActive = false;
    let convMode = false;
    let speaking = false;
    let pausedForSpeech = false;
    let recRunning = false;
    let micError = false;
    let statusTimer = null;
    let resumeTimer = null;
    let restartTimer = null;
    let speakWatchdog = null;
    let speakDelayTimer = null;
    let startFallback = null;
    let micPrimed = false;
    let cachedVoices = [];
    let networkErrorCount = 0;
    let usingServerVad = false;
    let vadStream = null;
    let vadCtx = null;
    let vadAnalyser = null;
    let vadTimer = null;
    let vadRecorder = null;
    let vadChunks = [];
    let vadSpeaking = false;
    let vadSpeechStart = 0;
    let vadLastLoud = 0;
    let vadBusyUpload = false;
    let neuralAudio = null;
    let neuralBeatTimer = null;
    let neuralAbort = null;

    function logVoiceToPanel(text, tone) {
        if (window.NX) NX.emit("voice-info", { text, tone: tone || "muted" }, "terminal");
    }

    async function primeMicPermission() {
        if (micPrimed || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return true;
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach((tr) => tr.stop());
            micPrimed = true;
            return true;
        } catch (err) {
            const name = err && err.name;
            if (name === "NotAllowedError" || name === "PermissionDeniedError") {
                micError = true;
                micActive = false;
                convMode = false;
                renderMicUI();
                setStatus("MIC DENIED", "warn", 3600);
                logVoiceToPanel("[ WARN ] Microphone permission denied — allow mic in browser address bar.", "warning");
                return false;
            }
            if (name === "NotFoundError" || name === "DevicesNotFoundError") {
                micError = true;
                micActive = false;
                convMode = false;
                renderMicUI();
                setStatus("NO MIC FOUND", "warn", 3600);
                logVoiceToPanel("[ WARN ] No microphone detected on this device.", "warning");
                return false;
            }
            return true;
        }
    }
    let toneCtx = null;

    // Voxora-parity Same-Tone Lock presets (Microsoft Natural Neural Male voices)
    const TONE_PRESETS = {
        professional: { label: "PROFESSIONAL", rate: 1.02, pitchMale: 0.86, pitchFallback: 0.74, volume: 1.0, chime: [440, 554] },
        warm:         { label: "WARM",         rate: 0.94, pitchMale: 0.90, pitchFallback: 0.78, volume: 1.0, chime: [480, 600] },
        calm:         { label: "CALM",         rate: 0.88, pitchMale: 0.82, pitchFallback: 0.72, volume: 0.96, chime: [392, 523] },
        neutral:      { label: "NEUTRAL",      rate: 1.00, pitchMale: 0.92, pitchFallback: 0.80, volume: 1.0, chime: [460, 560] },
        energetic:    { label: "ENERGETIC",    rate: 1.12, pitchMale: 1.00, pitchFallback: 0.86, volume: 1.0, chime: [523, 659] },
        dramatic:     { label: "DRAMATIC",     rate: 0.90, pitchMale: 0.74, pitchFallback: 0.64, volume: 1.0, chime: [330, 440] },
        cheerful:     { label: "CHEERFUL",     rate: 1.06, pitchMale: 0.98, pitchFallback: 0.84, volume: 1.0, chime: [560, 720] },
    };

    function getTone() {
        try {
            const t = localStorage.getItem(TONE_KEY) || "professional";
            return Object.hasOwn(TONE_PRESETS, t) ? t : "professional";
        } catch { return "professional"; }
    }

    function getTonePreset() {
        return TONE_PRESETS[getTone()] || TONE_PRESETS.jarvis;
    }

    function setTone(name) {
        const key = String(name || "").trim().toLowerCase();
        if (!Object.hasOwn(TONE_PRESETS, key)) return false;
        try { localStorage.setItem(TONE_KEY, key); } catch { }
        if (toneSelect) toneSelect.value = key;
        setStatus("TONE: " + TONE_PRESETS[key].label, "ok", 1800);
        return true;
    }

    function previewTone() {
        const curLang = getLang();
        const preset = getTonePreset();
        const base = curLang.split("-")[0];
        const SAMPLES = {
            bn: `Nomoskar, ami Lucas. Ei holo amar ${preset.label} tone.`,
            hi: `Namaste, main Lucas hoon. Yeh mera ${preset.label} tone hai.`,
            ta: `Vanakkam, naan Lucas. Idhu ennoda ${preset.label} tone.`,
            te: `Namaskaram, nenu Lucas. Idi naa ${preset.label} tone.`,
            mr: `Namaskar, mi Lucas aahe. Ha maza ${preset.label} tone aahe.`,
            gu: `Namaste, hu Lucas chhu. Aa maro ${preset.label} tone chhe.`,
            kn: `Namaskara, naanu Lucas. Idu nanna ${preset.label} tone.`,
            ml: `Namaskaram, njaan Lucas aanu. Ithu ente ${preset.label} tone aanu.`,
            pa: `Sat Sri Akal, main Lucas haan. Eh mera ${preset.label} tone hai.`,
            or: `Namaskar, mu Lucas. Eha mora ${preset.label} tone.`,
            as: `Nomoskar, moi Lucas. Eitu mur ${preset.label} tone.`,
            ur: `Adaab, main Lucas hoon. Yeh mera ${preset.label} tone hai.`
        };
        const sample = SAMPLES[base] || `Hello, I am Lucas speaking in ${preset.label.toLowerCase()} tone.`;
        playConvTone("reply");
        speak(sample, { wake: true });
    }

    function playConvTone(kind) {
        if (!isSpeakerOn()) return;
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            if (!toneCtx) toneCtx = new AC();
            if (toneCtx.state === "suspended") toneCtx.resume().catch(() => { });
            const now = toneCtx.currentTime;
            const osc = toneCtx.createOscillator();
            const gain = toneCtx.createGain();
            const p = getTonePreset();
            osc.type = "sine";
            if (kind === "listen") {
                osc.frequency.setValueAtTime(520, now);
                osc.frequency.exponentialRampToValueAtTime(690, now + 0.09);
                gain.gain.setValueAtTime(0.0001, now);
                gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
                osc.connect(gain); gain.connect(toneCtx.destination);
                osc.start(now); osc.stop(now + 0.17);
            } else if (kind === "reply") {
                osc.frequency.setValueAtTime(p.chime[0], now);
                osc.frequency.exponentialRampToValueAtTime(p.chime[1], now + 0.085);
                gain.gain.setValueAtTime(0.0001, now);
                gain.gain.linearRampToValueAtTime(0.045, now + 0.012);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
                osc.connect(gain); gain.connect(toneCtx.destination);
                osc.start(now); osc.stop(now + 0.16);
            } else if (kind === "stop") {
                osc.frequency.setValueAtTime(520, now);
                osc.frequency.exponentialRampToValueAtTime(360, now + 0.11);
                gain.gain.setValueAtTime(0.0001, now);
                gain.gain.linearRampToValueAtTime(0.048, now + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
                osc.connect(gain); gain.connect(toneCtx.destination);
                osc.start(now); osc.stop(now + 0.19);
            }
        } catch { }
    }

    function escapeAttr(s) {
        return String(s || "").replace(/[&<>"']/g, (c) => (
            c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;"
        ));
    }

    /* ---------- Strict Male Voice Detection (All Indian + Global Languages) ---------- */

    const MALE_HINTS = [
        // Indian Male Voices (Microsoft Natural/Online, Google, Apple)
        "prabhat", "ravi", "madhur", "hemant", "bashkar", "valluvar", "mohan",
        "arjun", "niranjan", "surya", "krishna", "karthik", "sagar", "anil",
        "aarav", "manohar", "gagan", "midhun", "salman", "vikram", "rohan",
        "rajesh", "subhas", "tanveer", "imran", "arnab", "shashi", "pradeep",
        "rakesh", "sanjay", "amit", "deepak", "suhas", "suresh", "harish",
        "ganesh", "dinesh", "mahesh", "naresh", "ramesh", "nilesh", "prakash",
        "vivek", "abhishek", "aditya", "akash", "ankit", "ashok", "chirag",
        "harsh", "ishaan", "karan", "nikhil", "pranav", "rahul", "siddharth",
        "tushar", "varun", "yash", "brij", "dev", "jay", "om",
        // Global Male Voices
        "male", "man", "david", "mark", "george", "daniel", "james", "richard",
        "guy", "ryan", "andrew", "brian", "christopher", "eric", "steffan",
        "roger", "william", "thomas", "oliver", "alfie", "adam", "alex",
        "liam", "noah", "lucas", "marcus", "paul", "peter", "john", "mike",
        "henri", "alvaro", "diego", "mateo", "jorge", "paolo", "luca",
        "conrad", "killian", "stefan", "keita", "daichi", "hamed", "shakir",
        "yunxi", "yunjian", "yunyang", "kangkang", "dmitry", "pavel"
    ];

    const FEMALE_HINTS = [
        // Indian Female Voices (strictly penalized for male-only output)
        "neerja", "heera", "kalpana", "swara", "nabanita", "tanishaa", "pallavi",
        "shruti", "aarohi", "dhwani", "sapna", "sobhana", "kavya", "priya",
        "ananya", "diya", "ishita", "meera", "pooja", "riya", "shreya", "sneha",
        "tanvi", "aditi", "bhumika", "divya", "gauri", "kajal", "lakshmi", "maya",
        "nisha", "radha", "rani", "rekha", "ritu", "roshni", "suman", "sunita",
        "tara", "uma", "vidya", "geeta", "lata", "usha", "gul",
        // Global Female Voices
        "female", "woman", "zira", "hazel", "susan", "samantha", "victoria",
        "aria", "jenny", "michelle", "libby", "sonia", "natasha", "clara",
        "emily", "eva", "elena", "anna", "sofia", "maria", "monica", "paulina",
        "sabina", "hedda", "katja", "amala", "denise", "julie", "hortense",
        "elsa", "nanami", "haruka", "ayumi", "sayaka", "huihui", "yaoyao",
        "xiaoxiao", "irina", "svetlana", "zariyah", "salma", "fatima",
        "google us english"
    ];

    function refreshVoices() {
        try {
            if (!("speechSynthesis" in window)) return [];
            cachedVoices = window.speechSynthesis.getVoices() || [];
            populateVoiceSelect();
            return cachedVoices;
        } catch {
            return [];
        }
    }

    function getVoicePreference() {
        try { return localStorage.getItem(VOICE_KEY) || "auto"; } catch { return "auto"; }
    }

    function setVoicePreference(name) {
        try { localStorage.setItem(VOICE_KEY, String(name || "auto").slice(0, 120)); } catch { }
    }

    function scoreMaleVoice(voice, targetLang) {
        const name = (voice.name || "").toLowerCase();
        const lang = (voice.lang || "").toLowerCase();
        const tgt = (targetLang || "").toLowerCase();
        const tgtBase = tgt.split("-")[0];
        const isIndianTarget = tgt.endsWith("-in") || ["bn", "hi", "ta", "te", "mr", "gu", "kn", "ml", "pa", "or", "as", "ur"].includes(tgtBase);
        const isIndianVoice = lang.endsWith("-in") || /\b(india|indian|hindi|bengali|tamil|telugu|marathi|gujarati|kannada|malayalam|punjabi|odia|assamese|urdu)\b/i.test(name);

        let score = 0;
        if (tgt && lang === tgt) score += 72;
        else if (tgtBase && lang.startsWith(tgtBase)) score += 52;
        else if (isIndianTarget && isIndianVoice) score += 32; // Keep authentic Indian male tone across all Indian languages
        else if (tgtBase === "bn" && (lang.startsWith("hi") || lang.startsWith("en-in"))) score += 18;

        const isMale = MALE_HINTS.some((h) => name.includes(h));
        const isFemale = FEMALE_HINTS.some((h) => name.includes(h));
        if (isMale) score += 140;
        if (isFemale && !isMale) score -= 260;

        if (name.includes("natural") || name.includes("online")) score += 34;
        if (name.includes("microsoft")) score += 14;
        return score;
    }

    function isLikelyMale(voice) {
        const n = (voice.name || "").toLowerCase();
        const m = MALE_HINTS.some((h) => n.includes(h));
        const f = FEMALE_HINTS.some((h) => n.includes(h));
        return m || !f;
    }

    function pickMaleVoice(targetLang) {
        let voices = cachedVoices;
        if (!voices.length) voices = refreshVoices();
        if (!voices.length) return { voice: null, needsDeepPitch: true };

        const pref = getVoicePreference();
        if (pref && pref !== "auto") {
            const exact = voices.find((v) => v.name === pref);
            if (exact) return { voice: exact, needsDeepPitch: !isLikelyMale(exact) };
        }

        const ranked = voices
            .map((v) => ({ v, s: scoreMaleVoice(v, targetLang) }))
            .sort((a, b) => b.s - a.s);

        const best = ranked[0]?.v || voices[0];
        const maleMatch = MALE_HINTS.some((h) => (best.name || "").toLowerCase().includes(h));
        return { voice: best, needsDeepPitch: !maleMatch };
    }

    function populateVoiceSelect() {
        if (!voiceSelect) return;
        const current = getVoicePreference();
        const maleVoices = cachedVoices.filter((v) => isLikelyMale(v));
        const list = maleVoices.length ? maleVoices : cachedVoices;
        const prev = voiceSelect.value || current;
        voiceSelect.innerHTML =
            '<option value="auto">AUTO MALE (ANY LANG)</option>' +
            list
                .map((v) => {
                    const safeName = escapeAttr(v.name);
                    const safeLang = escapeAttr(v.lang);
                    return `<option value="${safeName}">${safeName} (${safeLang})</option>`;
                })
                .join("");
        voiceSelect.value = [...voiceSelect.options].some((o) => o.value === prev) ? prev : "auto";
    }

    /* ---------- Automatic Language Detection (Script + Romanized) ---------- */

    const BANGLISH_CUES = /\b(kemon|ache|acho|tumi|ami|amar|tomar|koro|korbe|dekhao|bolo|chalu|bondho|kotha|ekhon|bhalo|kichu|shob|puro|jabe|lagbe|chai|hobe|korbo|koto)\b/i;
    const HINGLISH_CUES = /\b(kaise|kaisa|mera|meri|tera|kya|karo|dikhao|bolo|bhai|yaar|accha|theek|abhi|hai|hoon|hain|nahi|chalu|band|mujhe|batao)\b/i;

    function detectTextLang(text, fallbackLang) {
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
        return fallbackLang || (getLang() === "auto" ? (navigator.language || "en-IN") : getLang());
    }

    const ALLOWED_LANGS = new Set([
        "auto",
        "en-IN", "bn-IN", "bn-BD", "hi-IN", "ta-IN", "te-IN", "mr-IN",
        "gu-IN", "kn-IN", "ml-IN", "pa-IN", "or-IN", "as-IN", "ur-IN",
        "en-US", "en-GB", "es-ES", "fr-FR", "de-DE", "ja-JP", "ar-SA"
    ]);

    function getLang() {
        try {
            const l = localStorage.getItem(LANG_KEY) || "en-IN";
            return ALLOWED_LANGS.has(l) ? l : "en-IN";
        } catch {
            return "en-IN";
        }
    }

    function resolveRecLang() {
        const l = getLang();
        return l === "auto" ? (navigator.language || "en-IN") : l;
    }

    function setLang(lang) {
        const clean = ALLOWED_LANGS.has(lang) ? lang : "en-IN";
        try { localStorage.setItem(LANG_KEY, clean); } catch { }
        if (langSelect) langSelect.value = clean;
        if (recognition) {
            recognition.lang = resolveRecLang();
            if (micActive && !pausedForSpeech && !speaking) {
                try { recognition.stop(); } catch { }
            }
        }
        setStatus("LANG: " + clean.toUpperCase(), "ok", 1800);
    }

    function setStatus(text, tone, holdMs) {
        if (!statusEl) return;
        clearTimeout(statusTimer);
        statusEl.textContent = text || "";
        statusEl.className = "voice-status" + (text ? " show" : "") + (tone ? " " + tone : "");
        if (holdMs && holdMs > 0) {
            statusTimer = setTimeout(() => {
                if (convMode) setStatus("CONV · LISTENING...", "live", 0);
                else if (micActive && !micError) setStatus("LISTENING...", "live", 0);
                else setStatus("", "", 0);
            }, holdMs);
        }
    }

    /* ---------- Speaker (Audio FX + Strict Male TTS) ---------- */

    function isSpeakerOn() {
        return window.NXAUDIO ? NXAUDIO.enabled() : true;
    }

    function renderSpeakerUI() {
        const on = isSpeakerOn();
        if (spkBtn) {
            spkBtn.classList.toggle("on", on);
            spkBtn.classList.toggle("muted", !on);
            spkBtn.setAttribute("aria-pressed", String(on));
            spkBtn.title = on ? "Speaker ON — Male LUCAS voice (click to mute)" : "Speaker MUTED (click to unmute)";
        }
        if (spkLabel) spkLabel.textContent = on ? "SPK ON" : "MUTE";
        const chk = $("setAudio");
        if (chk) chk.checked = on;
    }

    function stopNeuralAudio() {
        clearInterval(neuralBeatTimer);
        neuralBeatTimer = null;
        if (neuralAbort) {
            try { neuralAbort.abort(); } catch { }
            neuralAbort = null;
        }
        if (neuralAudio) {
            try {
                neuralAudio.pause();
                neuralAudio.src = "";
            } catch { }
            neuralAudio = null;
        }
    }

    function stopSpeak() {
        speaking = false;
        stopNeuralAudio();
        clearTimeout(speakWatchdog);
        clearTimeout(speakDelayTimer);
        clearTimeout(startFallback);
        try {
            if (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
                window.speechSynthesis.cancel();
            }
        } catch { }
        resumeMicAfterSpeech();
    }

    function setSpeaker(on) {
        const flag = Boolean(on);
        if (window.NXAUDIO) NXAUDIO.set(flag);
        if (!flag) {
            stopSpeak();
            setStatus("SPEAKER MUTED", "warn", 1800);
        } else {
            if (window.NXAUDIO) NXAUDIO.play("granted");
            setStatus("SPEAKER ON (MALE)", "ok", 1600);
        }
        renderSpeakerUI();
    }

    function toggleSpeaker() {
        setSpeaker(!isSpeakerOn());
    }

    function pickRecMimeType() {
        if (typeof MediaRecorder === "undefined") return "";
        const cands = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
        return cands.find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || "";
    }

    function blobToBase64(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const s = String(reader.result || "");
                const idx = s.indexOf(",");
                resolve(idx >= 0 ? s.slice(idx + 1) : s);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    }

    function stopVadRecorder() {
        clearInterval(vadTimer);
        vadTimer = null;
        vadSpeaking = false;
        vadBusyUpload = false;
        if (vadRecorder) {
            try {
                vadRecorder.onstop = null;
                vadRecorder.ondataavailable = null;
                if (vadRecorder.state !== "inactive") vadRecorder.stop();
            } catch { }
            vadRecorder = null;
        }
        vadChunks = [];
        if (vadStream) {
            try { vadStream.getTracks().forEach((t) => t.stop()); } catch { }
            vadStream = null;
        }
        if (vadCtx) {
            try { vadCtx.close(); } catch { }
            vadCtx = null;
        }
        vadAnalyser = null;
    }

    async function startVadRecorder() {
        if (vadTimer || (!micActive && !convMode)) return;
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
            setStatus("MIC UNSUPPORTED", "warn", 3200);
            logVoiceToPanel("[ WARN ] Audio recording not supported in this browser.", "warning");
            return;
        }
        usingServerVad = true;
        if (recognition) {
            try {
                recognition.onstart = null;
                recognition.onresult = null;
                recognition.onerror = null;
                recognition.onend = null;
                recognition.abort();
            } catch { }
            recognition = null;
        }
        recRunning = false;

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
            });
            if (!micActive && !convMode) {
                stream.getTracks().forEach((t) => t.stop());
                return;
            }
            vadStream = stream;
            const AC = window.AudioContext || window.webkitAudioContext;
            vadCtx = new AC();
            const src = vadCtx.createMediaStreamSource(stream);
            vadAnalyser = vadCtx.createAnalyser();
            vadAnalyser.fftSize = 512;
            src.connect(vadAnalyser);

            const mimeType = pickRecMimeType();
            const buf = new Uint8Array(vadAnalyser.fftSize);
            setStatus("CONV · HD MIC LIVE", "live", 0);
            if (window.NX) NX.emit("voice-state", { listening: true }, "terminal");

            vadTimer = setInterval(() => {
                if ((!micActive && !convMode) || !vadAnalyser) return;
                if (speaking || pausedForSpeech || vadBusyUpload) return;

                vadAnalyser.getByteTimeDomainData(buf);
                let sum = 0;
                for (let i = 0; i < buf.length; i++) {
                    const v = (buf[i] - 128) / 128;
                    sum += v * v;
                }
                const rms = Math.sqrt(sum / buf.length);
                const now = Date.now();

                if (!vadSpeaking) {
                    if (rms > 0.022) {
                        vadSpeaking = true;
                        vadSpeechStart = now;
                        vadLastLoud = now;
                        vadChunks = [];
                        try {
                            vadRecorder = mimeType ? new MediaRecorder(vadStream, { mimeType }) : new MediaRecorder(vadStream);
                            vadRecorder.ondataavailable = (ev) => {
                                if (ev.data && ev.data.size > 0) vadChunks.push(ev.data);
                            };
                            vadRecorder.onstop = async () => {
                                const dur = Date.now() - vadSpeechStart;
                                const chunks = vadChunks.slice();
                                vadChunks = [];
                                const recMime = (vadRecorder && vadRecorder.mimeType) || mimeType || "audio/webm";
                                if (!micActive && !convMode) return;
                                const blob = new Blob(chunks, { type: recMime });
                                if (dur < 380 || blob.size < 1600) {
                                    setStatus("CONV · HD MIC LIVE", "live", 0);
                                    return;
                                }
                                vadBusyUpload = true;
                                setStatus("ANALYZING VOICE...", "live", 0);
                                if (window.NX) NX.emit("voice-interim", { text: "" }, "terminal");
                                try {
                                    const b64 = await blobToBase64(blob);
                                    if (window.NXAI && typeof window.NXAI.askVoiceAudio === "function") {
                                        window.NXAI.askVoiceAudio(b64, recMime, { detectedLang: resolveRecLang() });
                                    }
                                } catch {
                                    vadBusyUpload = false;
                                } finally {
                                    setTimeout(() => { vadBusyUpload = false; }, 1200);
                                }
                            };
                            vadRecorder.start(200);
                            setStatus("HEARING YOU...", "live", 0);
                            if (window.NX) NX.emit("voice-interim", { text: "Listening to your voice..." }, "terminal");
                        } catch {
                            vadSpeaking = false;
                        }
                    }
                } else {
                    if (rms > 0.016) vadLastLoud = now;
                    const silentFor = now - vadLastLoud;
                    const totalDur = now - vadSpeechStart;
                    if (silentFor > 1100 || totalDur > 12000) {
                        vadSpeaking = false;
                        try {
                            if (vadRecorder && vadRecorder.state !== "inactive") vadRecorder.stop();
                        } catch { }
                    }
                }
            }, 60);
        } catch (err) {
            usingServerVad = false;
            setStatus("MIC ERROR", "warn", 3200);
            logVoiceToPanel("[ WARN ] Could not access microphone: " + String((err && err.message) || "denied"), "warning");
        }
    }

    function switchToServerVad(reason) {
        if (usingServerVad) return;
        logVoiceToPanel(`[ VOICE ] ${reason} — switching to HD Server Audio Listening (works in every browser & language).`, "success");
        startVadRecorder();
    }

    function safeStartRecognition(recreate) {
        if (usingServerVad) {
            if (!vadTimer && (micActive || convMode)) startVadRecorder();
            return;
        }
        if ((!micActive && !convMode) || micError || speaking || pausedForSpeech) return;
        if (recRunning && !recreate) return;
        if (!SpeechRec) {
            switchToServerVad("Browser SpeechRecognition unavailable");
            return;
        }

        if (recreate || !recognition) {
            if (recognition) {
                try {
                    recognition.onstart = null;
                    recognition.onresult = null;
                    recognition.onerror = null;
                    recognition.onend = null;
                    recognition.abort();
                } catch { }
            }
            recRunning = false;
            recognition = createRecognition();
        }
        if (!recognition) return;

        try {
            recognition.lang = resolveRecLang();
            recognition.start();
        } catch (err) {
            // InvalidStateError usually means Chrome hasn't finished stopping the old session yet
            recRunning = false;
            clearTimeout(restartTimer);
            restartTimer = setTimeout(() => {
                if ((micActive || convMode) && !micError && !speaking && !pausedForSpeech) {
                    safeStartRecognition(true);
                }
            }, 350);
        }
    }

    function pauseMicForSpeech() {
        if (!micActive && !convMode) return;
        pausedForSpeech = true;
        clearTimeout(resumeTimer);
        clearTimeout(restartTimer);
        if (recognition) {
            try { recognition.abort(); } catch { }
        }
        recRunning = false;
    }

    function resumeMicAfterSpeech() {
        clearTimeout(resumeTimer);
        clearTimeout(restartTimer);
        if (!micActive && !convMode) return;
        resumeTimer = setTimeout(() => {
            pausedForSpeech = false;
            if ((micActive || convMode) && !micError && !speaking) {
                safeStartRecognition(true);
                setStatus(convMode ? "CONV · SPEAK NOW" : "LISTENING...", "live", 0);
            }
        }, 280);
    }

    function finishSpeechState() {
        clearTimeout(speakWatchdog);
        clearTimeout(startFallback);
        const wasSpeaking = speaking;
        speaking = false;
        if (wasSpeaking && window.NX) NX.emit("speak-state", { speaking: false }, "brain");
        if (micActive || convMode) {
            resumeMicAfterSpeech();
            setStatus(convMode ? "CONV · SPEAK NOW" : "LISTENING...", "live", 0);
        } else {
            setStatus("", "", 0);
        }
    }

    function speakBrowserFallback(spokenText, targetLang, shouldWake) {
        if (!("speechSynthesis" in window) || !isSpeakerOn()) {
            finishSpeechState();
            return false;
        }
        try {
            const needsCancel = window.speechSynthesis.speaking || window.speechSynthesis.pending;
            if (needsCancel) {
                try { window.speechSynthesis.cancel(); } catch { }
            }

            const doSpeak = () => {
                if (!speaking || !isSpeakerOn()) return;
                const utter = new SpeechSynthesisUtterance(spokenText);
                const { voice, needsDeepPitch } = pickMaleVoice(targetLang);

                if (voice) {
                    utter.voice = voice;
                    utter.lang = voice.lang || targetLang;
                } else {
                    utter.lang = targetLang;
                }

                const preset = getTonePreset();
                utter.rate = preset.rate;
                utter.pitch = needsDeepPitch ? preset.pitchFallback : preset.pitchMale;
                utter.volume = preset.volume;

                let started = false;
                utter.onstart = () => {
                    started = true;
                    clearTimeout(startFallback);
                    speaking = true;
                    pauseMicForSpeech();
                    if (convMode) playConvTone("reply");
                    setStatus("LUCAS SPEAKING...", "live", 0);
                    if (window.NX) {
                        if (shouldWake) NX.emit("speak", 16000, "brain");
                        NX.emit("speak-state", { speaking: true, beat: 0.9 }, "brain");
                    }
                };
                utter.onboundary = () => {
                    if (speaking && window.NX) {
                        NX.emit("speak-state", { speaking: true, beat: 1.0 }, "brain");
                    }
                };
                utter.onend = () => finishSpeechState();
                utter.onerror = () => finishSpeechState();

                startFallback = setTimeout(() => {
                    if (!started && speaking) {
                        try { window.speechSynthesis.cancel(); } catch { }
                        finishSpeechState();
                    }
                }, 1600);

                const maxWaitMs = Math.max(4500, Math.min(20000, spokenText.length * 115));
                speakWatchdog = setTimeout(() => {
                    if (speaking) {
                        try { window.speechSynthesis.cancel(); } catch { }
                        finishSpeechState();
                    }
                }, maxWaitMs);

                window.speechSynthesis.speak(utter);
            };

            if (needsCancel) speakDelayTimer = setTimeout(doSpeak, 70);
            else doSpeak();
            return true;
        } catch {
            finishSpeechState();
            return false;
        }
    }

    function speak(text, opts) {
        if (!text || !isSpeakerOn()) {
            if (micActive || convMode) resumeMicAfterSpeech();
            return false;
        }
        const shouldWake = !opts || opts.wake !== false;
        const targetLang = (opts && opts.lang) || detectTextLang(text, resolveRecLang());
        const spokenText = String(text).slice(0, 600);

        clearTimeout(speakWatchdog);
        clearTimeout(speakDelayTimer);
        clearTimeout(startFallback);
        stopNeuralAudio();
        pauseMicForSpeech();
        speaking = true;
        setStatus("NEURAL VOICE...", "live", 0);

        // Primary: Voxora-parity Microsoft Edge Natural Male Neural MP3 via /api/tts
        // Fallback: instant browser speechSynthesis male voice if neural TTS is offline/slow
        if (location.protocol === "http:" || location.protocol === "https:") {
            const ctrl = new AbortController();
            neuralAbort = ctrl;
            const timeoutId = setTimeout(() => ctrl.abort(), 9500);
            fetch("/api/tts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: ctrl.signal,
                body: JSON.stringify({
                    text: spokenText,
                    lang: targetLang,
                    tone: getTone(),
                }),
            })
                .then(async (r) => {
                    clearTimeout(timeoutId);
                    if (!speaking || ctrl.signal.aborted) return;
                    if (!r.ok) throw new Error("tts-" + r.status);
                    const blob = await r.blob();
                    if (!blob.size || !speaking) throw new Error("empty-audio");
                    const objUrl = URL.createObjectURL(blob);
                    const audio = new Audio(objUrl);
                    audio.volume = getTonePreset().volume;
                    neuralAudio = audio;

                    const cleanup = () => {
                        clearInterval(neuralBeatTimer);
                        neuralBeatTimer = null;
                        URL.revokeObjectURL(objUrl);
                        if (neuralAudio === audio) neuralAudio = null;
                    };

                    audio.onplay = () => {
                        if (convMode) playConvTone("reply");
                        setStatus("LUCAS SPEAKING (HD)...", "live", 0);
                        if (window.NX) {
                            if (shouldWake) NX.emit("speak", 16000, "brain");
                            NX.emit("speak-state", { speaking: true, beat: 0.9 }, "brain");
                        }
                        clearInterval(neuralBeatTimer);
                        neuralBeatTimer = setInterval(() => {
                            if (speaking && neuralAudio && !neuralAudio.paused && window.NX) {
                                NX.emit("speak-state", { speaking: true, beat: 0.65 + Math.random() * 0.35 }, "brain");
                            }
                        }, 160);
                    };
                    audio.onended = () => { cleanup(); finishSpeechState(); };
                    audio.onerror = () => {
                        cleanup();
                        speakBrowserFallback(spokenText, targetLang, shouldWake);
                    };

                    await audio.play().catch(() => {
                        cleanup();
                        speakBrowserFallback(spokenText, targetLang, shouldWake);
                    });
                })
                .catch(() => {
                    clearTimeout(timeoutId);
                    if (!speaking) return;
                    speakBrowserFallback(spokenText, targetLang, shouldWake);
                });
            return true;
        }

        return speakBrowserFallback(spokenText, targetLang, shouldWake);
    }

    /* ---------- Speech-Based Command Router (Zero-Latency + Any-Lang AI) ---------- */

    const THEME_WORDS = ["blade", "tron", "cyborg", "matrix", "navy", "nord", "red", "interstellar", "apollo", "chalkboard"];
    const LANG_TRIGGERS = [
        { re: /(?:speak in bengali|bangla te bolo|bengali mode|বাংলায় বলো|বাংলা তে বলো)/i, lang: "bn-IN", ack: "Thik ache, ami ekhon bangla te kotha bolbo." },
        { re: /(?:speak in hindi|hindi mein bolo|hindi mode|हिंदी में बोलो)/i, lang: "hi-IN", ack: "Theek hai, main ab hindi mein baat karunga." },
        { re: /(?:speak in tamil|tamil mode|தமிழில் பேசு)/i, lang: "ta-IN", ack: "Sari, naan ippo tamizhil pesugiren." },
        { re: /(?:speak in telugu|telugu mode|తెలుగులో మాట్లాడు)/i, lang: "te-IN", ack: "Sare, nenu ippudu telugulo maatladathanu." },
        { re: /(?:speak in marathi|marathi mode|मराठीत बोल)/i, lang: "mr-IN", ack: "Theek aahe, mi aata marathit bolto." },
        { re: /(?:speak in gujarati|gujarati mode|ગુજરાતીમાં બોલ)/i, lang: "gu-IN", ack: "Barabar, hu have gujaratima vaat karish." },
        { re: /(?:speak in kannada|kannada mode|ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡು)/i, lang: "kn-IN", ack: "Sari, naanu eega kannadadalli maathaduthene." },
        { re: /(?:speak in malayalam|malayalam mode|മലയാളത്തിൽ സംസാരിക്കൂ)/i, lang: "ml-IN", ack: "Shari, njaan ippol malayalathil samsaarikkam." },
        { re: /(?:speak in punjabi|punjabi mode|ਪੰਜਾਬੀ ਵਿੱਚ ਬੋਲ)/i, lang: "pa-IN", ack: "Theek hai, main hun punjabi vich gall karanga." },
        { re: /(?:speak in odia|oriya mode|odia mode)/i, lang: "or-IN", ack: "Thik achi, mu ebe odia re katha hebi." },
        { re: /(?:speak in assamese|assamese mode)/i, lang: "as-IN", ack: "Thik ase, moi etiya oxomiyate kotha patim." },
        { re: /(?:speak in urdu|urdu mode)/i, lang: "ur-IN", ack: "Theek hai, main ab urdu mein baat karunga." },
        { re: /(?:speak in english|english mode|ইংরেজিতে বলো)/i, lang: "en-IN", ack: "Sure, switching to Indian English." },
        { re: /(?:speak in spanish|spanish mode)/i, lang: "es-ES", ack: "De acuerdo, hablo espanol." },
        { re: /(?:speak in french|french mode)/i, lang: "fr-FR", ack: "D'accord, je parle francais." },
        { re: /(?:speak in german|german mode)/i, lang: "de-DE", ack: "Alles klar, ich spreche deutsch." },
        { re: /(?:speak in japanese|japanese mode)/i, lang: "ja-JP", ack: "Wakarimashita." },
        { re: /(?:speak in arabic|arabic mode)/i, lang: "ar-SA", ack: "Hasanan." },
    ];

    function renderMicUI() {
        if (micBtn) {
            micBtn.classList.toggle("on", micActive);
            micBtn.classList.toggle("listening", micActive && !micError && !speaking);
            micBtn.setAttribute("aria-pressed", String(micActive));
            micBtn.title = !SpeechRec
                ? "Voice input not supported in this browser"
                : micActive
                    ? "Microphone ON (click to stop)"
                    : "Microphone OFF (click to speak commands)";
        }
        if (micLabel) micLabel.textContent = micActive ? "MIC ON" : "MIC OFF";

        if (convBtn) {
            convBtn.classList.toggle("on", convMode);
            convBtn.classList.toggle("listening", convMode && !micError && !speaking);
            convBtn.setAttribute("aria-pressed", String(convMode));
            convBtn.title = convMode
                ? "Hands-free AI voice conversation ON (click to stop)"
                : "Start hands-free AI voice conversation (any language, male voice)";
        }
        if (convLabel) convLabel.textContent = convMode ? "CONV ON" : "CONV";
    }

    function handleTranscript(raw) {
        const cleaned = String(raw || "").trim().replace(/[.?!,]+$/g, "").trim();
        if (!cleaned) return;
        const low = cleaned.toLowerCase();

        // 1. Voice-based conversation control
        if (low === "stop conversation" || low === "exit conversation" || low === "conv off" || low.includes("কনভার্সেশন বন্ধ")) {
            stopConversation();
            return;
        }
        if (low === "start conversation" || low === "conversation mode" || low === "voice mode" || low.includes("কথা বলো")) {
            startConversation();
            return;
        }

        // 2. Voice-based language switch
        for (const lt of LANG_TRIGGERS) {
            if (lt.re.test(cleaned)) {
                setLang(lt.lang);
                speak(lt.ack, { lang: lt.lang, wake: true });
                return;
            }
        }

        // 2B. Voice-based male tone preset switch
        for (const key of Object.keys(TONE_PRESETS)) {
            if (low === `${key} tone` || low === `tone ${key}` || low === `set tone ${key}`) {
                setTone(key);
                previewTone();
                return;
            }
        }

        // 3. Instant speaker / mute voice controls
        if (low === "mute" || low === "mute speaker" || low === "speaker off") {
            setSpeaker(false);
            return;
        }
        if (low === "unmute" || low === "speaker on") {
            setSpeaker(true);
            speak("Speaker online.", { wake: false });
            return;
        }

        // 4. Instant AI form wake/sleep
        if (low.includes("full form") || low.includes("ফুল ফর্ম") || low.includes("ফুল ফর্মে") || low.includes("wake up lucas") || low.includes("lucas wake up")) {
            setStatus("HEARD: FULL FORM", "ok", 2200);
            if (window.NX) NX.emit("execute", { cmd: "lucas full form e aso" }, "terminal");
            return;
        }
        if (low === "lucas normal" || low === "lucas standby" || low === "lucas sleep" || low.includes("নরমাল")) {
            setStatus("HEARD: STANDBY", "ok", 2200);
            if (window.NX) NX.emit("execute", { cmd: "lucas normal" }, "terminal");
            return;
        }

        // 5. Instant theme & UI voice controls
        if (low === "fullscreen" || low === "full screen") {
            if (window.NX) NX.emit("fullscreen");
            return;
        }
        if (low === "open settings" || low === "settings") {
            if (window.NX) NX.emit("open-settings");
            return;
        }
        if (low === "show manual" || low === "open manual") {
            if (window.NX) NX.emit("execute", { cmd: "manual" }, "terminal");
            return;
        }
        for (const th of THEME_WORDS) {
            if (low === `${th} theme` || low === `theme ${th}` || low === `set theme ${th}`) {
                if (window.NX) NX.emit("theme-select", { name: th });
                speak(`Switched to ${th} theme.`, { wake: true });
                return;
            }
        }

        setStatus("HEARD: " + cleaned.slice(0, 22), "ok", 2600);

        // 6. Auto-detect spoken language for TTS reply when set to AUTO
        const detectedLang = detectTextLang(cleaned, resolveRecLang());

        // 7. Conversation Mode -> auto-type into right panel, analyze, answer & speak!
        if (convMode) {
            if (window.NX) {
                NX.emit("voice-final", { text: cleaned, detectedLang }, "terminal");
                NX.emit("ai-work", { cmd: "ANALYZING", duration: 16000 }, "brain");
            }
            if (window.NXAI && typeof window.NXAI.ask === "function") {
                window.NXAI.ask(cleaned, { fromVoice: true, detectedLang });
            } else if (window.NX) {
                NX.emit("ai-ask", { text: cleaned, fromVoice: true, detectedLang });
            }
            return;
        }

        // 8. Normal MIC mode: instant Earth shortcuts or route through terminal / AI
        let cmd = cleaned;
        if (low.includes("close god") || low.includes("close earth") || (low.includes("bondho") && low.includes("earth"))) cmd = "gev close";
        else if (low.includes("god's eye") || low.includes("gods eye") || low.includes("godseye") || low.includes("open earth") || low.includes("satellite view")) cmd = "gev open";
        else if (low.includes("thermal mode") || low.includes("flir mode")) cmd = "gev style flir";
        else if (low.includes("night vision") || low.includes("nvg mode")) cmd = "gev style nvg";
        else if (low.includes("crt mode") || low.includes("retro mode")) cmd = "gev style crt";
        else if (low.includes("noir mode")) cmd = "gev style noir";
        else if (low.includes("show flights") || low.includes("track flights")) cmd = "gev layer flights on";
        else if (low.includes("show satellites") || low.includes("track satellites")) cmd = "gev layer satellites on";
        else if (low.includes("show earthquakes") || low.includes("show quakes")) cmd = "gev layer earthquakes on";
        else if (low.includes("show ships") || low.includes("show vessels")) cmd = "gev layer vessels on";
        else if (low.includes("show fires")) cmd = "gev layer fires on";
        else if (low.includes("show weather")) cmd = "gev preset weather";
        else if (low.includes("clear terminal")) cmd = "clear";
        else {
            const flyMatch = low.match(/(?:fly to|zoom to|go to)\s+([a-z\s]+)$/);
            if (flyMatch && flyMatch[1].trim()) cmd = "gev fly " + flyMatch[1].trim();
        }

        if (window.NX) {
            NX.emit("execute", { cmd }, "terminal");
        }
    }

    function createRecognition() {
        if (!SpeechRec) return null;
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = resolveRecLang();

        rec.onstart = () => {
            recRunning = true;
            micError = false;
            renderMicUI();
            if (window.NX) NX.emit("voice-state", { listening: true }, "terminal");
            setStatus(convMode ? "CONV · LISTENING..." : "LISTENING...", "live", 0);
        };

        rec.onresult = (event) => {
            if (speaking) return;
            let interim = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const res = event.results[i];
                const text = res[0] ? res[0].transcript : "";
                if (res.isFinal) {
                    if (window.NX) NX.emit("voice-interim", { text: "" }, "terminal");
                    handleTranscript(text);
                } else {
                    interim += text;
                }
            }
            if (interim.trim()) {
                setStatus("..." + interim.trim().slice(-24), "live", 0);
                if (window.NX) NX.emit("voice-interim", { text: interim.trim() }, "terminal");
            }
        };

        rec.onerror = (event) => {
            const err = event && event.error;
            if (err === "not-allowed" || err === "service-not-allowed") {
                micActive = false;
                convMode = false;
                recRunning = false;
                micError = true;
                renderMicUI();
                setStatus("MIC DENIED", "warn", 3200);
            } else if (err === "audio-capture") {
                micActive = false;
                convMode = false;
                recRunning = false;
                micError = true;
                renderMicUI();
                setStatus("NO MIC FOUND", "warn", 3200);
            } else if (err === "language-not-supported") {
                setStatus("LANG FALLBACK -> EN-IN", "warn", 1800);
                try { localStorage.setItem(LANG_KEY, "en-IN"); } catch { }
                if (langSelect) langSelect.value = "en-IN";
                clearTimeout(restartTimer);
                restartTimer = setTimeout(() => safeStartRecognition(true), 350);
            } else if (err === "no-speech" || err === "aborted") {
                // expected quiet pause or speech pause
            } else if (err === "network") {
                networkErrorCount++;
                if (networkErrorCount >= 2) {
                    switchToServerVad("Browser speech cloud unreachable");
                } else {
                    setStatus("MIC RECONNECTING...", "warn", 1200);
                    clearTimeout(restartTimer);
                    restartTimer = setTimeout(() => safeStartRecognition(true), 500);
                }
            } else {
                setStatus("MIC ERR: " + String(err || "fail").toUpperCase(), "warn", 2400);
            }
        };

        rec.onend = () => {
            recRunning = false;
            if ((micActive || convMode) && !micError && !pausedForSpeech && !speaking) {
                clearTimeout(restartTimer);
                restartTimer = setTimeout(() => safeStartRecognition(false), 220);
            } else {
                renderMicUI();
            }
        };

        return rec;
    }

    function startMic() {
        if (!SpeechRec) {
            setStatus("MIC UNSUPPORTED", "warn", 3200);
            if (window.NXAUDIO) NXAUDIO.play("denied");
            return false;
        }
        micError = false;
        micActive = true;
        pausedForSpeech = false;
        renderMicUI();
        safeStartRecognition(false);
        if (window.NXAUDIO) NXAUDIO.play("input");
        return true;
    }

    function stopMic() {
        micActive = false;
        convMode = false;
        pausedForSpeech = false;
        networkErrorCount = 0;
        usingServerVad = false;
        clearTimeout(resumeTimer);
        clearTimeout(restartTimer);
        clearTimeout(speakWatchdog);
        clearTimeout(startFallback);
        clearTimeout(speakDelayTimer);
        stopVadRecorder();
        if (recognition) {
            try { recognition.abort(); } catch { }
        }
        recRunning = false;
        renderMicUI();
        if (window.NX) {
            NX.emit("voice-interim", { text: "" }, "terminal");
            NX.emit("voice-state", { listening: false }, "terminal");
        }
        setStatus("MIC OFF", "", 1400);
    }

    // Turning MIC ON automatically engages full hands-free Conversation Mode
    function toggleMic() {
        if (micActive || convMode) stopConversation();
        else startConversation();
    }

    async function startConversation() {
        const canRecord = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== "undefined");
        if (!SpeechRec && !canRecord) {
            setStatus("MIC UNSUPPORTED", "warn", 3200);
            logVoiceToPanel("[ WARN ] Microphone speech not supported in this browser. Use Chrome or Edge.", "warning");
            if (window.NXAUDIO) NXAUDIO.play("denied");
            return;
        }
        if (!isSpeakerOn()) setSpeaker(true);
        const ok = await primeMicPermission();
        if (!ok) return;

        micError = false;
        networkErrorCount = 0;
        micActive = true;
        convMode = true;
        pausedForSpeech = false;
        renderMicUI();
        playConvTone("listen");
        setStatus("CONV · ONLINE", "live", 1800);
        logVoiceToPanel("[ VOICE ] Conversation mode ON (multi-threaded) — listening for any language...", "success");
        if (window.NX) {
            NX.emit("ai-work", { cmd: "CONVERSATION", duration: 18000 }, "brain");
            NX.emit("voice-state", { listening: true }, "terminal");
        }
        if (!SpeechRec) {
            usingServerVad = true;
        }
        const curLang = getLang();
        const GREETS = {
            bn: "Lucas online ache. Bolo, kemon acho? Ki niye kotha bolbo?",
            hi: "Lucas online hai. Bataiye, kaise madad kar sakta hoon?",
            ta: "Lucas online irukken. Solunga, enna udhavi venum?",
            te: "Lucas online unnanu. Cheppandi, ela sahayam cheyali?",
            mr: "Lucas online aahe. Sanga, kay madat karu?",
            gu: "Lucas online chhe. Kaho, shu madad karu?",
            kn: "Lucas online iddeene. Heli, enu sahaya beku?",
            ml: "Lucas online aanu. Parayoo, enthaanu sahayam vendathu?",
            pa: "Lucas online hai. Dasso, ki madad kar sakda haan?",
            ur: "Lucas online hai. Bataiye, kya madad kar sakta hoon?"
        };
        const greet = GREETS[curLang.split("-")[0]] || "Hey, Lucas is online. I am listening. How can I help you?";
        const spoke = speak(greet, { wake: true });
        if (!spoke) safeStartRecognition(true);
    }

    function stopConversation() {
        const wasOn = convMode || micActive;
        convMode = false;
        stopMic();
        stopSpeak();
        if (wasOn) playConvTone("stop");
        renderMicUI();
        setStatus("CONV OFF", "", 1600);
        if (window.NX) NX.emit("ai-idle", {}, "brain");
    }

    function toggleConversation() {
        if (convMode) stopConversation();
        else startConversation();
    }

    /* ---------- Wire DOM & AppBus ---------- */

    if (micBtn) micBtn.addEventListener("click", toggleMic);
    if (spkBtn) spkBtn.addEventListener("click", toggleSpeaker);
    if (convBtn) convBtn.addEventListener("click", toggleConversation);

    if (langSelect) {
        langSelect.value = getLang();
        langSelect.addEventListener("change", () => setLang(langSelect.value));
    }

    if (voiceSelect) {
        voiceSelect.addEventListener("change", () => setVoicePreference(voiceSelect.value));
    }

    if (toneSelect) {
        toneSelect.value = getTone();
        toneSelect.addEventListener("change", () => {
            setTone(toneSelect.value);
            previewTone();
        });
    }

    if (toneTestBtn) {
        toneTestBtn.addEventListener("click", previewTone);
    }

    if ("speechSynthesis" in window) {
        refreshVoices();
        window.speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
    }

    if (window.NX) {
        NX.on("tts", (payload) => {
            const text = typeof payload === "string" ? payload : (payload && payload.text);
            if (text) speak(text, payload && typeof payload === "object" ? payload : undefined);
        });
        NX.on("audio-sync", () => renderSpeakerUI());
        NX.on("conv-start", () => startConversation());
        NX.on("conv-stop", () => stopConversation());
        NX.on("voice-lang", (payload) => {
            if (payload && payload.lang) setLang(payload.lang);
        });
    }

    renderMicUI();
    renderSpeakerUI();

    window.NXVOICE = {
        startMic,
        stopMic,
        toggleMic,
        startConversation,
        stopConversation,
        toggleConversation,
        setSpeaker,
        toggleSpeaker,
        speak,
        stopSpeak,
        setLang,
        getLang,
        setTone,
        getTone,
        previewTone,
        listTones: () => Object.keys(TONE_PRESETS),
        detectTextLang,
        listMaleVoices: () => cachedVoices.filter(isLikelyMale).map((v) => `${v.name} (${v.lang})`),
        isMicOn: () => micActive,
        isConvOn: () => convMode,
        isSpeakerOn,
        resumeAfterQuiet: () => {
            vadBusyUpload = false;
            if (micActive || convMode) setStatus(usingServerVad ? "CONV · HD MIC LIVE" : "CONV · SPEAK NOW", "live", 0);
        },
        syncSpeaker: renderSpeakerUI
    };
})();
