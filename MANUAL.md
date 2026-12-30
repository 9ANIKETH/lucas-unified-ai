# LUCAS Unified Single-Server AI Command Center — v4.1.0

Everything runs inside **ONE single server** on **`http://127.0.0.1:5173`**:
- `/` → LUCAS Dashboard + Hologram AI + Multilingual Male Voice Control
- `/earth/` → Integrated 3D Earth Engine (production bundle, 39 live layers, 6 shaders, 5 map stacks)
- `/api/ai/*` → Gemini **`gemini-3.5-flash-lite`** / OpenAI full-project controller (`.env`)
- `/api/health`, `/api/system/status`, `/api/logs` → Real-time health, security & telemetry
- `/api/*` → 41 live OSINT Earth provider plugins mounted in-process

## Security & Performance (v4.1.0)
- **Security:** `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, same-origin CSRF gate on AI/status/log routes, sliding-window rate limit (`30 req/min/IP` on `/api/ai/chat`), strict action allowlist + input validation, dotfile blocking (`/.env`, `/.git`, `/.gev-cache`), XSS-safe voice selector, no secrets baked into Docker images or git.
- **Performance:** Gzip compression (`node:zlib`), strong `ETag` (`304 Not Modified`), immutable caching for hashed Earth assets, hidden-tab WebGL2 pause in `ai.html`, upstream AI timeout (`25s`), HTTP keep-alive tuning.

## Quick Start
1. Put your key in **`c:\Users\Aniketh\Desktop\AI_UI\.env`** (`GEMINI_API_KEY` or `OPENAI_API_KEY`).
2. Local: Double-click **`start-lucas.bat`** (or `npm start`).
3. Docker (single container): Double-click **`docker-up.bat`** (or `docker compose up --build -d`).
4. Kubernetes (single Deployment + NodePort `30517`):
   ```bash
   kubectl apply -f k8s/namespace.yaml
   kubectl -n lucas-ai create secret generic lucas-secrets --from-literal=GEMINI_API_KEY="YOUR_KEY"
   kubectl apply -k k8s/
   ```

## Speech & Voice Controls (Any Language, Strict Male Voice)
- **`CONV`** (header): Hands-free AI voice conversation mode (zero echo — mic pauses while LUCAS speaks, resumes after).
- **`MIC OFF / ON`**, **`SPK ON / MUTE`**, **Settings → `VOICE INPUT LANG` / `LUCAS MALE VOICE`**.
- Instant voice commands:
  - `"start conversation"` / `"stop conversation"`
  - `"speak in bengali"` / `"bangla te bolo"` · `"speak in hindi"` · `"speak in english"` · `"speak in spanish"` · `"speak in french"` · `"speak in japanese"` · `"speak in arabic"`
  - `"lucas full form e aso"` · `"lucas normal"`
  - `"mute"` / `"unmute"` · `"fullscreen"` · `"open settings"` · `"show manual"`
  - `"matrix theme"` / `"red theme"` / `"tron theme"` / `"blade theme"` ...
  - `"open earth"` / `"close earth"` / `"thermal mode"` / `"night vision"` / `"show flights"` / `"show satellites"` / `"show earthquakes"` / `"fly to kolkata"`
