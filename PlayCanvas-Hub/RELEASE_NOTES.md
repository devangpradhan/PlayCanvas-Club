# Release Notes — PlayCanvas Local Installer & Hub v1.0.0

**Release Date:** 2026-11-28  
**Application ID:** `com.playcanvas.installer.hub`

---

## Overview

Initial release (`v1.0.0`) of **PlayCanvas Local Installer & Hub**, a standalone Neutralinojs desktop application and local Node.js backend (`server.mjs`) for installing, building, updating, and running the open-source PlayCanvas suite locally.

---

## What's New

### Desktop Hub & Backend Architecture
- **Neutralinojs Desktop UI (`app/`)**: Cross-platform desktop shell (`1380x880` default window) with bundled binaries in `app/dist/playcanvas-hub/` for Windows (`playcanvas-hub-win_x64.exe`), Linux (`linux_x64`, `linux_arm64`, `linux_armhf`), and macOS (`mac_x64`, `mac_arm64`, `mac_universal`).
- **Windows Launcher (`PlayCanvas-Hub.bat`)**: Clears any stale listener on `127.0.0.1:4000` and starts `playcanvas-hub-win_x64.exe`.
- **Automatic Backend Lifecycle (`server.mjs`)**: Automatically launches the Node.js API server on `http://127.0.0.1:4000` (overridable via `PLAYCANVAS_HUB_PORT`) and cleans up all child server process trees on exit or shutdown.
- **System Tray Controls**: Tray menu with **Show PlayCanvas Hub**, **Stop All Servers**, and **Quit PlayCanvas Hub**.

### Suite Installer, Updater & Server Manager (11 Tools)
- **9 Managed Web Apps & Interactive Environments**:
  - **PlayCanvas Engine** (`:51000`) — Core WebGPU & WebGL2 engine library with a local bundle index at `http://localhost:4000/engine` and direct `?use_local_engine` Editor launch link.
  - **PlayCanvas Examples** (`:5555`) — Interactive 3D examples and demos browser.
  - **PlayCanvas Editor** (`:3487`) — Local frontend server opening `https://playcanvas.com/editor?use_local_frontend`, with optional **Scene ID** input.
  - **PlayCanvas React** (`:3015`) — Builds `@playcanvas/react` and `@playcanvas/blocks` via the bundled `pnpm` CLI (`.pnpm/`) and serves the local Vite + React 19 playground (`react-playground/`).
  - **PlayCanvas Web Components** (`:3011`) — Custom HTML elements (`<pc-app>`, `<pc-scene>`, `<pc-entity>`) and examples gallery.
  - **Model Viewer** (`:3012`) — Viewer for glTF, GLB, and PLY (3D Gaussian Splat) assets.
  - **SuperSplat** (`:3013`) — Browser editor for inspecting, editing, optimizing, and publishing 3D Gaussian Splats.
  - **Texture Tool** (`:3014`) — Mipmap/cubemap inspector and texture/environment map reprojection utility.
  - **PCUI** (`:9000`) — Front-end UI component library served via interactive Storybook.
- **2 Integrated CLI Runners**:
  - **create-playcanvas**: GUI form to scaffold Vite + TypeScript projects (`engine`, `react`, `web-components`) with 11 starter templates (`blank`, `model-viewer`, `splat-viewer`, `product-configurator`, `first-person-game`, `third-person-game`, `platformer`, `scene-editor`, `vr`, `ar`, `web-lens`).
  - **SplatTransform**: GUI runner with file picker (`.ply`, `.sog`, `.spz`, `.splat`, `.glb`, `.gltf`, `.ksplat`, `.lcc`) and working-directory selector.
- **GitHub Install & Update Pipeline**:
  - **Install from Repo / Install Missing**: Performs shallow (`--depth 1`) clones (or initializes git in existing directories), installs dependencies, and runs each project's build steps.
  - **Check Updates / Update All**: Compares local `HEAD` against `origin/HEAD`, pulls updates with `git pull --ff-only`, and rebuilds when commits change or build outputs are missing.

### Productivity & Diagnostics
- **Configurable Install Folder**: Change and persist `installRoot` in `config.json` (or override via `PLAYCANVAS_INSTALL_DIR`) directly from the header workspace bar.
- **Live Log Viewer**: Inspect up to 300 buffered stdout/stderr lines per tool inside an in-app modal dialog.
- **Search & Browser Integration**: Filter tools in real time and open running apps in Microsoft Edge (with fallback to the OS default browser).

---

## Requirements

- **Node.js** on `PATH` (`react-playground` targets `>=22.23.2`)
- **Git** on `PATH`
- **Microsoft Edge** (optional, used by **Open in Edge**)
