/* =========================================================
   NEXUS — AppBus
   Tiny postMessage bus.

   - The shell page (data-panel="shell") hosts iframes.
   - Every panel page hosts its content, transparent body.
   - Panels talk to each other through the shell.

   Vocabulary:
     ready      panel -> shell   ("I am mounted")
     theme      shell -> all     (palette change: index + colors)
     theme-next panel -> shell   (PALETTE command from terminal)
     key        keyboard -> shell -> terminal   (virtual key press)
     open       files -> shell -> terminal      ("open <name>")
     execute    shell -> terminal              (raw command line)
     get-uptime terminal -> shell -> system    (request uptime readout)
     uptime     system -> shell -> terminal    (uptime value reply)
     rotate / stop / resume / earth
                terminal -> shell -> globe      (globe controls)
     fullscreen terminal -> shell              (request fullscreen)
========================================================= */

(function () {
    "use strict";

    const PAGE = (document.body && document.body.getAttribute("data-panel")) || "shell";
    const IS_SHELL = window === window.parent;

    const registry = {};   // shell only: panel name -> iframe element
    const handlers = {};   // type -> [fn(payload, from)]
    const forward = {};    // shell only: type -> target panel name (or array)

    function deliver(msg) {
        const type = msg.type;
        const list = handlers[type];
        if (list) {
            list.slice().forEach(
                (fn) => fn(msg.payload, msg.from)
            );
        }
    }

    function dispatch(msg) {
        if (!msg || msg.__app !== "nexus") return;

        if (IS_SHELL) {
            deliver(msg);

            const target = forward[msg.type];
            if (target) {
                const names = Array.isArray(target) ? target : [target];
                names.forEach((name) => {
                    const frame = registry[name];
                    if (frame && frame.contentWindow) {
                        frame.contentWindow.postMessage(msg, "*");
                    }
                });
            }
        } else {
            deliver(msg);
        }
    }

    window.addEventListener("message", (e) => dispatch(e.data), false);

    const NX = {
        isShell: IS_SHELL,
        page: PAGE,

        on(type, fn) {
            (handlers[type] = handlers[type] || []).push(fn);
        },

        emit(type, payload, target) {
            const msg = {
                __app: "nexus",
                from: PAGE,
                type,
                payload
            };

            if (IS_SHELL) {
                // Deliver to shell-level listeners (voice.js, shell.js, ai-agent.js)
                // when broadcasting or targeting the shell itself.
                if (!target || target === PAGE) {
                    deliver(msg);
                }
                if (target) {
                    if (target !== PAGE) {
                        const frame = registry[target];
                        if (frame && frame.contentWindow) {
                            frame.contentWindow.postMessage(msg, "*");
                        }
                    }
                } else {
                    Object.keys(registry).forEach((name) => {
                        const frame = registry[name];
                        if (frame && frame.contentWindow) {
                            frame.contentWindow.postMessage(msg, "*");
                        }
                    });
                }
            } else {
                window.parent.postMessage(msg, "*");
            }
        },

        forward(type, target) {
            forward[type] = target;
        },

        register(name, iframe) {
            registry[name] = iframe;
        },

        ready(payload) {
            NX.emit("ready", Object.assign({ page: PAGE }, payload));
        }
    };

    window.NX = NX;
})();