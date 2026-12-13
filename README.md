# VALORANT Esports Spectator HUD & Broadcast Studio

A complete **VALORANT Esports Broadcast Studio** desktop & web application with a transparent **`1920x1080` OBS Browser Source overlay**, **1-click Live Program Monitor**, **Zero-Overwolf Vision Bridge** (OBS WebSocket / Desktop pixel reader), **Built-in Mock Match Simulator**, and optional **Overwolf `ow-electron` GEP client**.

---

## Features

- **All-in-One Desktop App (`/desktop-app`):** Single-window Electron app (`Start-Studio.bat`) that boots the unified backend on `http://localhost:8080` and opens the **VALORANT Broadcast Studio** console (`/admin`).
- **Authentic VCT Broadcast HUD (`/hud-overlay`):**
  - Official VALORANT Agent portraits, white Weapon silhouettes, Ability icons (`C / Q / E / X`), Shield icons, and Map splash art.
  - Dynamic **Buy Phase vs. Combat Phase** player cards + auto **Buy Phase Team Economy Bar** (`FULL BUY`, `HALF BUY`, `FORCE`, `ECO`, `PISTOL`, Loadout Value, Bank, Loss Bonus).
  - Integrated Topbar **Spike Detonation Progress Bar** (`7.0s` & `3.5s` defuse cutoffs), **Auto `1vX` Clutch / `1v1` Duel Banner**, **`FLAWLESS / CLUTCH / THRIFTY / ACE`** round-end callouts, **`TECH PAUSE`**, **`MATCH POINT`**, **Top-Bar-Only Hybrid Mode**, **Center Scoreboard**, **MVP Spotlight**, **`/ult-history` Chart**, and **`/summary` Series Results**.
- **Zero-Overwolf Automated Vision Bridge (`/vision-bridge`):**
  - Reads `1920x1080` VALORANT Observer frames via **OBS WebSocket v5** (`GetSourceScreenshot`) or **Windows Primary Display** at 6 FPS—100% Vanguard-safe (no memory reading or hooks).
  - Built-in Flashbang/Menu guard, 3-frame consensus debouncer, and interactive Canvas **ROI Calibrator** (`http://localhost:8090/calibrate`).

---

## Quick Setup (Windows)

### Prerequisites
- **Node.js 20+** (`https://nodejs.org`)
- **pnpm 9+**:
  ```powershell
  npm install -g pnpm
  ```

### Option A: 1-Click Desktop App (Recommended)
1. Clone the repository:
   ```powershell
   git clone https://github.com/frajAnwar/valorant-esports-hud.git
   cd valorant-esports-hud
   ```
2. Double-click **`Start-Studio.bat`** (or run):
   ```powershell
   pnpm install
   pnpm run build
   pnpm run start:app
   ```
   The **VALORANT Broadcast Studio** window opens automatically with a **Live 16:9 Program Monitor**, **1-Click Mock Simulator**, and **1-Click Vision Bridge**.

### Option B: Standalone Web Mode (Single Port `8080`)
```powershell
pnpm install
pnpm run build
node server/dist/index.js
```
Open **`http://localhost:8080/admin`** in your browser.

### Option C: Build a Windows `.exe` Installer
```powershell
pnpm run package:win
```
Outputs standalone `.exe` / portable binaries to `desktop-app/release/`.

---

## OBS Studio Setup (4 Steps)

1. **Add OBS Browser Source (`1920x1080`)**
   - In OBS Studio, add a **Browser** source:
     - **URL:** `http://localhost:8080/?room=default`
     - **Width:** `1920` | **Height:** `1080`
     - **Custom CSS:** Leave empty (`body` is transparent automatically).
2. **Test Immediately with Mock Simulator**
   - Inside **VALORANT Broadcast Studio** -> **Live Studio** tab, click **Start Simulator**.
   - Both the Studio's embedded **Live Program Monitor** and your **OBS Browser Source** will light up in real time.
3. **Connect Live VALORANT (Zero Overwolf via OBS WebSocket v5)**
   - In OBS Studio: `Tools -> WebSocket Server Settings` -> check **Enable WebSocket Server** (`port 4455`).
   - Add your VALORANT Game/Window Capture source in OBS (e.g. named `VALORANT`).
   - In the Studio's **ROI Calibrator** tab, click **Launch ROI Calibrator**, upload one `1920x1080` VALORANT custom-lobby Observer screenshot, verify the boxes, and click **Save calibration.json**.
   - Back on **Live Studio**, click **Start Vision Bridge**.
4. **Go Live**
   - Use **Match & Teams** to customize Team Names, Tricodes, Colors, Built-in Crest Presets (or custom Logo URLs), Coaches, Sponsors, and Series Map Results. Settings automatically persist to disk across restarts.

---

## Monorepo Packages

| Package | Description |
| :--- | :--- |
| [`/shared`](shared) | Shared TypeScript contracts (`MatchState`, `PlayerState`, `BroadcastConfig`, `OverwolfRawEvent`, `AdminOverridePayload`) and constants. |
| [`/server`](server) | Unified HTTP + WebSocket server (`port 8080`), static HUD hosting, `100ms` snapshot broadcaster, Studio process controller, JSON persistence, and `npm run simulate`. |
| [`/hud-overlay`](hud-overlay) | React + Vite + Tailwind transparent OBS HUD (`/`, `/ult-history`, `/summary`) and Broadcast Studio UI (`/admin`). |
| [`/vision-bridge`](vision-bridge) | Pure Node.js OBS WebSocket / Desktop pixel-ROI analyzer + `http://localhost:8090/calibrate`. |
| [`/desktop-app`](desktop-app) | Electron standalone Studio shell + `electron-builder` Windows packaging config. |
| [`/overwolf-client`](overwolf-client) | Optional `@overwolf/ow-electron` GEP client for approved Overwolf developer accounts. |
