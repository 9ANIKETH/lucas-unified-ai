/* =========================================================
   NEXUS — audio FX
   Tiny Web Audio synthesizer. No samples, no network.
   gated by settings (localStorage "nexus3.audio"), default ON.
========================================================= */

(function () {
    "use strict";

    const KEY = "nexus3.audio";

    let ctx = null;

    function ac() {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ctx = new AC();
        }
        return ctx;
    }

    function tone(freq, dur, type, vol, endFreq) {
        const a = ac();
        if (!a) return;

        const osc = a.createOscillator();
        const gain = a.createGain();

        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, a.currentTime);

        if (endFreq) {
            osc.frequency.exponentialRampToValueAtTime(
                endFreq,
                a.currentTime + dur
            );
        }

        gain.gain.setValueAtTime(0.0001, a.currentTime);
        gain.gain.exponentialRampToValueAtTime(vol || 0.04, a.currentTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);

        osc.connect(gain);
        gain.connect(a.destination);

        osc.start(a.currentTime);
        osc.stop(a.currentTime + dur + 0.02);
    }

    const SFX = {
        stdout() { tone(1320, 0.05, "sine", 0.025); },
        input()  { tone(620, 0.04, "triangle", 0.02); },
        key()    { tone(940, 0.03, "square", 0.012); },
        folder() { tone(160, 0.07, "sine", 0.03); },
        theme()  { tone(520, 0.1, "sine", 0.03, 980); },
        granted(){ tone(660, 0.09, "sine", 0.03, 990); tone(990, 0.12, "sine", 0.025, 1320); },
        denied() { tone(220, 0.14, "square", 0.025); }
    };

    function enabled() {
        let v = null;
        try {
            v = localStorage.getItem(KEY);
        } catch (e) { }
        return v === null ? true : v === "1";
    }

    function set(flag) {
        try {
            localStorage.setItem(KEY, flag ? "1" : "0");
        } catch (e) { }
    }

    function play(name) {
        if (!enabled()) return;
        if (SFX[name]) SFX[name]();
    }

    window.NXAUDIO = {
        play,
        enabled,
        set
    };
})();