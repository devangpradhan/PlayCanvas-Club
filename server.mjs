import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HUB_ROOT = __dirname;
const CONFIG_PATH = path.join(HUB_ROOT, 'config.json');
const DEFAULT_INSTALL_ROOT = path.join(HUB_ROOT, 'PlayCanvas');
const PORT = Number(process.env.PLAYCANVAS_HUB_PORT || 4000);
const MAX_LOG_LINES = 300;
const PNPM_BIN = path.join(HUB_ROOT, '.pnpm', 'node_modules', 'pnpm', 'bin', 'pnpm.cjs');
const REACT_PLAYGROUND_DIR = path.join(HUB_ROOT, 'react-playground');
const OFFLINE_EDITOR_DIR = path.join(HUB_ROOT, 'offline-editor');

function loadConfig() {
    let saved = {};
    try {
        if (fs.existsSync(CONFIG_PATH)) {
            saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
        }
    } catch {
        saved = {};
    }
    const installRoot = process.env.PLAYCANVAS_INSTALL_DIR
        ? path.resolve(process.env.PLAYCANVAS_INSTALL_DIR)
        : (saved.installRoot ? path.resolve(HUB_ROOT, saved.installRoot) : DEFAULT_INSTALL_ROOT);
    return { installRoot };
}

