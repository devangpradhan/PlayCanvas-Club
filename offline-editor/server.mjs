import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createPlayCanvasPlugin } from './build.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EDITOR_ROOT = __dirname;

function resolvePlayCanvasRoot() {
    const hubConfigPath = path.resolve(EDITOR_ROOT, '..', 'config.json');
    try {
        if (fs.existsSync(hubConfigPath)) {
            const cfg = JSON.parse(fs.readFileSync(hubConfigPath, 'utf8'));
            if (cfg.installRoot) {
                const candidate = path.resolve(path.dirname(hubConfigPath), cfg.installRoot);
                if (fs.existsSync(candidate)) {
                    return candidate;
                }
            }
        }
    } catch {
        // Fallback below
    }
    const insideClub = path.resolve(EDITOR_ROOT, '..', 'PlayCanvas');
    if (fs.existsSync(insideClub)) return insideClub;
    const parentRepo = path.resolve(EDITOR_ROOT, '..', '..');
    if (fs.existsSync(path.join(parentRepo, 'src', 'index.js'))) return parentRepo;
    return insideClub;
}

const PLAYCANVAS_ROOT = resolvePlayCanvasRoot();
const CONFIG_PATH = path.join(EDITOR_ROOT, 'config.json');
const RESOURCES_DIR = path.join(EDITOR_ROOT, 'app', 'resources');
const DEFAULT_PROJECTS_ROOT = path.join(EDITOR_ROOT, 'projects');
const PORT = Number(process.env.PLAYCANVAS_EDITOR_PORT || 4100);

const require = createRequire(import.meta.url);
const esbuild = require(path.join(PLAYCANVAS_ROOT, 'node_modules', 'esbuild'));

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.hdr': 'application/octet-stream',
    '.bin': 'application/octet-stream',
    '.txt': 'text/plain; charset=utf-8',
    '.map': 'application/json; charset=utf-8'
};

function loadConfig() {
    let saved = {};
    try {
        if (fs.existsSync(CONFIG_PATH)) {
            saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
        }
    } catch {
        saved = {};
    }
    return {
        projectsRoot: saved.projectsRoot ? path.resolve(EDITOR_ROOT, saved.projectsRoot) : DEFAULT_PROJECTS_ROOT,
        activeProject: saved.activeProject || 'Starter-Game'
    };
}

function saveConfig(next) {
    fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
}

let config = loadConfig();

function safeJoin(baseDir, relPath) {
    const resolvedBase = path.resolve(baseDir);
    const target = path.resolve(resolvedBase, String(relPath || '').replace(/^[/\\]+/, ''));
    if (target !== resolvedBase && !target.startsWith(`${resolvedBase}${path.sep}`)) {
        throw new Error('Invalid path traversal');
    }
    return target;
}

function ensureStarterProject() {
    fs.mkdirSync(config.projectsRoot, { recursive: true });
    const starterDir = path.join(config.projectsRoot, 'Starter-Game');
    if (fs.existsSync(path.join(starterDir, 'project.json'))) {
        return;
    }
    createProjectFiles(starterDir, 'Starter-Game');
}

