# VoiceAgent — AI-Powered Browser Voice Agent

A unified monorepo containing the Chrome/Brave Manifest V3 extension, NestJS + MongoDB orchestrator, and User Dashboard / HITL PWA.

## Project Structure

```text
voice-command-extension/
├── extension/          # Chrome / Brave / Edge MV3 Browser Extension (Load unpacked here)
│   ├── manifest.json
│   ├── background.js   # Tab-group isolation & message routing
│   ├── content.js      # Tier 1 DOM indexer, form filler & visual element highlighter
│   ├── commands.js     # Fast local command parser
│   ├── sidepanel/      # Persistent AI Agent Side Panel (tasks, HITL, voice interrupt)
│   ├── popup/          # Quick toolbar popup
│   ├── listener/       # Background mic listener (Web Speech + Whisper VAD for Brave)
│   ├── options/        # Settings, mic setup, custom commands
│   └── vendor/         # Bundled MV3-safe Socket.IO client
├── backend/            # NestJS + TypeScript + MongoDB Orchestrator
│   └── src/
│       ├── actions/    # Isolated LLM action modules (navigate, click, type, fill-form, etc.)
│       ├── agent/      # Observe -> JEV Classify -> Plan -> HITL -> Execute loop
│       ├── auth/       # JWT auth & HITL strictness preferences
│       ├── gateway/    # Socket.IO gateway (extension + dashboard)
│       ├── perception/ # Tier 1 DOM Classifier (JEV hook + heuristic fallback)
│       ├── profile/    # User Data Vault (MongoDB)
│       ├── queue/      # Parallel task queue & voice interrupt cancellation
│       └── usage/      # Subscription & monthly usage tracking
└── dashboard/          # Separate Web App & Installable HITL PWA
    ├── index.html
    ├── app.js
    ├── styles.css
    ├── manifest.webmanifest
    └── sw.js
```

## Quick Start

1. **Start MongoDB & NestJS Backend**
   ```bash
   cd backend
   cp .env.example .env
   docker compose up -d
   npm install
   npm run start:dev
   ```

2. **Serve the User Dashboard & HITL PWA**
   ```bash
   cd dashboard
   python3 -m http.server 3000
   ```
   Open `http://localhost:3000`, create an account, and fill out your **User Data Vault**.

3. **Load the Extension in Brave / Chrome**
   - Open `brave://extensions` (or `chrome://extensions`) and enable **Developer mode**.
   - Click **Load unpacked** and select **`voice-command-extension/extension`**.
   - Open the popup → **Open AI Agent Side Panel** and sign in.