function saveConfig(nextConfig) {
    fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(nextConfig, null, 2)}\n`, 'utf8');
}

let appConfig = loadConfig();

function getInstallRoot() {
    return appConfig.installRoot;
}

function npmInstallBuildSteps(dir, extraEnv = {}) {
    return [
        { label: 'npm install', cmd: 'npm', args: ['install'], cwd: dir, env: extraEnv },
        { label: 'npm run build', cmd: 'npm', args: ['run', 'build'], cwd: dir, env: extraEnv }
    ];
}

function getProducts(rootDir = getInstallRoot()) {
    return [
        {
            id: 'editor',
            name: 'PlayCanvas Editor (Official)',
            category: 'Visual Editor (Official UI)',
            kind: 'app',
            description: 'Official PlayCanvas v2.37 visual editor running 100% offline with local hard-disk storage (local-projects/sandbox).',
            dir: path.join(rootDir, 'editor'),
            repoDir: path.join(rootDir, 'editor'),
            repoUrl: 'https://github.com/playcanvas/editor.git',
            repoBranch: 'main',
            ensureDir: path.join(rootDir, 'editor', 'dist'),
            command: 'npm',
            args: ['run', 'dev'],
            port: 3487,
            readyUrl: 'http://127.0.0.1:3487/js/backend/worker.js',
            openUrl: 'http://localhost:3487/editor/scene/1',
            supportsSceneId: true,
            webUrl: 'https://github.com/playcanvas/editor',
            buildCheck: path.join(rootDir, 'editor', 'node_modules', '.bin', 'vite.cmd'),
            updateSteps: () => npmInstallBuildSteps(path.join(rootDir, 'editor'), { npm_config_allow_git: 'all' })
        },
        {
            id: 'offline-editor',
            name: 'PlayCanvas Lite Studio (.EXE Builder)',
            category: 'Lightweight Studio & EXE Exporter',
            kind: 'app',
            builtin: true,
            description: 'Lightweight offline 3D scene editor with built-in JS script editor and standalone Web / Windows .EXE exporter.',
            dir: OFFLINE_EDITOR_DIR,
            repoDir: OFFLINE_EDITOR_DIR,
            repoUrl: 'Built-in Local Studio',
            command: process.execPath,
            args: ['server.mjs'],
            port: 4100,
            readyUrl: 'http://127.0.0.1:4100/api/health',
            openUrl: 'http://127.0.0.1:4100/',
            webUrl: 'http://127.0.0.1:4100/',
            buildCheck: path.join(OFFLINE_EDITOR_DIR, 'app', 'resources', 'dist', 'editor.js'),
            updateSteps: () => [
                { label: 'build offline editor', cmd: process.execPath, args: ['build.mjs'], cwd: OFFLINE_EDITOR_DIR }
            ]
        },
        {
            id: 'engine',
            name: 'PlayCanvas Engine',
            category: 'Core Engine (Library)',
            kind: 'app',
            description: `Core WebGPU & WebGL2 engine library (serves built bundles from ${path.join(rootDir, 'build')} on port 51000).`,
            dir: rootDir,
            repoDir: rootDir,
            repoUrl: 'https://github.com/playcanvas/engine.git',
            repoBranch: 'main',
            command: 'npm',
            args: ['run', 'serve'],
            port: 51000,
            readyUrl: 'http://127.0.0.1:51000/playcanvas.js',
            openUrl: `http://localhost:${PORT}/engine`,
            webUrl: 'https://github.com/playcanvas/engine',
            buildCheck: path.join(rootDir, 'build', 'playcanvas.js'),
            updateSteps: () => [
                ...npmInstallBuildSteps(rootDir),
                { label: 'examples npm install', cmd: 'npm', args: ['install'], cwd: path.join(rootDir, 'examples') }
            ]
        },
        {
            id: 'examples',
            name: 'PlayCanvas Examples',
            category: 'Examples Browser',
            kind: 'app',
            description: 'Interactive 3D examples and demos browser for the PlayCanvas Engine.',
            dir: path.join(rootDir, 'examples'),
            repoDir: rootDir,
            repoUrl: 'https://github.com/playcanvas/engine.git',
            repoBranch: 'main',
            command: 'npm',
            args: ['run', 'dev'],
            port: 5555,
            readyUrl: 'http://127.0.0.1:5555/',
            openUrl: 'http://localhost:5555/',
            webUrl: 'https://github.com/playcanvas/engine',
            buildCheck: path.join(rootDir, 'examples', 'node_modules'),
            updateSteps: () => [
                ...npmInstallBuildSteps(rootDir),
                { label: 'examples npm install', cmd: 'npm', args: ['install'], cwd: path.join(rootDir, 'examples') }
            ]
        },
        {
            id: 'react',
            name: 'PlayCanvas React',
            category: 'Framework Wrapper',
            kind: 'app',
            description: 'React wrapper (@playcanvas/react & @playcanvas/blocks) running with a local live playground.',
            dir: REACT_PLAYGROUND_DIR,
            repoDir: path.join(rootDir, 'react'),
            repoUrl: 'https://github.com/playcanvas/react.git',
            repoBranch: 'main',
            command: 'npm',
            args: ['exec', '--', 'vite', '--host', '127.0.0.1', '--port', '3015', '--strictPort'],
            port: 3015,
            readyUrl: 'http://127.0.0.1:3015/',
            openUrl: 'http://127.0.0.1:3015/',
            webUrl: 'https://github.com/playcanvas/react',
            buildCheck: path.join(rootDir, 'react', 'packages', 'lib', 'dist', 'index.js'),
            updateSteps: () => {
                const reactRepo = path.join(rootDir, 'react');
                const steps = [
                    { label: 'pnpm install', cmd: process.execPath, args: [PNPM_BIN, 'install'], cwd: reactRepo },
                    { label: 'pnpm build:lib', cmd: process.execPath, args: [PNPM_BIN, 'run', 'build:lib'], cwd: reactRepo },
                    { label: 'build blocks', cmd: process.execPath, args: [PNPM_BIN, '--filter', '@playcanvas/blocks', 'exec', 'tsc'], cwd: reactRepo },
                    { label: 'alias blocks', cmd: process.execPath, args: [PNPM_BIN, '--filter', '@playcanvas/blocks', 'exec', 'tsc-alias'], cwd: reactRepo },
                    {
                        label: 'copy blocks css',
                        run: () => {
                            const srcCss = path.join(reactRepo, 'packages', 'blocks', 'src', 'index.css');
                            const destCss = path.join(reactRepo, 'packages', 'blocks', 'dist', 'index.css');
                            if (fs.existsSync(srcCss)) {
                                fs.mkdirSync(path.dirname(destCss), { recursive: true });
                                fs.copyFileSync(srcCss, destCss);
                            }
                        }
                    }
                ];
                if (fs.existsSync(REACT_PLAYGROUND_DIR)) {
                    steps.push({ label: 'react-playground npm install', cmd: 'npm', args: ['install'], cwd: REACT_PLAYGROUND_DIR });
                }
                return steps;
            }
        },
        {
            id: 'web-components',
            name: 'PlayCanvas Web Components',
            category: 'Framework Wrapper',
            kind: 'app',
            description: 'Declarative custom HTML elements (<pc-app>, <pc-scene>, <pc-entity>) & examples gallery.',
            dir: path.join(rootDir, 'web-components'),
            repoDir: path.join(rootDir, 'web-components'),
            repoUrl: 'https://github.com/playcanvas/web-components.git',
            repoBranch: 'main',
            command: 'npm',
            args: ['run', 'serve', '--', '-l', '3011'],
            port: 3011,
            readyUrl: 'http://127.0.0.1:3011/examples/',
            openUrl: 'http://localhost:3011/examples/',
            webUrl: 'https://github.com/playcanvas/web-components',
            buildCheck: path.join(rootDir, 'web-components', 'dist', 'pwc.mjs'),
            updateSteps: () => npmInstallBuildSteps(path.join(rootDir, 'web-components'))
        },
        {
            id: 'model-viewer',
            name: 'Model Viewer',
            category: '3D Viewer',
            kind: 'app',
            description: 'Open source viewer for glTF, GLB, and PLY (3D Gaussian Splats) assets.',
            dir: path.join(rootDir, 'model-viewer'),
            repoDir: path.join(rootDir, 'model-viewer'),
            repoUrl: 'https://github.com/playcanvas/model-viewer.git',
            repoBranch: 'main',
            command: 'npm',
            args: ['run', 'serve', '--', '-l', '3012'],
            port: 3012,
            readyUrl: 'http://127.0.0.1:3012/',
            openUrl: 'http://localhost:3012/',
            webUrl: 'https://github.com/playcanvas/model-viewer',
            buildCheck: path.join(rootDir, 'model-viewer', 'dist', 'index.html'),
            updateSteps: () => npmInstallBuildSteps(path.join(rootDir, 'model-viewer'))
        },
        {
            id: 'supersplat',
            name: 'SuperSplat',
            category: 'Gaussian Splatting',
            kind: 'app',
            description: 'Open source browser editor for inspecting, editing, optimizing, and publishing 3D Gaussian Splats.',
            dir: path.join(rootDir, 'supersplat'),
            repoDir: path.join(rootDir, 'supersplat'),
            repoUrl: 'https://github.com/playcanvas/supersplat.git',
            repoBranch: 'main',
            command: 'npm',
            args: ['run', 'serve', '--', '-l', '3013'],
            port: 3013,
            readyUrl: 'http://127.0.0.1:3013/',
            openUrl: 'http://localhost:3013/',
            webUrl: 'https://github.com/playcanvas/supersplat',
            buildCheck: path.join(rootDir, 'supersplat', 'dist', 'index.html'),
            updateSteps: () => npmInstallBuildSteps(path.join(rootDir, 'supersplat'))
        },
        {
            id: 'texture-tool',
            name: 'Texture Tool',
            category: 'Asset Utility',
            kind: 'app',
            description: 'Utility for inspecting mipmaps/cubemaps and reprojecting textures and environment maps.',
            dir: path.join(rootDir, 'texture-tool'),
            repoDir: path.join(rootDir, 'texture-tool'),
            repoUrl: 'https://github.com/playcanvas/texture-tool.git',
            repoBranch: 'main',
            command: 'npm',
            args: ['run', 'serve', '--', '-l', '3014'],
            port: 3014,
            readyUrl: 'http://127.0.0.1:3014/',
            openUrl: 'http://localhost:3014/',
            webUrl: 'https://github.com/playcanvas/texture-tool',
            buildCheck: path.join(rootDir, 'texture-tool', 'dist', 'index.html'),
            updateSteps: () => npmInstallBuildSteps(path.join(rootDir, 'texture-tool'))
        },
        {
            id: 'pcui',
            name: 'PCUI',
            category: 'UI Framework',
            kind: 'app',
            description: 'Front-end component library used by PlayCanvas tools, served via interactive Storybook.',
            dir: path.join(rootDir, 'pcui'),
            repoDir: path.join(rootDir, 'pcui'),
            repoUrl: 'https://github.com/playcanvas/pcui.git',
            repoBranch: 'main',
            command: 'npm',
            args: ['run', 'storybook', '--', '--no-open'],
            port: 9000,
            readyUrl: 'http://127.0.0.1:9000/',
            openUrl: 'http://localhost:9000/',
            webUrl: 'https://github.com/playcanvas/pcui',
            buildCheck: path.join(rootDir, 'pcui', 'dist', 'module', 'src', 'index.mjs'),
            updateSteps: () => npmInstallBuildSteps(path.join(rootDir, 'pcui'))
        },
        {
            id: 'create-playcanvas',
            name: 'create-playcanvas',
            category: 'CLI Tool',
            kind: 'cli',
            description: 'CLI that scaffolds Vite + TypeScript PlayCanvas projects (engine, react, or web-components).',
            dir: path.join(rootDir, 'create-playcanvas'),
            repoDir: path.join(rootDir, 'create-playcanvas'),
            repoUrl: 'https://github.com/playcanvas/create-playcanvas.git',
            repoBranch: 'main',
            bin: path.join(rootDir, 'create-playcanvas', 'dist', 'index.mjs'),
            webUrl: 'https://github.com/playcanvas/create-playcanvas',
            buildCheck: path.join(rootDir, 'create-playcanvas', 'dist', 'index.mjs'),
            updateSteps: () => npmInstallBuildSteps(path.join(rootDir, 'create-playcanvas'), { npm_config_allow_git: 'all' })
        },
        {
            id: 'splat-transform',
            name: 'SplatTransform',
            category: 'CLI Tool',
            kind: 'cli',
            description: 'CLI tool and library for converting, transforming, and merging 3D Gaussian Splat files.',
            dir: path.join(rootDir, 'splat-transform'),
            repoDir: path.join(rootDir, 'splat-transform'),
            repoUrl: 'https://github.com/playcanvas/splat-transform.git',
            repoBranch: 'main',
            bin: path.join(rootDir, 'splat-transform', 'bin', 'cli.mjs'),
            webUrl: 'https://github.com/playcanvas/splat-transform',
            buildCheck: path.join(rootDir, 'splat-transform', 'dist', 'index.mjs'),
            updateSteps: () => npmInstallBuildSteps(path.join(rootDir, 'splat-transform'))
        }
    ];
}