function createProjectFiles(projectDir, projectName) {
    fs.mkdirSync(path.join(projectDir, 'scenes'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, 'scripts'), { recursive: true });

    const meta = {
        name: projectName,
        version: '1.0.0',
        mainScene: 'main',
        createdAt: new Date().toISOString()
    };
    fs.writeFileSync(path.join(projectDir, 'project.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

    const defaultScene = {
        version: 1,
        name: 'main',
        settings: {
            ambientColor: [0.24, 0.26, 0.32],
            skyColor: [0.07, 0.09, 0.13],
            fog: 'none',
            fogColor: [0.07, 0.09, 0.13],
            fogDensity: 0.015,
            fogStart: 10,
            fogEnd: 80
        },
        entities: [
            {
                id: 'ent_main_camera',
                name: 'Main Camera',
                enabled: true,
                parentId: null,
                position: [0, 3.2, 8.5],
                rotation: [-16, 0, 0],
                scale: [1, 1, 1],
                components: {
                    camera: {
                        enabled: true,
                        fov: 50,
                        nearClip: 0.1,
                        farClip: 1000,
                        clearColor: [0.07, 0.09, 0.13],
                        isMain: true
                    }
                }
            },
            {
                id: 'ent_sun_light',
                name: 'Directional Light',
                enabled: true,
                parentId: null,
                position: [4, 8, 4],
                rotation: [45, 35, 0],
                scale: [1, 1, 1],
                components: {
                    light: {
                        enabled: true,
                        type: 'directional',
                        color: [1, 0.97, 0.92],
                        intensity: 1.8,
                        range: 20,
                        castShadows: true
                    }
                }
            },
            {
                id: 'ent_ground',
                name: 'Ground',
                enabled: true,
                parentId: null,
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: [16, 1, 16],
                components: {
                    render: {
                        enabled: true,
                        type: 'plane',
                        castShadows: false,
                        receiveShadows: true,
                        material: {
                            diffuse: [0.18, 0.21, 0.26],
                            emissive: [0, 0, 0],
                            metalness: 0.05,
                            gloss: 0.25,
                            opacity: 1
                        }
                    }
                }
            },
            {
                id: 'ent_player',
                name: 'Player Cube',
                enabled: true,
                parentId: null,
                position: [0, 0.5, 0],
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
                components: {
                    render: {
                        enabled: true,
                        type: 'box',
                        castShadows: true,
                        receiveShadows: true,
                        material: {
                            diffuse: [1, 0.42, 0.12],
                            emissive: [0.05, 0.01, 0],
                            metalness: 0.2,
                            gloss: 0.7,
                            opacity: 1
                        }
                    },
                    scripts: [{ file: 'player-controller.js', enabled: true }]
                }
            },
            {
                id: 'ent_gem',
                name: 'Spinning Gem',
                enabled: true,
                parentId: null,
                position: [2.8, 1.1, -1.2],
                rotation: [20, 45, 15],
                scale: [0.75, 0.75, 0.75],
                components: {
                    render: {
                        enabled: true,
                        type: 'cone',
                        castShadows: true,
                        receiveShadows: true,
                        material: {
                            diffuse: [0.2, 0.8, 1],
                            emissive: [0.04, 0.2, 0.28],
                            metalness: 0.5,
                            gloss: 0.85,
                            opacity: 1
                        }
                    },
                    scripts: [{ file: 'rotator.js', enabled: true }]
                }
            }
        ]
    };
    fs.writeFileSync(path.join(projectDir, 'scenes', 'main.scene.json'), `${JSON.stringify(defaultScene, null, 2)}\n`, 'utf8');

    const rotatorScript = `// Offline PlayCanvas Script: Rotator
// Available globals in PlayCanvas Offline Editor runtime: pc
class Rotator extends pc.Script {
    static scriptName = 'rotator';
    speed = 75;
    bobSpeed = 2.5;
    bobHeight = 0.22;
    _baseY = 0;
    _elapsed = 0;

    initialize() {
        this._baseY = this.entity.getLocalPosition().y;
    }

    update(dt) {
        this._elapsed += dt;
        this.entity.rotate(0, this.speed * dt, 0);
        const pos = this.entity.getLocalPosition();
        this.entity.setLocalPosition(pos.x, this._baseY + Math.sin(this._elapsed * this.bobSpeed) * this.bobHeight, pos.z);
    }
}

export default Rotator;
`;

    const playerScript = `// Offline PlayCanvas Script: WASD / Arrow Keys Player Controller
class PlayerController extends pc.Script {
    static scriptName = 'playerController';
    moveSpeed = 5.5;
    jumpSpeed = 6.5;
    gravity = 18;
    _velY = 0;
    _groundY = 0.5;

    initialize() {
        this._groundY = this.entity.getLocalPosition().y;
    }

    update(dt) {
        const kb = this.app.keyboard;
        if (!kb) return;

        let dx = 0;
        let dz = 0;
        if (kb.isPressed(pc.KEY_A) || kb.isPressed(pc.KEY_LEFT)) dx -= 1;
        if (kb.isPressed(pc.KEY_D) || kb.isPressed(pc.KEY_RIGHT)) dx += 1;
        if (kb.isPressed(pc.KEY_W) || kb.isPressed(pc.KEY_UP)) dz -= 1;
        if (kb.isPressed(pc.KEY_S) || kb.isPressed(pc.KEY_DOWN)) dz += 1;

        if (dx !== 0 || dz !== 0) {
            const len = Math.hypot(dx, dz);
            dx /= len;
            dz /= len;
            this.entity.translate(dx * this.moveSpeed * dt, 0, dz * this.moveSpeed * dt);
        }

        const pos = this.entity.getLocalPosition();
        if (kb.wasPressed(pc.KEY_SPACE) && Math.abs(pos.y - this._groundY) < 0.01) {
            this._velY = this.jumpSpeed;
        }

        this._velY -= this.gravity * dt;
        let nextY = pos.y + this._velY * dt;
        if (nextY <= this._groundY) {
            nextY = this._groundY;
            this._velY = 0;
        }
        this.entity.setLocalPosition(pos.x, nextY, pos.z);
    }
}

export default PlayerController;
`;

    fs.writeFileSync(path.join(projectDir, 'scripts', 'rotator.js'), rotatorScript, 'utf8');
    fs.writeFileSync(path.join(projectDir, 'scripts', 'player-controller.js'), playerScript, 'utf8');
}

function getActiveProjectDir() {
    if (path.isAbsolute(config.activeProject)) {
        return config.activeProject;
    }
    return path.join(config.projectsRoot, config.activeProject);
}

function listProjects() {
    fs.mkdirSync(config.projectsRoot, { recursive: true });
    const entries = fs.readdirSync(config.projectsRoot, { withFileTypes: true });
    const list = [];
    for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const dir = path.join(config.projectsRoot, entry.name);
        const metaPath = path.join(dir, 'project.json');
        if (!fs.existsSync(metaPath)) continue;
        try {
            const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
            list.push({ id: entry.name, dir, ...meta });
        } catch {
            list.push({ id: entry.name, dir, name: entry.name, version: '1.0.0', mainScene: 'main' });
        }
    }
    return list;
}

function listFilesRec(dir, baseDir, exts = null) {
    if (!fs.existsSync(dir)) return [];
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...listFilesRec(full, baseDir, exts));
        } else {
            const ext = path.extname(entry.name).toLowerCase();
            if (!exts || exts.includes(ext)) {
                const rel = path.relative(baseDir, full).replace(/\\/g, '/');
                const stat = fs.statSync(full);
                results.push({ name: entry.name, path: rel, ext, size: stat.size });
            }
        }
    }
    return results;
}

