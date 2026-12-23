import { Button, Container, Label } from '@playcanvas/pcui';
import type { AssetInfo, ScriptInfo } from './api';

export interface BottomPanelCallbacks {
    onImportAssets: () => void;
    onPlaceAsset: (asset: AssetInfo) => void;
    onDeleteAsset: (asset: AssetInfo) => void;
    onCreateScript: () => void;
    onEditScript: (scriptPath: string) => void;
    onAttachScript: (scriptPath: string) => void;
    onDeleteScript: (scriptPath: string) => void;
    onOpenAssetsFolder: () => void;
}

export class BottomDockPanel {
    readonly root: Container;
    private activeTab: 'assets' | 'scripts' | 'console' = 'assets';
    private listHost: HTMLElement;
    private consoleHost: HTMLElement;
    private logs: { time: string; level: string; msg: string }[] = [];
    private assets: AssetInfo[] = [];
    private scripts: ScriptInfo[] = [];
    private callbacks: BottomPanelCallbacks;

    private tabBtns: Record<'assets' | 'scripts' | 'console', Button>;

    constructor(callbacks: BottomPanelCallbacks) {
        this.callbacks = callbacks;
        this.root = new Container({ class: 'bottom-dock' });

        const bar = new Container({ class: 'bottom-tab-bar' });
        const assetsBtn = new Button({ text: 'Assets', class: ['tab-btn', 'active'] });
        const scriptsBtn = new Button({ text: 'Scripts', class: 'tab-btn' });
        const consoleBtn = new Button({ text: 'Console', class: 'tab-btn' });
        this.tabBtns = { assets: assetsBtn, scripts: scriptsBtn, console: consoleBtn };

        assetsBtn.on('click', () => this.switchTab('assets'));
        scriptsBtn.on('click', () => this.switchTab('scripts'));
        consoleBtn.on('click', () => this.switchTab('console'));

        bar.append(assetsBtn);
        bar.append(scriptsBtn);
        bar.append(consoleBtn);

        const actions = new Container({ class: 'bottom-tab-actions' });
        const importBtn = new Button({ text: '+ Import Asset (.glb/.png)', class: 'compact-btn' });
        importBtn.on('click', () => this.callbacks.onImportAssets());
        const newScriptBtn = new Button({ text: '+ New Script', class: 'compact-btn' });
        newScriptBtn.on('click', () => this.callbacks.onCreateScript());
        const folderBtn = new Button({ text: 'Open Project Folder', class: 'compact-btn' });
        folderBtn.on('click', () => this.callbacks.onOpenAssetsFolder());
        const clearLogBtn = new Button({ text: 'Clear Console', class: 'compact-btn' });
        clearLogBtn.on('click', () => {
            this.logs = [];
            this.renderConsole();
        });

        actions.append(importBtn);
        actions.append(newScriptBtn);
        actions.append(folderBtn);
        actions.append(clearLogBtn);
        bar.append(actions);
        this.root.append(bar);

        const content = document.createElement('div');
        content.className = 'bottom-content';

        this.listHost = document.createElement('div');
        this.listHost.className = 'asset-cards-grid';
        this.consoleHost = document.createElement('div');
        this.consoleHost.className = 'console-log-list';
        this.consoleHost.style.display = 'none';

        content.appendChild(this.listHost);
        content.appendChild(this.consoleHost);
        this.root.dom.appendChild(content);
    }

    switchTab(tab: 'assets' | 'scripts' | 'console') {
        this.activeTab = tab;
        for (const [k, btn] of Object.entries(this.tabBtns)) {
            if (k === tab) btn.class.add('active');
            else btn.class.remove('active');
        }
        if (tab === 'console') {
            this.listHost.style.display = 'none';
            this.consoleHost.style.display = 'block';
            this.renderConsole();
        } else {
            this.listHost.style.display = 'flex';
            this.consoleHost.style.display = 'none';
            this.renderList();
        }
    }