function getProductById(id) {
    return getProducts().find((p) => p.id === id) || null;
}

const runtimeState = new Map();

function getState(id) {
    if (!runtimeState.has(id)) {
        runtimeState.set(id, {
            proc: null,
            starting: false,
            installing: false,
            updating: false,
            logs: [],
            lastError: null,
            startedAt: null,
            actualPort: null,
            updateInfo: null
        });
    }
    return runtimeState.get(id);
}

function appendLog(id, chunk) {
    const state = getState(id);
    const clean = String(chunk).replace(/\x1b\[[0-9;]*m/g, '');
    const lines = clean.replace(/\r\n/g, '\n').split('\n');
    for (const line of lines) {
        if (!line) continue;
        const localMatch = line.match(/Local:\s+https?:\/\/localhost:(\d+)/i);
        if (localMatch) {
            state.actualPort = Number(localMatch[1]);
        }
        state.logs.push(line);
        if (state.logs.length > MAX_LOG_LINES) {
            state.logs.shift();
        }
    }
}

function getEffectiveUrls(product) {
    const state = getState(product.id);
    const port = state.actualPort || product.port;
    if (!state.actualPort || state.actualPort === product.port) {
        return { port, readyUrl: product.readyUrl, openUrl: product.openUrl };
    }
    const portRegex = new RegExp(`:${product.port}\\b`);
    return {
        port,
        readyUrl: product.readyUrl.replace(portRegex, `:${port}`),
        openUrl: product.openUrl.startsWith('http://localhost:')
            ? product.openUrl.replace(portRegex, `:${port}`)
            : product.openUrl
    };
}

function probeUrl(url, timeoutMs = 900) {
    return new Promise((resolve) => {
        const req = http.get(url, (res) => {
            res.resume();
            resolve(res.statusCode >= 200 && res.statusCode < 400);
        });
        req.on('error', () => resolve(false));
        req.setTimeout(timeoutMs, () => {
            req.destroy();
            resolve(false);
        });
    });
}

function killProcessTree(pid) {
    if (!pid) return;
    try {
        if (process.platform === 'win32') {
            execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
            process.kill(-pid, 'SIGKILL');
        }
    } catch {
        // Ignore if process already exited
    }
}

function spawnProduct(product) {
    const state = getState(product.id);
    if (state.proc && !state.proc.killed) {
        return state.proc;
    }

    if (product.ensureDir) {
        fs.mkdirSync(product.ensureDir, { recursive: true });
    }

    state.logs = [];
    state.lastError = null;
    state.actualPort = null;
    state.starting = true;
    state.startedAt = Date.now();

    const isWin = process.platform === 'win32';
    const useDirect = product.command === process.execPath;
    const cmd = (isWin && !useDirect) ? 'cmd.exe' : product.command;
    const args = (isWin && !useDirect) ? ['/d', '/s', '/c', product.command, ...product.args] : product.args;

    const proc = spawn(cmd, args, {
        cwd: product.dir,
        env: { ...process.env, FORCE_COLOR: '0', BROWSER: 'none' },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true
    });

    state.proc = proc;
    appendLog(product.id, `[hub] Started ${product.command} ${product.args.join(' ')} in ${product.dir}`);

    proc.stdout.on('data', (d) => appendLog(product.id, d));
    proc.stderr.on('data', (d) => appendLog(product.id, d));
    proc.on('error', (err) => {
        state.lastError = err.message;
        appendLog(product.id, `[hub] Process error: ${err.message}`);
    });
    proc.on('exit', (code, signal) => {
        appendLog(product.id, `[hub] Process exited (code=${code}, signal=${signal})`);
        state.proc = null;
        state.starting = false;
        state.actualPort = null;
        if (code && code !== 0) {
            state.lastError = `Exited with code ${code}`;
        }
    });

    return proc;
}

async function waitUntilReady(product, timeoutMs = 90000) {
    const state = getState(product.id);
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
        const effective = getEffectiveUrls(product);
        if (await probeUrl(effective.readyUrl, 800)) {
            state.starting = false;
            return { ok: true, ...effective };
        }
        if (!state.proc) {
            state.starting = false;
            return { ok: false, error: state.lastError || 'Server process exited before becoming ready' };
        }
        await new Promise((r) => setTimeout(r, 600));
    }

    state.starting = false;
    return { ok: false, error: `Timed out waiting for ${getEffectiveUrls(product).readyUrl}` };
}