function sendJson(res, status, payload) {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end(JSON.stringify(payload));
}

function serveStaticFile(res, filePath) {
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        return false;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*'
    });
    fs.createReadStream(filePath).pipe(res);
    return true;
}

function readJsonBody(req, maxBytes = 64 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxBytes) {
                reject(new Error('Body too large'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            if (!raw.trim()) return resolve({});
            try {
                resolve(JSON.parse(raw));
            } catch {
                reject(new Error('Invalid JSON'));
            }
        });
        req.on('error', reject);
    });
}

function copyDirSync(src, dest) {
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const s = path.join(src, entry.name);
        const d = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            copyDirSync(s, d);
        } else {
            fs.copyFileSync(s, d);
        }
    }
}

async function exportProject(projectDir, { sceneName = 'main', target = 'web' } = {}) {
    const metaPath = path.join(projectDir, 'project.json');
    const meta = fs.existsSync(metaPath)
        ? JSON.parse(fs.readFileSync(metaPath, 'utf8'))
        : { name: path.basename(projectDir), mainScene: sceneName };

    const safeScene = String(sceneName || meta.mainScene || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
    const scenePath = path.join(projectDir, 'scenes', `${safeScene}.scene.json`);
    if (!fs.existsSync(scenePath)) {
        throw new Error(`Scene not found: ${safeScene}.scene.json`);
    }
    const sceneData = JSON.parse(fs.readFileSync(scenePath, 'utf8'));

    const safeProjName = String(meta.name || 'PlayCanvasGame').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-');
    const isDesktop = target === 'win64';
    const buildBase = path.join(projectDir, 'build', isDesktop ? 'desktop-win64' : 'web');
    const webRoot = isDesktop ? path.join(buildBase, 'resources') : buildBase;

    fs.rmSync(buildBase, { recursive: true, force: true });
    fs.mkdirSync(webRoot, { recursive: true });

    // Collect all project scripts so they bundle cleanly offline
    const scriptsDir = path.join(projectDir, 'scripts');
    const scriptFiles = listFilesRec(scriptsDir, scriptsDir, ['.js', '.mjs']);

    const tempEntryDir = path.join(projectDir, '.export-tmp');
    fs.mkdirSync(tempEntryDir, { recursive: true });
    const tempEntryPath = path.join(tempEntryDir, 'export-entry.ts');

    const imports = scriptFiles.map((s, idx) => {
        const abs = path.join(scriptsDir, s.path).replace(/\\/g, '/');
        return `import * as scriptMod_${idx} from ${JSON.stringify(abs)};`;
    }).join('\n');

    const registryLines = scriptFiles.map((s, idx) => {
        return `    ${JSON.stringify(s.path)}: scriptMod_${idx}.default ?? Object.values(scriptMod_${idx})[0],`;
    }).join('\n');

    const runtimePath = path.join(EDITOR_ROOT, 'src', 'runtime', 'game-runtime.ts').replace(/\\/g, '/');
    const entrySource = `import * as pc from 'playcanvas';
(globalThis as any).pc = pc;
import { bootStandaloneGame } from ${JSON.stringify(runtimePath)};
${imports}

const EMBEDDED_SCENE = ${JSON.stringify(sceneData)};
const EMBEDDED_SCRIPTS: Record<string, any> = {
${registryLines}
};

window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    bootStandaloneGame(canvas, EMBEDDED_SCENE, {
        embeddedScripts: EMBEDDED_SCRIPTS,
        assetBaseUrl: './assets/'
    });
});
`;
    fs.writeFileSync(tempEntryPath, entrySource, 'utf8');

    try {
        await esbuild.build({
            entryPoints: [tempEntryPath],
            bundle: true,
            minify: true,
            format: 'iife',
            platform: 'browser',
            target: ['es2022'],
            outfile: path.join(webRoot, 'game.js'),
            plugins: [createPlayCanvasPlugin()],
            logLevel: 'silent'
        });
    } finally {
        fs.rmSync(tempEntryDir, { recursive: true, force: true });
    }

    copyDirSync(path.join(projectDir, 'assets'), path.join(webRoot, 'assets'));

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeProjName}</title>
    <style>
        html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0d1117; }
        #game-canvas { width: 100%; height: 100%; display: block; outline: none; }
    </style>
