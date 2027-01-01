<div align="center">

# LUCAS Unified AI Command Center

**Single-server AI operator combining a WebGL2 Hologram Avatar, Multilingual Male Neural Voice Control, Live Terminal, and an Integrated 3D Earth Engine with 41 OSINT APIs.**

[![Version](https://img.shields.io/badge/version-v4.1.0-00d4ff?style=for-the-badge)](https://github.com/9ANIKETH/lucas-unified-ai/releases/tag/v4.1.0)
[![Live Demo](https://img.shields.io/badge/live_demo-render.com-46e3b7?style=for-the-badge&logo=render&logoColor=white)](https://lucas-unified-ai.onrender.com)
[![License](https://img.shields.io/badge/notices-THIRD__PARTY-f59e0b?style=for-the-badge)](earth-engine/THIRD_PARTY_NOTICES.md)

<p>
  <img src="https://img.shields.io/badge/JavaScript-ES2024-F7DF1E?style=flat-square&logo=javascript&logoColor=black" alt="JavaScript" />
  <img src="https://img.shields.io/badge/Node.js-24.x-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white" alt="CSS3" />
  <img src="https://img.shields.io/badge/WebGL2-GLSL-990000?style=flat-square&logo=webgl&logoColor=white" alt="WebGL2" />
  <img src="https://img.shields.io/badge/CesiumJS-3D_Earth-6CADDF?style=flat-square&logo=cesium&logoColor=white" alt="CesiumJS" />
  <img src="https://img.shields.io/badge/Gemini-3.5_Flash_Lite-4285F4?style=flat-square&logo=googlegemini&logoColor=white" alt="Gemini" />
  <img src="https://img.shields.io/badge/Neural_TTS-10_Indian_Male_Voices-8b5cf6?style=flat-square" alt="Neural TTS" />
  <img src="https://img.shields.io/badge/Docker-Single_Container-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/Kubernetes-Ready-326CE5?style=flat-square&logo=kubernetes&logoColor=white" alt="Kubernetes" />
</p>

**[Live App](https://lucas-unified-ai.onrender.com)** · **[Latest Release (`v4.1.0`)](https://github.com/9ANIKETH/lucas-unified-ai/releases/tag/v4.1.0)** · **[Manual](MANUAL.md)**

</div>

---

## Live Feature Showcase

All previews below are extracted directly from the live production deployment (`lucas-unified-ai.onrender.com`).

### 1. Hologram Humanoid Wake & Conversation Mode
Clicking **`MIC ON` / `CONV ON`** morphs the standby energy sphere into a full WebGL2 particle humanoid with plasma wings and arms the multi-threaded voice conversation loop.

![AI Humanoid Wake & Conversation Mode](docs/media/01-ai-humanoid-wake.gif)

<sub>🎬 [Download MP4 clip (`01-ai-humanoid-wake.mp4`)](docs/media/01-ai-humanoid-wake.mp4)</sub>

---

### 2. Real-Time English AI Chat
Natural conversational replies powered by Gemini (`gemini-3.5-flash-lite`) synchronized with hologram wake animations and live telemetry.

![English AI Voice Chat](docs/media/02-english-voice-chat.gif)

<sub>🎬 [Download MP4 clip (`02-english-voice-chat.mp4`)](docs/media/02-english-voice-chat.mp4)</sub>

---

### 3. Banglish Input → Native Bengali Script & Neural Male Voice
Speaking or typing in **Banglish** (`"tumi ki ki korte paro"`) automatically responds in pure **Bengali script** for natural pronunciation via Microsoft Edge Neural Male TTS (`bn-IN-BashkarNeural`), while keeping the 3D Earth live in the viewport.

![Bengali Neural Reply](docs/media/03-bengali-neural-reply.gif)

<sub>🎬 [Download MP4 clip (`03-bengali-neural-reply.mp4`)](docs/media/03-bengali-neural-reply.mp4)</sub>

---

### 4. Hands-Free Voice Auto-Type Terminal
Spoken instructions stream straight into the right-hand command terminal (`LUCAS-CHAT:~>`) with automatic language detection (`13+` scripts) and `[ ANALYZING ]` state feedback.

![Live Voice Auto-Type](docs/media/04-voice-auto-type.gif)

<sub>🎬 [Download MP4 clip (`04-voice-auto-type.mp4`)](docs/media/04-voice-auto-type.mp4)</sub>

---

### 5. Integrated 3D Earth Engine (`GLOBAL UPLINK`) — Kolkata Zoom
Expand the integrated CesiumJS Earth globe full-screen to inspect high-resolution satellite imagery, fly smoothly to cities (e.g. **Kolkata**), switch shaders (`NORMAL`, `CRT`, `NVG`, `FLIR`, `NOIR`, `ANIME`), and toggle **39 live OSINT layers**.

![3D Earth Kolkata Satellite Zoom](docs/media/05-earth-kolkata-3d.gif)

<sub>🎬 [Download MP4 clip (`05-earth-kolkata-3d.mp4`)](docs/media/05-earth-kolkata-3d.mp4)</sub>

---

## Core Architecture

Everything runs inside **one single Node.js server** (`server.mjs`) with zero extra sidecars:

| Route | Purpose |
| :--- | :--- |
| `/` | LUCAS Command Dashboard, WebGL2 Hologram AI, Terminal & Multilingual Voice Control |
| `/earth/` | Integrated 3D Earth Engine (production bundle, **39 live layers**, **6 shaders**, **5 map stacks**) |
| `/api/ai/chat` & `/api/ai/voice` | Full-project Gemini (`gemini-3.5-flash-lite`) / OpenAI controller + multimodal STT fallback |
| `/api/tts` | Voxora-parity Microsoft Edge **Natural Male Neural TTS** proxy |
| `/api/health`, `/api/system/status`, `/api/logs` | Real-time health, hardware, security & telemetry stream |
| `/api/*` | **41 live OSINT Earth provider plugins** mounted in-process |

---

## Key Features

- **WebGL2 Hologram AI (`frontend/ai.html`)** — Smooth standby core orb that awakens into a particle humanoid during chat or voice tasks, with audio-reactive vocal waveforms and automatic hardware GPU detection (`WEBGL2` + adaptive DPR/MSAA).
- **10 Indian Male Neural Voices + Same-Tone Lock** — Built-in Voxora-parity synthesis across Bengali (`bn-IN-BashkarNeural`), English-IN (`en-IN-PrabhatNeural`), Hindi (`hi-IN-MadhurNeural`), Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, and Urdu, with **7 tone presets** (`professional`, `warm`, `calm`, `neutral`, `energetic`, `dramatic`, `cheerful`).
- **Multi-Threaded Voice Pipeline** — Dedicated Web Worker (`frontend/assets/js/voice-worker.js`) + FIFO turn queue + automatic `MediaRecorder` + Web Audio VAD → Gemini multimodal fallback when browser speech recognition encounters network errors.
- **39 Live Earth Layers & 41 OSINT APIs** — Flights, military aircraft, satellites, vessels, earthquakes, active fires, CCTV feeds, weather radar, storms, wind, AQI, radio, bases, and more.
- **14 Mirror-Glass Themes** — Calibrated smoked-glass UI with smooth scrollable chatbox, clear unshaded 3D Earth viewport, and architectural orbital boot intro (`SKIP INTRO · ESC`).
- **Security Hardened (`v4.1.0`)** — `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, same-origin CSRF checks, sliding-window rate limiting (`30 req/min/IP` on `/api/ai/chat`), strict action allowlist, dotfile blocking (`/.env`, `/.git`, `/.gev-cache`), and zero secrets in images or git.
- **Performance & Keep-Alive** — Gzip compression (`node:zlib`), strong `ETag` (`304 Not Modified`), immutable caching for hashed assets, hidden-tab WebGL pause, `25s` upstream AI timeout, and `10s` Render keep-alive self-ping.

---

## Quick Start

### 1. Environment Configuration
Create a `.env` file in the project root (never commit it):

```env
GEMINI_API_KEY=your_gemini_api_key_here
# Optional alternative provider:
# OPENAI_API_KEY=your_openai_api_key_here
# Optional server port (Render injects PORT automatically):
# LUCAS_PORT=5173
```

### 2. Run Locally (Node.js 20+ / 24.x)

```bash
npm start
# Or double-click start-lucas.bat on Windows
```

Open **`http://127.0.0.1:5173`**.

### 3. Docker (Single Container)

```bash
docker compose up --build -d
# Or double-click docker-up.bat on Windows
```

### 4. Kubernetes (Deployment + NodePort `30517`)

```bash
kubectl apply -f k8s/namespace.yaml
kubectl -n lucas-ai create secret generic lucas-secrets --from-literal=GEMINI_API_KEY="YOUR_KEY"
kubectl apply -k k8s/
```

---

## Voice Commands

| Spoken / Typed Command | Action |
| :--- | :--- |
| `"start conversation"` / `"stop conversation"` | Toggle hands-free voice conversation loop |
| `"speak in bengali"` / `"bangla te bolo"` | Switch reply & male neural voice to Bengali |
| `"speak in hindi"` / `"speak in english"` | Switch reply language & matching neural voice |
| `"lucas full form e aso"` / `"lucas normal"` | Awaken humanoid mode / return to standby orb |
| `"open earth"` / `"close earth"` | Expand or collapse full-screen 3D Earth |
| `"fly to kolkata"` / `"thermal mode"` / `"night vision"` | Control Earth camera & sensor shaders |
| `"show flights"` / `"show satellites"` / `"show earthquakes"` | Toggle live OSINT layers |
| `"matrix theme"` / `"red theme"` / `"tron theme"` | Switch dashboard theme |
| `"mute"` / `"unmute"` / `"fullscreen"` / `"show manual"` | Control audio, layout & help |

---

## Tech Stack Summary

```text
Language   : JavaScript (ES Modules), HTML5, CSS3, GLSL
Runtime    : Node.js 24.x (single unified HTTP/API server, node:zlib, ETag, keep-alive)
3D / FX    : WebGL2 (Hologram AI), CesiumJS (3D Earth Engine), Web Audio API
Concurrency: Web Workers (voice-worker.js), FIFO Turn Queue
AI & Voice : Gemini 3.5 Flash Lite (text + multimodal voice), Microsoft Edge Neural TTS
Deploy     : Docker (multi-stage), Docker Compose, Kubernetes (kustomize), Render
```

---

## Project Layout

```text
AI_UI/
├── server.mjs               # Single unified server (UI + AI + TTS + 41 OSINT APIs)
├── frontend/                # LUCAS shell, terminal, themes, Web Worker & ai.html hologram
├── earth-engine/            # Integrated CesiumJS 3D Earth engine + provider plugins
├── k8s/                     # Namespace, ConfigMap, Deployment, Ingress & Kustomize
├── docs/media/              # Demo MP4 clips & optimized GIF previews
├── Dockerfile               # Multi-stage production container build
├── docker-compose.yml       # Single-container local/prod stack
└── MANUAL.md                # Compact operator manual
```

---

## License & Third-Party Notices

This project integrates open-source software and public GIS/OSINT feeds. Full attributions and licenses are preserved in:
- [`earth-engine/LICENSE`](earth-engine/LICENSE)
- [`earth-engine/THIRD_PARTY_NOTICES.md`](earth-engine/THIRD_PARTY_NOTICES.md)

<div align="center">
  <sub>Built by <b>Aniketh Dey</b> · LUCAS Unified AI Command Center v4.1.0</sub>
</div>