function splitCliArgs(input) {
    const args = [];
    let current = '';
    let quote = null;
    for (let i = 0; i < input.length; i++) {
        const ch = input[i];
        if (quote) {
            if (ch === quote) {
                quote = null;
            } else {
                current += ch;
            }
        } else if (ch === '"' || ch === "'") {
            quote = ch;
        } else if (/\s/.test(ch)) {
            if (current.length > 0) {
                args.push(current);
                current = '';
            }
        } else {
            current += ch;
        }
    }
    if (current.length > 0) {
        args.push(current);
    }
    return args;
}

function runNodeCli(scriptPath, args, cwd, timeoutMs = 45000) {
    return new Promise((resolve) => {
        const proc = spawn(process.execPath, [scriptPath, ...args], {
            cwd,
            env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true
        });
        let stdout = '';
        let stderr = '';
        let finished = false;

        const timer = setTimeout(() => {
            if (!finished) {
                finished = true;
                killProcessTree(proc.pid);
                resolve({ exitCode: 124, stdout, stderr: `${stderr}\n[hub] Command timed out after ${timeoutMs / 1000}s` });
            }
        }, timeoutMs);

        proc.stdout.on('data', (d) => { stdout += String(d); });
        proc.stderr.on('data', (d) => { stderr += String(d); });
        proc.on('error', (err) => {
            if (!finished) {
                finished = true;
                clearTimeout(timer);
                resolve({ exitCode: 1, stdout, stderr: `${stderr}\n${err.message}` });
            }
        });
        proc.on('exit', (code) => {
            if (!finished) {
                finished = true;
                clearTimeout(timer);
                resolve({ exitCode: code ?? 0, stdout, stderr });
            }
        });
    });
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let raw = '';
        req.on('data', (chunk) => {
            raw += chunk;
            if (raw.length > 1024 * 1024) {
                reject(new Error('Request body too large'));
                req.destroy();
            }
        });
        req.on('end', () => {
            if (!raw.trim()) return resolve({});
            try {
                resolve(JSON.parse(raw));
            } catch {
                reject(new Error('Invalid JSON body'));
            }
        });
        req.on('error', reject);
    });
}

function findEdgeExecutable() {
    if (process.platform !== 'win32') return null;
    const candidates = [
        process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        process.env.LocalAppData && path.join(process.env.LocalAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    ].filter(Boolean);
    return candidates.find((p) => fs.existsSync(p)) || 'msedge';
}

function openInEdge(targetUrl) {
    let parsed;
    try {
        parsed = new URL(targetUrl);
    } catch {
        return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
    }
    const safeUrl = parsed.toString();
    if (process.platform === 'win32') {
        const edge = findEdgeExecutable();
        const child = spawn(edge, [safeUrl], {
            detached: true,
            stdio: 'ignore',
            windowsHide: false
        });
        child.unref();
        return true;
    }
    return false;
}

function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end(body);
}

function execAsync(cmd, args, { cwd, env = {}, timeoutMs = 300000, logId = null } = {}) {
    return new Promise((resolve) => {
        const isWin = process.platform === 'win32';
        const needsShell = isWin && cmd === 'npm';
        const finalCmd = needsShell ? 'cmd.exe' : cmd;
        const finalArgs = needsShell ? ['/d', '/s', '/c', cmd, ...args] : args;

        const proc = spawn(finalCmd, finalArgs, {
            cwd,
            env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', ...env },
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true
        });

        let stdout = '';
        let stderr = '';
        let finished = false;

        const timer = setTimeout(() => {
            if (!finished) {
                finished = true;
                killProcessTree(proc.pid);
                resolve({ exitCode: 124, stdout, stderr: `${stderr}\n[hub] Timed out after ${timeoutMs / 1000}s` });
            }
        }, timeoutMs);

        proc.stdout.on('data', (d) => {
            stdout += String(d);
            if (logId) appendLog(logId, d);
        });
        proc.stderr.on('data', (d) => {
            stderr += String(d);
            if (logId) appendLog(logId, d);
        });
        proc.on('error', (err) => {
            if (!finished) {
                finished = true;
                clearTimeout(timer);
                resolve({ exitCode: 1, stdout, stderr: `${stderr}\n${err.message}` });
            }
        });
        proc.on('exit', (code) => {
            if (!finished) {
                finished = true;
                clearTimeout(timer);
                resolve({ exitCode: code ?? 0, stdout, stderr });
            }
        });
    });
}

function isRepoInstalled(product) {
    if (product.builtin) {
        return fs.existsSync(product.dir);
    }
    return fs.existsSync(path.join(product.repoDir, '.git'));
}

function isLocalFolderReady(product) {
    return fs.existsSync(path.join(product.dir, 'package.json')) &&
        (!product.buildCheck || fs.existsSync(product.buildCheck));
}