</head>
<body>
    <canvas id="game-canvas" tabindex="0"></canvas>
    <script src="./game.js"></script>
</body>
</html>
`;
    fs.writeFileSync(path.join(webRoot, 'index.html'), html, 'utf8');

    if (isDesktop) {
        const exeCandidates = [
            path.join(EDITOR_ROOT, 'app', 'neutralino-win_x64.exe'),
            path.join(EDITOR_ROOT, '..', 'app', 'bin', 'neutralino-win_x64.exe')
        ];
        const exeSrc = exeCandidates.find((p) => fs.existsSync(p));
        if (!exeSrc) {
            throw new Error('Desktop runtime binary missing (neutralino-win_x64.exe)');
        }
        const exeName = `${safeProjName}.exe`;
        fs.copyFileSync(exeSrc, path.join(buildBase, exeName));

        const neuConfig = {
            $schema: 'https://raw.githubusercontent.com/neutralinojs/neutralinojs/main/schemas/neutralino.config.schema.json',
            applicationId: `com.playcanvas.game.${safeProjName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app'}`,
            version: meta.version || '1.0.0',
            defaultMode: 'window',
            port: 0,
            documentRoot: '/resources/',
            url: '/',
            enableServer: true,
            enableNativeAPI: false,
            modes: {
                window: {
                    title: safeProjName,
                    width: 1280,
                    height: 720,
                    center: true,
                    resizable: true,
                    exitProcessOnClose: true
                }
            }
        };
        fs.writeFileSync(path.join(buildBase, 'neutralino.config.json'), `${JSON.stringify(neuConfig, null, 2)}\n`, 'utf8');

        const launchBat = `@echo off\r\nstart "" "%~dp0${exeName}" --load-dir-res\r\nexit /b 0\r\n`;
        fs.writeFileSync(path.join(buildBase, `Play-${safeProjName}.bat`), launchBat, 'utf8');

        return {
            ok: true,
            target,
            outputDir: buildBase,
            launcherPath: path.join(buildBase, `Play-${safeProjName}.bat`)
        };
    }

    return {
        ok: true,
        target,
        outputDir: buildBase,
        entryHtml: path.join(buildBase, 'index.html')
    };
}