    setData(assets: AssetInfo[], scripts: ScriptInfo[]) {
        this.assets = assets;
        this.scripts = scripts;
        if (this.activeTab !== 'console') {
            this.renderList();
        }
    }

    appendLog(level: 'info' | 'warn' | 'error', msg: string) {
        const now = new Date().toLocaleTimeString();
        this.logs.push({ time: now, level, msg });
        if (this.logs.length > 200) this.logs.shift();
        if (this.activeTab === 'console') {
            this.renderConsole();
        }
    }

    private renderConsole() {
        this.consoleHost.innerHTML = '';
        if (!this.logs.length) {
            this.consoleHost.innerHTML = '<div class="empty-hint">Console ready. Logs from Editor, Play Mode, and Builds appear here.</div>';
            return;
        }
        for (const entry of this.logs) {
            const line = document.createElement('div');
            line.className = `console-line console-${entry.level}`;
            line.textContent = `[${entry.time}] [${entry.level.toUpperCase()}] ${entry.msg}`;
            this.consoleHost.appendChild(line);
        }
        this.consoleHost.scrollTop = this.consoleHost.scrollHeight;
    }

    private renderList() {
        this.listHost.innerHTML = '';

        if (this.activeTab === 'assets') {
            if (!this.assets.length) {
                this.listHost.innerHTML =
                    '<div class="empty-hint">No assets in project/assets yet. Click "+ Import Asset" to add .glb models or .png/.jpg textures.</div>';
                return;
            }
            for (const a of this.assets) {
                const card = document.createElement('div');
                card.className = 'asset-card';
                const isModel = a.ext === '.glb' || a.ext === '.gltf';
                const badge = isModel ? '3D MODEL' : 'TEXTURE';
                card.innerHTML = `
                    <div class="asset-badge">${badge}</div>
                    <div class="asset-name" title="${escapeHtml(a.path)}">${escapeHtml(a.name)}</div>
                    <div class="asset-meta">${formatSize(a.size)}</div>
                `;
                const row = document.createElement('div');
                row.className = 'asset-card-actions';

                const useBtn = document.createElement('button');
                useBtn.textContent = isModel ? 'Place in Scene' : 'Apply Texture';
                useBtn.onclick = () => this.callbacks.onPlaceAsset(a);

                const delBtn = document.createElement('button');
                delBtn.className = 'danger';
                delBtn.textContent = 'Del';
                delBtn.onclick = () => this.callbacks.onDeleteAsset(a);

                row.appendChild(useBtn);
                row.appendChild(delBtn);
                card.appendChild(row);
                this.listHost.appendChild(card);
            }
            return;
        }

        if (!this.scripts.length) {
            this.listHost.innerHTML = '<div class="empty-hint">No scripts yet. Click "+ New Script" to create a gameplay script.</div>';
            return;
        }

        for (const s of this.scripts) {
            const card = document.createElement('div');
            card.className = 'asset-card';
            card.innerHTML = `
                <div class="asset-badge script">JS SCRIPT</div>
                <div class="asset-name" title="${escapeHtml(s.path)}">${escapeHtml(s.name)}</div>
                <div class="asset-meta">${formatSize(s.size)}</div>
            `;
            const row = document.createElement('div');
            row.className = 'asset-card-actions';

            const editBtn = document.createElement('button');
            editBtn.textContent = 'Edit';
            editBtn.onclick = () => this.callbacks.onEditScript(s.path);

            const attachBtn = document.createElement('button');
            attachBtn.textContent = 'Attach';
            attachBtn.onclick = () => this.callbacks.onAttachScript(s.path);

            const delBtn = document.createElement('button');
            delBtn.className = 'danger';
            delBtn.textContent = 'Del';
            delBtn.onclick = () => this.callbacks.onDeleteScript(s.path);

            row.appendChild(editBtn);
            row.appendChild(attachBtn);
            row.appendChild(delBtn);
            card.appendChild(row);
            this.listHost.appendChild(card);
        }
    }
}

function escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