async function cloneRepoIfNeeded(product) {
    if (product.builtin) {
        return { ok: true, cloned: false };
    }
    const repoDir = product.repoDir;
    if (fs.existsSync(path.join(repoDir, '.git'))) {
        return { ok: true, cloned: false };
    }

    fs.mkdirSync(path.dirname(repoDir), { recursive: true });
    const dirExists = fs.existsSync(repoDir);
    const dirEntries = dirExists ? fs.readdirSync(repoDir) : [];

    if (!dirExists || dirEntries.length === 0) {
        appendLog(product.id, `[installer] Cloning ${product.repoUrl} into ${repoDir}...`);
        const cloneRes = await execAsync('git', ['clone', '--depth', '1', product.repoUrl, repoDir], {
            cwd: path.dirname(repoDir),
            timeoutMs: 300000,
            logId: product.id
        });
        if (cloneRes.exitCode !== 0) {
            return { ok: false, error: (cloneRes.stderr || cloneRes.stdout || 'git clone failed').trim() };
        }
        return { ok: true, cloned: true };
    }

    // Non-empty directory (e.g. engine root already holds sibling cloned repos)
    appendLog(product.id, `[installer] Initializing git repo in ${repoDir} from ${product.repoUrl}...`);
    const initRes = await execAsync('git', ['init'], { cwd: repoDir, timeoutMs: 15000, logId: product.id });
    if (initRes.exitCode !== 0) {
        return { ok: false, error: (initRes.stderr || 'git init failed').trim() };
    }
    await execAsync('git', ['remote', 'add', 'origin', product.repoUrl], { cwd: repoDir, timeoutMs: 15000, logId: product.id });
    const fetchRes = await execAsync('git', ['fetch', '--depth', '1', 'origin', product.repoBranch || 'main'], {
        cwd: repoDir,
        timeoutMs: 300000,
        logId: product.id
    });
    if (fetchRes.exitCode !== 0) {
        return { ok: false, error: (fetchRes.stderr || fetchRes.stdout || 'git fetch failed').trim() };
    }
    const checkoutRes = await execAsync('git', ['checkout', '-f', '-B', product.repoBranch || 'main', 'FETCH_HEAD'], {
        cwd: repoDir,
        timeoutMs: 120000,
        logId: product.id
    });
    if (checkoutRes.exitCode !== 0) {
        return { ok: false, error: (checkoutRes.stderr || checkoutRes.stdout || 'git checkout failed').trim() };
    }
    return { ok: true, cloned: true };
}

async function runBuildSteps(product) {
    if (product.ensureDir) {
        fs.mkdirSync(product.ensureDir, { recursive: true });
    }
    const steps = product.updateSteps ? product.updateSteps() : [];
    for (const step of steps) {
        appendLog(product.id, `[hub] Running ${step.label}...`);
        if (step.run) {
            step.run();
        } else {
            const stepRes = await execAsync(step.cmd, step.args, {
                cwd: step.cwd,
                env: step.env || {},
                timeoutMs: 420000,
                logId: product.id
            });
            if (stepRes.exitCode !== 0) {
                return { ok: false, error: `${step.label} failed with exit code ${stepRes.exitCode}` };
            }
        }
    }
    return { ok: true };
}

async function installProduct(product) {
    const state = getState(product.id);
    if (state.installing || state.updating) {
        return { ok: false, id: product.id, error: 'Install or update already in progress' };
    }

    state.installing = true;
    state.logs = [];
    state.lastError = null;

    try {
        if (state.proc) {
            appendLog(product.id, `[installer] Stopping ${product.name} before installing...`);
            killProcessTree(state.proc.pid);
            state.proc = null;
            state.starting = false;
            state.actualPort = null;
        }

        const cloneRes = await cloneRepoIfNeeded(product);
        if (!cloneRes.ok) {
            state.lastError = cloneRes.error;
            return { ok: false, id: product.id, error: cloneRes.error, logs: state.logs.slice(-80) };
        }

        const buildRes = await runBuildSteps(product);
        if (!buildRes.ok) {
            state.lastError = buildRes.error;
            return { ok: false, id: product.id, error: buildRes.error, logs: state.logs.slice(-80) };
        }

        const shaRes = await execAsync('git', ['-C', product.repoDir, 'rev-parse', 'HEAD'], {
            cwd: product.repoDir,
            timeoutMs: 10000
        });
        const sha = shaRes.stdout.trim() || null;
        state.updateInfo = {
            localSha: sha,
            remoteSha: sha,
            updateAvailable: false,
            notInstalled: false,
            checkedAt: Date.now(),
            error: null
        };
        appendLog(product.id, `[installer] ${product.name} installed and built (${sha?.slice(0, 7) || 'ready'}).`);
        return { ok: true, id: product.id, cloned: cloneRes.cloned, afterSha: sha, logs: state.logs.slice(-80) };
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        state.lastError = msg;
        appendLog(product.id, `[installer] Install error: ${msg}`);
        return { ok: false, id: product.id, error: msg, logs: state.logs.slice(-80) };
    } finally {
        state.installing = false;
    }
}

async function checkRepoUpdate(product) {
    const state = getState(product.id);
    if (product.builtin) {
        state.updateInfo = {
            localSha: 'local',
            remoteSha: 'local',
            updateAvailable: false,
            notInstalled: false,
            builtin: true,
            checkedAt: Date.now(),
            error: null
        };
        return state.updateInfo;
    }
    const repoDir = product.repoDir || product.dir;
    if (!fs.existsSync(path.join(repoDir, '.git'))) {
        state.updateInfo = {
            localSha: null,
            remoteSha: null,
            updateAvailable: false,
            notInstalled: true,
            checkedAt: Date.now(),
            error: null
        };
        return state.updateInfo;
    }

    const [localRes, remoteRes] = await Promise.all([
        execAsync('git', ['-C', repoDir, 'rev-parse', 'HEAD'], { cwd: repoDir, timeoutMs: 10000 }),
        execAsync('git', ['-C', repoDir, 'ls-remote', 'origin', 'HEAD'], { cwd: repoDir, timeoutMs: 15000 })
    ]);

    if (localRes.exitCode !== 0 || remoteRes.exitCode !== 0) {
        state.updateInfo = {
            localSha: localRes.stdout.trim() || null,
            remoteSha: null,
            updateAvailable: false,
            notInstalled: false,
            checkedAt: Date.now(),
            error: (remoteRes.stderr || localRes.stderr || 'Failed to check remote').trim()
        };
        return state.updateInfo;
    }

    const localSha = localRes.stdout.trim();
    const remoteSha = (remoteRes.stdout.trim().split(/\s+/)[0]) || null;
    state.updateInfo = {
        localSha,
        remoteSha,
        updateAvailable: Boolean(localSha && remoteSha && localSha !== remoteSha),
        notInstalled: false,
        checkedAt: Date.now(),
        error: null
    };
    return state.updateInfo;
}

