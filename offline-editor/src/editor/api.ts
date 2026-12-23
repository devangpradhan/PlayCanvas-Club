import type { SceneData } from '../shared/scene-schema';

declare const Neutralino: {
    init: () => void;
    events: { on: (evt: string, fn: () => void) => void };
    app: { exit: () => Promise<void> };
    filesystem: {
        getStats: (p: string) => Promise<unknown>;
        getNormalizedPath: (p: string) => Promise<string>;
    };
    os: {
        spawnProcess: (cmd: string) => Promise<{ id: number }>;
        updateSpawnedProcess: (id: number, action: string) => Promise<void>;
        showOpenDialog: (title: string, opts: unknown) => Promise<string[]>;
        showFolderDialog: (title: string, opts: unknown) => Promise<string>;
    };
};

declare const NL_PATH: string | undefined;
declare const NL_CWD: string | undefined;
declare const NL_TOKEN: string | undefined;

export const EDITOR_PORT = 4100;
const API_BASE =
    typeof window !== 'undefined' && window.location.port === String(EDITOR_PORT)
        ? ''
        : `http://127.0.0.1:${EDITOR_PORT}`;

export function isNeutralinoEnv(): boolean {
    return typeof Neutralino !== 'undefined' && typeof NL_TOKEN !== 'undefined';
}

export function getProjectFileUrl(relPath: string): string {
    return `${API_BASE}/project-files/${relPath.replace(/^\/+/, '')}`;
}

