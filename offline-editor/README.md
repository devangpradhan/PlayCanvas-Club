# PlayCanvas Offline Desktop Game Editor

A standalone, 100% offline desktop visual game editor built on **PlayCanvas Engine** (`v2.25`), **PCUI** (`v6.2`), **Neutralinojs**, and a local **Node.js** backend (`server.mjs`). Design 3D scenes, edit materials and lighting, attach JavaScript gameplay scripts, test live in Play Mode, and export standalone offline **Web** or **Windows Desktop (`.exe`)** games without any internet connection or `playcanvas.com` account.

---

## Features

- **100% Offline Desktop App**: Runs locally via [PlayCanvas-Editor.bat](file:///C:/Preinstall/Game%20Engine/PlayCanvas-Editor/PlayCanvas-Editor.bat) (`neutralino-win_x64.exe --load-dir-res`) or in any browser at `http://127.0.0.1:4100/`.
- **Visual 3D Viewport**: Orbit/fly camera controls, editor grid, click-to-pick selection, **Translate (`W`)**, **Rotate (`E`)**, **Scale (`R`)** gizmos, **World/Local** space toggle, and Focus (`F`).
- **Scene Hierarchy (`PCUI TreeView`)**: Add primitives (`Box`, `Sphere`, `Plane`, `Cone`, `Cylinder`, `Capsule`), `Point Light`, `Directional Light`, `Camera`, or `Empty Entity`; rename, duplicate, delete, and drag-and-drop reparent.
- **Component & Material Inspector**: Edit entity Transform, Render & StandardMaterial (`Diffuse`, `Emissive`, `Metalness`, `Glossiness`, `.png`/`.jpg` textures, `.glb`/`.gltf` models), Light, Camera, Environment/Fog settings, and attached scripts.
- **Built-in Script Editor & Asset Manager**: Import `.glb`/`.gltf` models and `.png`/`.jpg`/`.webp` textures into your project, create/edit `.js` `pc.Script` files with starter templates (`Blank`, `Rotator`, `WASD Movement`), and attach them to entities.
- **In-Editor Play Mode**: Press **Play Game** to test your scene live with keyboard and mouse input.
- **Offline Game Exporter**: Build standalone **Offline Web** (`build/web/`) or **Windows Desktop `.exe`** (`build/desktop-win64/`) bundles with zero external network dependencies.

---

## Quick Start

### Launch Desktop Editor (Windows)

```bat
PlayCanvas-Editor.bat
```

### Or Run in Browser

```bash
node server.mjs
```
Then open `http://127.0.0.1:4100/`.

### Rebuild Editor Bundles (After Editing `src/`)

```bash
npm run build
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `W` / `E` / `R` | Move / Rotate / Scale gizmo |
| `F` | Focus camera on selected entity |
| `Ctrl + S` | Save current scene (`scenes/*.scene.json`) |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo |
| `Delete` | Delete selected entity |

---

## Default Starter Project (`projects/Starter-Game`)

Includes a ready-to-play scene (`scenes/main.scene.json`) with:
- **Player Cube** with `scripts/player-controller.js` (`WASD` / Arrow Keys to move, `Space` to jump)
- **Spinning Gem** with `scripts/rotator.js`
- **Directional Light**, **Ground**, and **Main Camera**