async function updateProduct(product, { force = false } = {}) {
    if (product.builtin) {
        return installProduct(product);
    }
    if (!isRepoInstalled(product)) {
        return installProduct(product);
    }

    const state = getState(product.id);
    if (state.updating || state.installing) {
        return { ok: false, id: product.id, error: 'Install or update already in progress' };
    }

    const repoDir = product.repoDir || product.dir;
    state.updating = true;
    state.logs = [];
    state.lastError = null;

    try {
        if (state.proc) {
            appendLog(product.id, `[hub] Stopping ${product.name} before updating...`);
            killProcessTree(state.proc.pid);
            state.proc = null;
            state.starting = false;
            state.actualPort = null;
        }

        const beforeRes = await execAsync('git', ['-C', repoDir, 'rev-parse', 'HEAD'], { cwd: repoDir, timeoutMs: 10000 });
        const beforeSha = beforeRes.stdout.trim() || null;

        appendLog(product.id, `[hub] Pulling latest changes in ${repoDir}...`);
        const pullRes = await execAsync('git', ['-C', repoDir, 'pull', '--ff-only'], {
            cwd: repoDir,
            timeoutMs: 90000,
            logId: product.id
        });
        if (pullRes.exitCode !== 0) {
            const msg = (pullRes.stderr || pullRes.stdout || 'git pull failed').trim();
            state.lastError = msg;
            return { ok: false, id: product.id, error: msg, logs: state.logs.slice(-80) };
        }

        const afterRes = await execAsync('git', ['-C', repoDir, 'rev-parse', 'HEAD'], { cwd: repoDir, timeoutMs: 10000 });
        const afterSha = afterRes.stdout.trim() || beforeSha;
        const codeChanged = Boolean(beforeSha && afterSha && beforeSha !== afterSha);
        const built = product.buildCheck ? fs.existsSync(product.buildCheck) : true;

        if (codeChanged || !built || force) {
            const buildRes = await runBuildSteps(product);
            if (!buildRes.ok) {
                state.lastError = buildRes.error;
                return { ok: false, id: product.id, error: buildRes.error, logs: state.logs.slice(-80) };
            }
            appendLog(product.id, `[hub] Update complete (${afterSha?.slice(0, 7) || 'done'})`);
        } else {
            appendLog(product.id, `[hub] Already up to date (${afterSha?.slice(0, 7) || 'head'})`);
        }

        state.updateInfo = {
            localSha: afterSha,
            remoteSha: afterSha,
            updateAvailable: false,
            notInstalled: false,
            checkedAt: Date.now(),
            error: null
        };

        return {
            ok: true,
            id: product.id,
            updated: codeChanged,
            rebuilt: codeChanged || !built || force,
            beforeSha,
            afterSha,
            logs: state.logs.slice(-80)
        };
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        state.lastError = msg;
        appendLog(product.id, `[hub] Update error: ${msg}`);
        return { ok: false, id: product.id, error: msg, logs: state.logs.slice(-80) };
    } finally {
        state.updating = false;
    }
}

async function uninstallProduct(product) {
    if (product.builtin) {
        return { ok: false, id: product.id, error: 'Built-in Offline Editor cannot be deleted.' };
    }
    const state = getState(product.id);
    if (state.installing || state.updating) {
        return { ok: false, id: product.id, error: 'Install or update in progress. Try again once finished.' };
    }
    if (state.proc) {
        killProcessTree(state.proc.pid);
        state.proc = null;
        state.starting = false;
        state.actualPort = null;
    }

    const rootDir = path.resolve(getInstallRoot());
    const removed = [];

    if (product.id === 'engine') {
        const buildDir = path.join(rootDir, 'build');
        if (fs.existsSync(buildDir)) {
            fs.rmSync(buildDir, { recursive: true, force: true });
            removed.push(buildDir);
        }
    } else if (product.id === 'examples') {
        for (const sub of ['node_modules', 'dist']) {
            const p = path.join(rootDir, 'examples', sub);
            if (fs.existsSync(p)) {
                fs.rmSync(p, { recursive: true, force: true });
                removed.push(p);
            }
        }
    } else {
        const targetDir = path.resolve(product.repoDir || product.dir);
        if (targetDir === rootDir || targetDir === path.resolve(HUB_ROOT)) {
            return { ok: false, id: product.id, error: 'Refusing to delete protected root directory.' };
        }
        if (fs.existsSync(targetDir)) {
            fs.rmSync(targetDir, { recursive: true, force: true });
            removed.push(targetDir);
        }
    }

    state.updateInfo = null;
    state.lastError = null;
    appendLog(product.id, `[club] Deleted / uninstalled (${removed.join(', ') || 'nothing on disk'}).`);
    return { ok: true, id: product.id, removed };
}

async function getProductStatuses() {
    const products = getProducts();
    return Promise.all(products.map(async (p) => {
        const installed = (isRepoInstalled(p) || isLocalFolderReady(p)) && fs.existsSync(p.dir);
        const built = installed && (p.buildCheck ? fs.existsSync(p.buildCheck) : true);
        const state = getState(p.id);
        const busy = state.installing || state.updating;

        if (p.kind === 'cli') {
            let status = 'ready';
            if (state.installing) status = 'installing';
            else if (state.updating) status = 'updating';
            else if (!installed) status = 'not_installed';
            else if (!built) status = 'not_built';

            return {
                id: p.id,
                name: p.name,
                category: p.category,
                kind: p.kind,
                description: p.description,
                dir: p.dir,
                repoDir: p.repoDir,
                repoUrl: p.repoUrl,
                installed,
                built,
                installing: state.installing,
                updating: state.updating,
                updateInfo: state.updateInfo,
                lastError: state.lastError,
                status
            };
        }

        const effective = getEffectiveUrls(p);
        const listening = built ? await probeUrl(effective.readyUrl, 500) : false;
        let status = 'stopped';
        if (state.installing) status = 'installing';
        else if (state.updating) status = 'updating';
        else if (!installed) status = 'not_installed';
        else if (!built) status = 'not_built';
        else if (listening) {
            status = 'running';
            state.starting = false;
        } else if (state.starting || state.proc || busy) {
            status = 'starting';
        }

        return {
            id: p.id,
            name: p.name,
            category: p.category,
            kind: p.kind,
            description: p.description,
            dir: p.dir,
            repoDir: p.repoDir,
            port: effective.port,
            openUrl: effective.openUrl,
            supportsSceneId: Boolean(p.supportsSceneId),
            repoUrl: p.repoUrl,
            installed,
            built,
            builtin: Boolean(p.builtin),
            canEmbed: !p.openUrl.startsWith('https://'),
            managed: Boolean(state.proc),
            installing: state.installing,
            updating: state.updating,
            updateInfo: state.updateInfo,
            status,
            lastError: state.lastError,
            logs: state.logs.slice(-40)
        };
    }));
}