async function request<T>(route: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${API_BASE}${route}`, init);
    const data = await res.json();
    if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || `HTTP ${res.status}`);
    }
    return data as T;
}

let spawnedServerId: number | null = null;

async function findServerScriptPath(): Promise<string | null> {
    const candidates: string[] = [];
    if (typeof NL_PATH === 'string' && NL_PATH) {
        const clean = NL_PATH.replace(/[\\/]+$/, '');
        candidates.push(`${clean}\\server.mjs`, `${clean}\\..\\server.mjs`, `${clean}\\..\\..\\server.mjs`);
    }
    if (typeof NL_CWD === 'string' && NL_CWD) {
        const cleanCwd = NL_CWD.replace(/[\\/]+$/, '');
        candidates.push(`${cleanCwd}\\server.mjs`, `${cleanCwd}\\..\\server.mjs`);
    }
    candidates.push(
        'C:\\Preinstall\\Game Engine\\PlayCanvas\\PlayCanvas-Club\\offline-editor\\server.mjs',
        'C:\\Preinstall\\Game Engine\\PlayCanvas\\PlayCanvas-Hub\\offline-editor\\server.mjs'
    );

    for (const c of candidates) {
        try {
            await Neutralino.filesystem.getStats(c);
            return await Neutralino.filesystem.getNormalizedPath(c);
        } catch {
            // Try next candidate
        }
    }
    return null;
}

export async function ensureBackendReady(): Promise<{
    activeProject: string;
    activeProjectDir: string;
    projectsRoot: string;
}> {
    try {
        return await request('/api/health');
    } catch {
        if (!isNeutralinoEnv()) {
            throw new Error('Backend server is not reachable on http://127.0.0.1:4100');
        }
        const serverPath = await findServerScriptPath();
        if (!serverPath) {
            throw new Error('Could not find server.mjs for PlayCanvas Offline Editor');
        }
        const proc = await Neutralino.os.spawnProcess(`node "${serverPath}"`);
        spawnedServerId = proc.id;

        const deadline = Date.now() + 15000;
        while (Date.now() < deadline) {
            try {
                return await request('/api/health');
            } catch {
                await new Promise((r) => setTimeout(r, 300));
            }
        }
        throw new Error('Timed out waiting for PlayCanvas Editor backend on port 4100');
    }
}

export function wireDesktopLifecycle() {
    if (!isNeutralinoEnv()) return;
    Neutralino.init();
    Neutralino.events.on('windowClose', async () => {
        try {
            await fetch(`${API_BASE}/api/shutdown`, { method: 'POST' });
        } catch {
            // ignore
        }
        if (spawnedServerId !== null) {
            try {
                await Neutralino.os.updateSpawnedProcess(spawnedServerId, 'exit');
            } catch {
                // ignore
            }
        }
        await Neutralino.app.exit();
    });
}

export interface ProjectInfo {
    id: string;
    dir: string;
    name: string;
    version: string;
    mainScene: string;
}

export interface AssetInfo {
    name: string;
    path: string;
    ext: string;
    size: number;
}

export interface ScriptInfo {
    name: string;
    path: string;
    size: number;
}

export const api = {
    health: () => request<{ activeProject: string; activeProjectDir: string; projectsRoot: string }>('/api/health'),
    listProjects: () =>
        request<{ projectsRoot: string; activeProject: string; activeProjectDir: string; projects: ProjectInfo[] }>(
            '/api/projects'
        ),
    createProject: (name: string, parentDir?: string) =>
        request<{ projectDir: string; activeProject: string }>('/api/projects/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, parentDir })
        }),
    openProject: (project: string) =>
        request<{ projectDir: string; activeProject: string }>('/api/projects/open', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project })
        }),
    deleteProject: (project: string) =>
        request<{ ok: boolean; deleted: string }>('/api/projects/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project })
        }),
    listScenes: () => request<{ scenes: string[] }>('/api/project/scenes'),
    loadScene: (name = 'main') =>
        request<{ sceneName: string; scene: SceneData }>(`/api/project/scene?name=${encodeURIComponent(name)}`),
    saveScene: (name: string, scene: SceneData) =>
        request<{ sceneName: string; scenePath: string }>('/api/project/scene', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, scene })
        }),
    listAssets: () => request<{ assets: AssetInfo[] }>('/api/project/assets'),
    uploadAssetBase64: (fileName: string, base64: string) =>
        request<{ asset: AssetInfo }>('/api/project/assets/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fileName, base64 })
        }),
    importAssetFromPath: (sourcePath: string) =>
        request<{ asset: AssetInfo }>('/api/project/assets/import-path', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sourcePath })
        }),
    deleteAsset: (relPath: string) =>
        request<{ ok: boolean }>('/api/project/assets/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: relPath })
        }),
    listScripts: () => request<{ scripts: ScriptInfo[] }>('/api/project/scripts'),
    readScript: (relPath: string) =>
        request<{ path: string; content: string }>(`/api/project/scripts/file?path=${encodeURIComponent(relPath)}`),
    saveScript: (relPath: string, content: string) =>
        request<{ path: string }>('/api/project/scripts/file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: relPath, content })
        }),
    deleteScript: (relPath: string) =>
        request<{ ok: boolean }>('/api/project/scripts/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: relPath })
        }),
    exportProject: (sceneName: string, target: 'web' | 'win64') =>
        request<{ ok: boolean; target: string; outputDir: string; entryHtml?: string; launcherPath?: string }>(
            '/api/project/export',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sceneName, target })
            }
        ),
    openFolder: (dir?: string) =>
        request<{ ok: boolean; dir: string }>('/api/open-folder', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dir })
        })
};

export async function pickNativeFiles(): Promise<string[] | FileList | null> {
    if (isNeutralinoEnv()) {
        return await Neutralino.os.showOpenDialog('Import 3D Model or Texture Asset', {
            multiSelections: true,
            filters: [
                { name: '3D Models & Textures', extensions: ['glb', 'gltf', 'png', 'jpg', 'jpeg', 'webp', 'hdr'] },
                { name: 'All Files', extensions: ['*'] }
            ]
        });
    }
    return await new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = '.glb,.gltf,.png,.jpg,.jpeg,.webp,.hdr';
        input.onchange = () => resolve(input.files);
        input.click();
    });
}

export async function pickNativeFolder(title: string, defaultPath?: string): Promise<string | null> {
    if (isNeutralinoEnv()) {
        const selected = await Neutralino.os.showFolderDialog(title, { defaultPath });
        return selected || null;
    }
    return window.prompt(title, defaultPath || '');
}