ensureStarterProject();

const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        });
        res.end();
        return;
    }

    const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    try {
        if (req.method === 'GET' && pathname === '/api/health') {
            return sendJson(res, 200, {
                ok: true,
                port: PORT,
                editorRoot: EDITOR_ROOT,
                projectsRoot: config.projectsRoot,
                activeProject: config.activeProject,
                activeProjectDir: getActiveProjectDir()
            });
        }

        if (req.method === 'GET' && pathname === '/api/projects') {
            return sendJson(res, 200, {
                ok: true,
                projectsRoot: config.projectsRoot,
                activeProject: config.activeProject,
                activeProjectDir: getActiveProjectDir(),
                projects: listProjects()
            });
        }

        if (req.method === 'POST' && pathname === '/api/projects/create') {
            const body = await readJsonBody(req);
            const rawName = String(body.name || '').trim();
            const safeName = rawName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-');
            if (!safeName) return sendJson(res, 400, { ok: false, error: 'Project name is required' });
            const parentDir = body.parentDir ? path.resolve(String(body.parentDir)) : config.projectsRoot;
            const projDir = path.join(parentDir, safeName);
            if (fs.existsSync(path.join(projDir, 'project.json'))) {
                return sendJson(res, 400, { ok: false, error: 'Project already exists at this path' });
            }
            createProjectFiles(projDir, safeName);
            config.activeProject = parentDir === config.projectsRoot ? safeName : projDir;
            saveConfig(config);
            return sendJson(res, 200, { ok: true, projectDir: projDir, activeProject: config.activeProject });
        }

        if (req.method === 'POST' && pathname === '/api/projects/open') {
            const body = await readJsonBody(req);
            const target = String(body.project || body.dir || '').trim();
            if (!target) return sendJson(res, 400, { ok: false, error: 'Project name or directory required' });
            const resolved = path.isAbsolute(target) ? path.resolve(target) : path.join(config.projectsRoot, target);
            if (!fs.existsSync(path.join(resolved, 'project.json'))) {
                return sendJson(res, 400, { ok: false, error: `Not a valid PlayCanvas-Editor project (missing project.json): ${resolved}` });
            }
            config.activeProject = path.isAbsolute(target) ? resolved : target;
            saveConfig(config);
            return sendJson(res, 200, { ok: true, projectDir: resolved, activeProject: config.activeProject });
        }

        if (req.method === 'POST' && pathname === '/api/projects/delete') {
            const body = await readJsonBody(req);
            const target = String(body.project || body.dir || '').trim();
            if (!target) return sendJson(res, 400, { ok: false, error: 'Project name or directory required' });
            const resolved = path.isAbsolute(target) ? path.resolve(target) : safeJoin(config.projectsRoot, target);
            if (resolved === path.resolve(getActiveProjectDir())) {
                return sendJson(res, 400, { ok: false, error: 'Switch to another project before deleting the active project.' });
            }
            if (!fs.existsSync(path.join(resolved, 'project.json'))) {
                return sendJson(res, 400, { ok: false, error: `Not a valid project folder (missing project.json): ${resolved}` });
            }
            fs.rmSync(resolved, { recursive: true, force: true });
            return sendJson(res, 200, { ok: true, deleted: resolved });
        }

        if (req.method === 'GET' && pathname === '/api/project/scenes') {
            const projDir = getActiveProjectDir();
            const scenesDir = path.join(projDir, 'scenes');
            const files = listFilesRec(scenesDir, scenesDir, ['.json'])
                .map((f) => f.name.replace(/\.scene\.json$/i, '').replace(/\.json$/i, ''));
            return sendJson(res, 200, { ok: true, scenes: files });
        }

        if (req.method === 'GET' && pathname === '/api/project/scene') {
            const projDir = getActiveProjectDir();
            const sceneName = String(reqUrl.searchParams.get('name') || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
            const scenePath = safeJoin(path.join(projDir, 'scenes'), `${sceneName}.scene.json`);
            if (!fs.existsSync(scenePath)) {
                return sendJson(res, 404, { ok: false, error: `Scene not found: ${sceneName}` });
            }
            const scene = JSON.parse(fs.readFileSync(scenePath, 'utf8'));
            return sendJson(res, 200, { ok: true, sceneName, scene });
        }

        if (req.method === 'POST' && pathname === '/api/project/scene') {
            const projDir = getActiveProjectDir();
            const body = await readJsonBody(req);
            const sceneName = String(body.name || body.scene?.name || 'main').replace(/[^a-zA-Z0-9_-]/g, '') || 'main';
            const scenePath = safeJoin(path.join(projDir, 'scenes'), `${sceneName}.scene.json`);
            fs.mkdirSync(path.dirname(scenePath), { recursive: true });
            fs.writeFileSync(scenePath, `${JSON.stringify(body.scene, null, 2)}\n`, 'utf8');
            return sendJson(res, 200, { ok: true, sceneName, scenePath });
        }

        if (req.method === 'GET' && pathname === '/api/project/assets') {
            const projDir = getActiveProjectDir();
            const assetsDir = path.join(projDir, 'assets');
            return sendJson(res, 200, { ok: true, assets: listFilesRec(assetsDir, assetsDir) });
        }

        if (req.method === 'POST' && pathname === '/api/project/assets/upload') {
            const projDir = getActiveProjectDir();
            const body = await readJsonBody(req);
            const fileName = path.basename(String(body.fileName || '').trim());
            if (!fileName) return sendJson(res, 400, { ok: false, error: 'fileName is required' });
            const destPath = safeJoin(path.join(projDir, 'assets'), fileName);
            fs.mkdirSync(path.dirname(destPath), { recursive: true });
            const buf = Buffer.from(String(body.base64 || ''), 'base64');
            fs.writeFileSync(destPath, buf);
            return sendJson(res, 200, { ok: true, asset: { name: fileName, path: fileName, size: buf.length } });
        }

        if (req.method === 'POST' && pathname === '/api/project/assets/import-path') {
            const projDir = getActiveProjectDir();
            const body = await readJsonBody(req);
            const srcPath = path.resolve(String(body.sourcePath || ''));
            if (!fs.existsSync(srcPath) || fs.statSync(srcPath).isDirectory()) {
                return sendJson(res, 400, { ok: false, error: `File not found: ${srcPath}` });
            }
            const fileName = path.basename(srcPath);
            const destPath = safeJoin(path.join(projDir, 'assets'), fileName);
            fs.mkdirSync(path.dirname(destPath), { recursive: true });
            fs.copyFileSync(srcPath, destPath);
            return sendJson(res, 200, { ok: true, asset: { name: fileName, path: fileName } });
        }

        if (req.method === 'POST' && pathname === '/api/project/assets/delete') {
            const projDir = getActiveProjectDir();
            const body = await readJsonBody(req);
            const target = safeJoin(path.join(projDir, 'assets'), String(body.path || ''));
            if (fs.existsSync(target)) fs.rmSync(target, { force: true });
            return sendJson(res, 200, { ok: true });
        }

        if (req.method === 'GET' && pathname === '/api/project/scripts') {
            const projDir = getActiveProjectDir();
            const scriptsDir = path.join(projDir, 'scripts');
            return sendJson(res, 200, { ok: true, scripts: listFilesRec(scriptsDir, scriptsDir, ['.js', '.mjs']) });
        }

        if (req.method === 'GET' && pathname === '/api/project/scripts/file') {
            const projDir = getActiveProjectDir();
            const rel = String(reqUrl.searchParams.get('path') || '');
            const target = safeJoin(path.join(projDir, 'scripts'), rel);
            if (!fs.existsSync(target)) return sendJson(res, 404, { ok: false, error: 'Script not found' });
            return sendJson(res, 200, { ok: true, path: rel, content: fs.readFileSync(target, 'utf8') });
        }

        if (req.method === 'POST' && pathname === '/api/project/scripts/file') {
            const projDir = getActiveProjectDir();
            const body = await readJsonBody(req);
            const rel = String(body.path || '').trim().replace(/[<>:"|?*\x00-\x1f]/g, '');
            if (!rel) return sendJson(res, 400, { ok: false, error: 'Script path is required' });
            const finalRel = rel.endsWith('.js') || rel.endsWith('.mjs') ? rel : `${rel}.js`;
            const target = safeJoin(path.join(projDir, 'scripts'), finalRel);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, String(body.content ?? ''), 'utf8');
            return sendJson(res, 200, { ok: true, path: finalRel });
        }

        if (req.method === 'POST' && pathname === '/api/project/scripts/delete') {
            const projDir = getActiveProjectDir();
            const body = await readJsonBody(req);
            const target = safeJoin(path.join(projDir, 'scripts'), String(body.path || ''));
            if (fs.existsSync(target)) fs.rmSync(target, { force: true });
            return sendJson(res, 200, { ok: true });
        }

        if (req.method === 'POST' && pathname === '/api/project/export') {
            const body = await readJsonBody(req);
            const result = await exportProject(getActiveProjectDir(), {
                sceneName: body.sceneName || 'main',
                target: body.target === 'win64' ? 'win64' : 'web'
            });
            return sendJson(res, 200, result);
        }

        if (req.method === 'POST' && pathname === '/api/open-folder') {
            const body = await readJsonBody(req);
            const dir = String(body.dir || getActiveProjectDir()).trim();
            if (!fs.existsSync(dir)) return sendJson(res, 400, { ok: false, error: 'Folder does not exist' });
            if (process.platform === 'win32') {
                const child = spawn('explorer.exe', [path.resolve(dir)], { detached: true, stdio: 'ignore' });
                child.unref();
            }
            return sendJson(res, 200, { ok: true, dir: path.resolve(dir) });
        }

        if (req.method === 'POST' && pathname === '/api/shutdown') {
            sendJson(res, 200, { ok: true });
            setTimeout(() => server.close(() => process.exit(0)), 50);
            return;
        }

        if (req.method === 'GET' && pathname.startsWith('/project-files/')) {
            const rel = pathname.slice('/project-files/'.length);
            const filePath = safeJoin(getActiveProjectDir(), rel);
            if (serveStaticFile(res, filePath)) return;
            return sendJson(res, 404, { error: 'Project file not found' });
        }

        if (req.method === 'GET') {
            const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
            const filePath = safeJoin(RESOURCES_DIR, rel);
            if (serveStaticFile(res, filePath)) return;
        }

        sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
        sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
    server.listen(PORT, '127.0.0.1', () => {
        console.log(`PlayCanvas Offline Editor Backend running at http://127.0.0.1:${PORT}/`);
        console.log(`Active Project: ${getActiveProjectDir()}`);
    });
}