function cleanupAllChildren() {
    for (const p of getProducts()) {
        const state = getState(p.id);
        if (state.proc) {
            killProcessTree(state.proc.pid);
            state.proc = null;
            state.starting = false;
            state.actualPort = null;
        }
    }
}

const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        });
        res.end();
        return;
    }

    const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    const pathname = reqUrl.pathname;

    try {
        if (req.method === 'GET' && pathname === '/engine') {
            const buildDir = path.join(getInstallRoot(), 'build');
            const files = fs.existsSync(buildDir)
                ? fs.readdirSync(buildDir).filter((f) => f.endsWith('.js') || f.endsWith('.d.ts'))
                : [];
            const links = files
                .map((f) => `<li><a href="http://localhost:51000/${f}" target="_blank" rel="noopener">http://localhost:51000/${f}</a></li>`)
                .join('');
            const engineHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>PlayCanvas Engine Local Server</title><style>body{font-family:"Segoe UI",system-ui,sans-serif;background:#11151c;color:#eef2f6;max-width:840px;margin:40px auto;padding:0 20px;line-height:1.5}a{color:#ff8a3d}code{background:#191f2a;padding:3px 7px;border-radius:6px;border:1px solid #2d3748}ul{background:#191f2a;padding:16px 32px;border-radius:10px;border:1px solid #2d3748}.btn{display:inline-block;margin:8px 8px 0 0;padding:9px 14px;background:#ff6600;color:#111;font-weight:700;border-radius:8px;text-decoration:none}</style></head><body><h1>PlayCanvas Engine (Local Build Server)</h1><p>The core PlayCanvas Engine is a JavaScript/TypeScript library built into <code>${buildDir}</code> and served with CORS enabled at <code>http://localhost:51000/</code>.</p><p><a class="btn" href="https://playcanvas.com/editor?use_local_engine=http://localhost:51000/playcanvas.dbg.js" target="_blank" rel="noopener">Launch Editor with Local Engine (Debug)</a></p><h2>Built Engine Files</h2><ul>${links || '<li>No built files found yet. Install/Update PlayCanvas Engine from PlayCanvas Club.</li>'}</ul></body></html>`;
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            res.end(engineHtml);
            return;
        }

        if (req.method === 'GET' && pathname === '/api/products') {
            const products = await getProductStatuses();
            sendJson(res, 200, {
                installRoot: getInstallRoot(),
                rootDir: getInstallRoot(),
                hubRoot: HUB_ROOT,
                hubPort: PORT,
                products
            });
            return;
        }

        if (req.method === 'POST' && pathname === '/api/settings') {
            const body = await readJsonBody(req);
            const nextRoot = String(body.installRoot || '').trim();
            if (!nextRoot) {
                return sendJson(res, 400, { ok: false, error: 'Install folder path is required' });
            }
            const resolved = path.resolve(nextRoot);
            if (resolved === path.resolve(HUB_ROOT)) {
                return sendJson(res, 400, {
                    ok: false,
                    error: 'Install folder cannot be PlayCanvas-Club root itself. Use PlayCanvas-Club\\PlayCanvas instead.'
                });
            }
            fs.mkdirSync(resolved, { recursive: true });
            cleanupAllChildren();
            runtimeState.clear();
            appConfig = { installRoot: resolved };
            saveConfig(appConfig);
            const products = await getProductStatuses();
            return sendJson(res, 200, { ok: true, installRoot: resolved, products });
        }

        if (req.method === 'GET' && pathname.startsWith('/api/logs/')) {
            const id = pathname.slice('/api/logs/'.length);
            const product = getProductById(id);
            if (!product) return sendJson(res, 404, { error: 'Unknown product' });
            const state = getState(id);
            sendJson(res, 200, { id, logs: state.logs, lastError: state.lastError });
            return;
        }

        if (req.method === 'POST' && pathname.startsWith('/api/start/')) {
            const id = pathname.slice('/api/start/'.length);
            const product = getProductById(id);
            if (!product || product.kind !== 'app') {
                return sendJson(res, 404, { error: 'Unknown runnable app' });
            }
            if (!fs.existsSync(product.dir)) {
                return sendJson(res, 400, { error: `Not installed yet (${product.dir}). Click Install from Repo first.` });
            }
            const initial = getEffectiveUrls(product);
            if (await probeUrl(initial.readyUrl, 600)) {
                return sendJson(res, 200, { ok: true, id, url: initial.openUrl, status: 'running' });
            }
            spawnProduct(product);
            const ready = await waitUntilReady(product);
            const state = getState(id);
            const effective = getEffectiveUrls(product);
            return sendJson(res, ready.ok ? 200 : 500, {
                ok: ready.ok,
                id,
                url: effective.openUrl,
                status: ready.ok ? 'running' : 'stopped',
                error: ready.error,
                logs: state.logs.slice(-60)
            });
        }

        if (req.method === 'POST' && pathname.startsWith('/api/stop/')) {
            const id = pathname.slice('/api/stop/'.length);
            const product = getProductById(id);
            if (!product || product.kind !== 'app') {
                return sendJson(res, 404, { error: 'Unknown runnable app' });
            }
            const state = getState(id);
            if (state.proc) {
                killProcessTree(state.proc.pid);
                state.proc = null;
                state.starting = false;
                state.actualPort = null;
                appendLog(id, '[hub] Stopped by user');
            }
            return sendJson(res, 200, { ok: true, id, status: 'stopped' });
        }

        if (req.method === 'POST' && pathname === '/api/stop-all') {
            cleanupAllChildren();
            return sendJson(res, 200, { ok: true });
        }

        if (req.method === 'POST' && pathname.startsWith('/api/install/')) {
            const id = pathname.slice('/api/install/'.length);
            const product = getProductById(id);
            if (!product) {
                return sendJson(res, 404, { error: 'Unknown product' });
            }
            const result = await installProduct(product);
            return sendJson(res, result.ok ? 200 : 500, result);
        }

        if (req.method === 'POST' && pathname.startsWith('/api/uninstall/')) {
            const id = pathname.slice('/api/uninstall/'.length);
            const product = getProductById(id);
            if (!product) {
                return sendJson(res, 404, { error: 'Unknown product' });
            }
            const result = await uninstallProduct(product);
            return sendJson(res, result.ok ? 200 : 400, result);
        }

        if (req.method === 'POST' && pathname === '/api/install-all') {
            const products = getProducts();
            const results = [];
            for (const p of products) {
                const installed = (isRepoInstalled(p) || isLocalFolderReady(p)) && fs.existsSync(p.dir);
                const built = installed && (p.buildCheck ? fs.existsSync(p.buildCheck) : true);
                if (!installed || !built) {
                    results.push(await installProduct(p));
                }
            }
            return sendJson(res, 200, { ok: results.every((r) => r.ok), results });
        }

        if (req.method === 'POST' && pathname === '/api/check-updates') {
            const products = getProducts();
            const results = await Promise.all(products.map(async (p) => ({
                id: p.id,
                ...(await checkRepoUpdate(p))
            })));
            return sendJson(res, 200, { ok: true, checkedAt: Date.now(), results });
        }

        if (req.method === 'POST' && pathname.startsWith('/api/update/')) {
            const id = pathname.slice('/api/update/'.length);
            const product = getProductById(id);
            if (!product) {
                return sendJson(res, 404, { error: 'Unknown product' });
            }
            const body = await readJsonBody(req);
            const result = await updateProduct(product, { force: Boolean(body.force) });
            return sendJson(res, result.ok ? 200 : 500, result);
        }

        if (req.method === 'POST' && pathname === '/api/update-all') {
            const body = await readJsonBody(req);
            const forceAll = Boolean(body.all);
            const products = getProducts();
            if (!forceAll) {
                await Promise.all(products.map((p) => checkRepoUpdate(p)));
            }
            const results = [];
            for (const p of products) {
                const info = getState(p.id).updateInfo;
                if (isRepoInstalled(p) && (forceAll || info?.updateAvailable)) {
                    results.push(await updateProduct(p));
                }
            }
            return sendJson(res, 200, { ok: results.every((r) => r.ok), results });
        }

        if (req.method === 'POST' && pathname === '/api/cli/create-playcanvas') {
            const body = await readJsonBody(req);
            const tool = getProductById('create-playcanvas');
            if (!fs.existsSync(tool.bin)) {
                return sendJson(res, 400, { error: 'create-playcanvas is not installed yet. Click Install from Repo first.' });
            }
            if (body.help) {
                const result = await runNodeCli(tool.bin, ['--help'], tool.dir);
                return sendJson(res, 200, result);
            }

            const rawName = String(body.projectName || 'my-playcanvas-app').trim();
            const safeName = rawName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-');
            if (!safeName) {
                return sendJson(res, 400, { error: 'Project name is required' });
            }
            const format = ['engine', 'react', 'web-components'].includes(body.format) ? body.format : 'engine';
            const starter = String(body.starter || 'blank').trim();
            const baseDir = String(body.parentDir || path.join(getInstallRoot(), 'projects')).trim();
            fs.mkdirSync(baseDir, { recursive: true });

            const targetDir = path.join(baseDir, safeName);
            const cliArgs = [safeName, '--format', format, '--starter', starter, '--yes'];
            const result = await runNodeCli(tool.bin, cliArgs, baseDir, 30000);
            return sendJson(res, 200, { ...result, projectPath: targetDir, args: cliArgs });
        }

        if (req.method === 'POST' && pathname === '/api/cli/splat-transform') {
            const body = await readJsonBody(req);
            const tool = getProductById('splat-transform');
            if (!fs.existsSync(tool.bin)) {
                return sendJson(res, 400, { error: 'SplatTransform is not installed yet. Click Install from Repo first.' });
            }
            const argStr = String(body.args || '--help').trim();
            const cwd = String(body.cwd || tool.dir).trim();
            if (!fs.existsSync(cwd)) {
                return sendJson(res, 400, { error: `Working directory does not exist: ${cwd}` });
            }
            const cliArgs = splitCliArgs(argStr);
            const result = await runNodeCli(tool.bin, cliArgs, cwd, 60000);
            return sendJson(res, 200, { ...result, args: cliArgs, cwd });
        }

        if (req.method === 'POST' && pathname === '/api/open-edge') {
            const body = await readJsonBody(req);
            const targetUrl = String(body.url || '').trim();
            if (!openInEdge(targetUrl)) {
                return sendJson(res, 400, { ok: false, error: 'Invalid URL or unsupported platform' });
            }
            return sendJson(res, 200, { ok: true, url: targetUrl });
        }

        if (req.method === 'POST' && pathname === '/api/open-folder') {
            const body = await readJsonBody(req);
            const dir = String(body.dir || '').trim();
            if (!dir || !fs.existsSync(dir)) {
                return sendJson(res, 400, { ok: false, error: 'Folder does not exist' });
            }
            if (process.platform === 'win32') {
                const child = spawn('explorer.exe', [path.resolve(dir)], {
                    detached: true,
                    stdio: 'ignore'
                });
                child.unref();
            }
            return sendJson(res, 200, { ok: true, dir: path.resolve(dir) });
        }

        if (req.method === 'POST' && pathname === '/api/shutdown') {
            cleanupAllChildren();
            sendJson(res, 200, { ok: true });
            setTimeout(() => {
                server.close(() => process.exit(0));
                setTimeout(() => process.exit(0), 300);
            }, 50);
            return;
        }

        sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
        sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
});

process.on('SIGINT', () => {
    cleanupAllChildren();
    process.exit(0);
});
process.on('SIGTERM', () => {
    cleanupAllChildren();
    process.exit(0);
});
process.on('exit', cleanupAllChildren);

server.listen(PORT, '127.0.0.1', () => {
    console.log(`PlayCanvas Club backend running at http://127.0.0.1:${PORT}/`);
    console.log(`Club Root: ${HUB_ROOT}`);
    console.log(`Install Root: ${getInstallRoot()}`);
});
