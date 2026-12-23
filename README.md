# PlayCanvas Club (Local Studio & Suite Hub)

A standalone desktop installer, process manager, and launcher for the open-source PlayCanvas ecosystem. Built with a [Neutralinojs](https://neutralino.js.org/) desktop UI (`app/`) and a local Node.js backend (`server.mjs`), it lets you clone, build, update, run, and inspect all PlayCanvas web apps and CLI tools from one place.

---

## Features

- **Built-in Internal Browser & Window Launcher**: Open local PlayCanvas apps directly inside PlayCanvas-Hub's multi-tab internal browser (with Reload, Pop-out Neutralino WebView2 window, and optional external Edge fallback).
- **Bundled PlayCanvas Offline Editor (`offline-editor/`)**: Includes a complete, 100% offline 3D visual game editor (Scene Hierarchy, Gizmos, Inspector, Built-in JS Script Editor, Live Play Mode, and Web / Windows `.exe` Exporter) pre-wired on port `4100`.
- **One-Click Repo Installer & Builder**: Clone missing PlayCanvas repositories directly from GitHub (`--depth 1`), install dependencies (`npm` / bundled `pnpm`), and run their build pipelines.
- **Update Checker & Updater**: Compare local `HEAD` commits against remote `origin/HEAD` across all 11 tools and fast-forward pull + rebuild when updates are available.
- **Local Server Lifecycle Manager**: Start, stop, or batch-stop local dev/preview servers with automatic port readiness checks, live log inspection, and full child-process tree cleanup on exit.
- **Browser Launch Integration**: Open running apps directly in Microsoft Edge (with fallback to the OS default browser), plus optional Scene ID routing for the PlayCanvas Editor (`?use_local_frontend`).
- **Built-in CLI Runners**:
  - **create-playcanvas**: GUI form to scaffold Vite + TypeScript PlayCanvas projects (`engine`, `react`, or `web-components`) across 11 starter templates.
  - **SplatTransform**: GUI runner with file picker and working-directory selector for converting, transforming, and merging 3D Gaussian Splat files.
- **Configurable Install Root & System Tray**: Switch the target installation directory at any time via the UI (`config.json`) and manage servers from the Windows system tray.

---

## Prerequisites

- **Windows 10/11 (x64)** for `PlayCanvas-Hub.bat` and `playcanvas-hub-win_x64.exe` *(Linux and macOS Neutralino binaries are also present in `app/dist/playcanvas-hub/`)*
- **Node.js** (available on `PATH`; `react-playground` specifies `>=22.23.2`)
- **Git** (available on `PATH` for cloning, checking updates, and pulling)
- **Microsoft Edge** (optional; used by **Open in Edge**, otherwise falls back to the system default browser)

---

## Quick Start

### Launch the Desktop App (Windows)

Double-click or run:

```bat
PlayCanvas-Club.bat
```

The batch script clears any stale listener on `127.0.0.1:4000` and `127.0.0.1:4100` and launches PlayCanvas Club (`app\dist\playcanvas-hub\playcanvas-hub-win_x64.exe`). When the window opens, the frontend automatically checks `http://127.0.0.1:4000/api/products` and spawns `node server.mjs` if the backend is not already running.

### Run the Backend Standalone (Optional)

You can also start the backend HTTP server directly:

```bash
node server.mjs
```

By default, the backend listens on `http://127.0.0.1:4000/`.

---

## Configuration

| Setting | Source | Default |
| --- | --- | --- |
| Install Root | `PLAYCANVAS_INSTALL_DIR` env var or `config.json` (`installRoot`) | `./PlayCanvas` (inside `PlayCanvas-Club`) |
| Backend Port | `PLAYCANVAS_HUB_PORT` env var | `4000` |

Changing the **Install Folder** in the Hub UI saves the path to `config.json` via `POST /api/settings`, stops any running child servers, and refreshes the status of all 11 tools against the new directory.

---

## Managed PlayCanvas Suite (11 Tools)

### Web Apps & Interactive Environments (9)

| ID | Name | Category | Default Port | Repository / Source |
| --- | --- | --- | --- | --- |
| `offline-editor` | PlayCanvas Offline Editor | Offline Visual Game Editor | `4100` | Built-in (`offline-editor/`) |
| `engine` | PlayCanvas Engine | Core Engine (Library) | `51000` | [playcanvas/engine](https://github.com/playcanvas/engine) |
| `examples` | PlayCanvas Examples | Examples Browser | `5555` | [playcanvas/engine](https://github.com/playcanvas/engine) |
| `editor` | PlayCanvas Editor | Visual Editor | `3487` | [playcanvas/editor](https://github.com/playcanvas/editor) |
| `react` | PlayCanvas React | Framework Wrapper | `3015` | [playcanvas/react](https://github.com/playcanvas/react) |
| `web-components` | PlayCanvas Web Components | Framework Wrapper | `3011` | [playcanvas/web-components](https://github.com/playcanvas/web-components) |
| `model-viewer` | Model Viewer | 3D Viewer | `3012` | [playcanvas/model-viewer](https://github.com/playcanvas/model-viewer) |
| `supersplat` | SuperSplat | Gaussian Splatting | `3013` | [playcanvas/supersplat](https://github.com/playcanvas/supersplat) |
| `texture-tool` | Texture Tool | Asset Utility | `3014` | [playcanvas/texture-tool](https://github.com/playcanvas/texture-tool) |
| `pcui` | PCUI | UI Framework (Storybook) | `9000` | [playcanvas/pcui](https://github.com/playcanvas/pcui) |

> **Notes:**
> - **PlayCanvas Engine** also serves an overview page at `http://localhost:4000/engine` listing built bundles in `<installRoot>/build` with a direct link to launch the online PlayCanvas Editor using `?use_local_engine=http://localhost:51000/playcanvas.dbg.js`.
> - **PlayCanvas Editor** runs a local dev bundle on port `3487` and opens `https://playcanvas.com/editor?use_local_frontend` (or `/editor/scene/<sceneId>?use_local_frontend` when a Scene ID is entered).
> - **PlayCanvas React** builds `@playcanvas/react` and `@playcanvas/blocks` in `<installRoot>/react` using the bundled `pnpm` CLI and runs the local `react-playground/` Vite app on port `3015`.

### CLI Tools (2)

| ID | Name | Description | Repository |
| --- | --- | --- | --- |
| `create-playcanvas` | create-playcanvas | Scaffolds Vite + TypeScript projects (`engine`, `react`, `web-components`) with starters such as `blank`, `model-viewer`, `splat-viewer`, `product-configurator`, `first-person-game`, `third-person-game`, `platformer`, `scene-editor`, `vr`, `ar`, and `web-lens`. | [playcanvas/create-playcanvas](https://github.com/playcanvas/create-playcanvas) |
| `splat-transform` | SplatTransform | Converts, filters, transforms, and merges 3D Gaussian Splat files (`ply`, `sog`, `spz`, `splat`, `glb`, `gltf`, `ksplat`, `lcc`). | [playcanvas/splat-transform](https://github.com/playcanvas/splat-transform) |

---

## Directory Structure

```text
PlayCanvas-Hub/
├── PlayCanvas-Hub.bat          # Windows launcher script
├── config.json                 # Persisted installRoot configuration
├── server.mjs                  # Local HTTP API, git installer/updater & process manager
├── assets/                     # App and system tray icons
├── .pnpm/                      # Local pnpm binary used when building PlayCanvas React
├── react-playground/           # Local Vite + React 19 playground for @playcanvas/react
└── app/                        # Neutralinojs desktop application
    ├── neutralino.config.json  # Window, permissions, and build config
    ├── resources/              # Frontend HTML, CSS, Neutralino client, and main.js
    └── dist/playcanvas-hub/    # Built desktop binaries & resources.neu
```

---

## Backend HTTP API (`server.mjs`)

All endpoints are served from `http://127.0.0.1:4000` (or `PLAYCANVAS_HUB_PORT`):

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/engine` | HTML index of built engine bundles and local-engine Editor launch link |
| `GET` | `/api/products` | List all 11 products with install, build, runtime, and update statuses |
| `POST` | `/api/settings` | Update `installRoot` in `config.json` and reset active child servers |
| `GET` | `/api/logs/:id` | Retrieve up to the last 300 log lines and `lastError` for a product |
| `POST` | `/api/start/:id` | Start an app server and wait until its `readyUrl` responds |
| `POST` | `/api/stop/:id` | Stop a running app server process tree |
| `POST` | `/api/stop-all` | Stop all managed child server processes |
| `POST` | `/api/install/:id` | Clone (or initialize git repo) and run install/build steps for a product |
| `POST` | `/api/uninstall/:id` | Stop and delete/uninstall a local tool or build output |
| `POST` | `/api/install-all` | Install and build all missing or unbuilt products |
| `POST` | `/api/check-updates` | Check `git ls-remote origin HEAD` against local `HEAD` for all products |
| `POST` | `/api/update/:id` | Pull `--ff-only` and rebuild if changed (supports `{ "force": true }`) |
| `POST` | `/api/update-all` | Update all installed products with available updates (or `{ "all": true }`) |
| `POST` | `/api/cli/create-playcanvas` | Run `create-playcanvas` (`--help` or project scaffolding) |
| `POST` | `/api/cli/splat-transform` | Run `splat-transform` with arbitrary CLI arguments and working directory |
| `POST` | `/api/open-edge` | Open an `http://` or `https://` URL in Microsoft Edge |
| `POST` | `/api/open-folder` | Open a local directory in Windows Explorer |
| `POST` | `/api/shutdown` | Stop all child servers and shut down the backend |
