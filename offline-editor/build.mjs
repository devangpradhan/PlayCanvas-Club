import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolvePlayCanvasRoot() {
    const hubConfigPath = path.resolve(__dirname, '..', 'config.json');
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
    const insideClub = path.resolve(__dirname, '..', 'PlayCanvas');
    if (fs.existsSync(insideClub)) return insideClub;
    const parentRepo = path.resolve(__dirname, '..', '..');
    if (fs.existsSync(path.join(parentRepo, 'src', 'index.js'))) return parentRepo;
    return insideClub;
}

const PLAYCANVAS_ROOT = resolvePlayCanvasRoot();
const require = createRequire(import.meta.url);
const esbuild = require(path.join(PLAYCANVAS_ROOT, 'node_modules', 'esbuild'));

function firstExisting(candidates) {
    return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

export function createPlayCanvasPlugin() {
    const exactMap = {
        'playcanvas': firstExisting([
            path.join(PLAYCANVAS_ROOT, 'build', 'playcanvas', 'src', 'index.js'),
            path.join(PLAYCANVAS_ROOT, 'editor', 'node_modules', 'playcanvas', 'build', 'playcanvas', 'src', 'index.js')
        ]),
        '@playcanvas/pcui': firstExisting([
            path.join(PLAYCANVAS_ROOT, 'pcui', 'dist', 'module', 'src', 'index.mjs'),
            path.join(PLAYCANVAS_ROOT, 'editor', 'node_modules', '@playcanvas', 'pcui', 'dist', 'module', 'src', 'index.mjs')
        ]),
        '@playcanvas/pcui/styles': firstExisting([
            path.join(PLAYCANVAS_ROOT, 'pcui', 'styles', 'dist', 'index.mjs'),
            path.join(PLAYCANVAS_ROOT, 'editor', 'node_modules', '@playcanvas', 'pcui', 'styles', 'dist', 'index.mjs')
        ]),
        '@playcanvas/observer': firstExisting([
            path.join(PLAYCANVAS_ROOT, 'pcui', 'node_modules', '@playcanvas', 'observer', 'dist', 'index.mjs'),
            path.join(PLAYCANVAS_ROOT, 'editor', 'node_modules', '@playcanvas', 'observer', 'dist', 'index.mjs')
        ])
    };

    return {
        name: 'local-playcanvas-resolver',
        setup(build) {
            build.onResolve({ filter: /^(playcanvas|@playcanvas\/)/ }, (args) => {
                if (exactMap[args.path]) {
                    return { path: exactMap[args.path] };
                }
                if (args.path.startsWith('playcanvas/scripts/')) {
                    const rel = args.path.slice('playcanvas/'.length);
                    return { path: path.join(PLAYCANVAS_ROOT, rel) };
                }
                return undefined;
            });
        }
    };
}

async function buildAll() {
    const outDir = path.join(__dirname, 'app', 'resources', 'dist');
    fs.mkdirSync(outDir, { recursive: true });

    const plugin = createPlayCanvasPlugin();

    await esbuild.build({
        entryPoints: [path.join(__dirname, 'src', 'editor', 'main.ts')],
        bundle: true,
        minify: true,
        format: 'esm',
        platform: 'browser',
        target: ['es2022'],
        sourcemap: false,
        outfile: path.join(outDir, 'editor.js'),
        plugins: [plugin],
        logLevel: 'info'
    });

    await esbuild.build({
        entryPoints: [path.join(__dirname, 'src', 'runtime', 'game-runtime.ts')],
        bundle: true,
        minify: true,
        format: 'iife',
        globalName: 'PlayCanvasGameRuntime',
        platform: 'browser',
        target: ['es2022'],
        sourcemap: false,
        outfile: path.join(outDir, 'game-runtime.js'),
        plugins: [plugin],
        logLevel: 'info'
    });

    console.log('Built PlayCanvas-Editor bundles to', outDir);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
    buildAll().catch((err) => {
        console.error(err);
        process.exit(1);
    });
}
