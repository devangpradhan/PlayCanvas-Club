import { api, pickNativeFolder, type ProjectInfo } from './api';

export class ProjectExportModal {
    private dialog: HTMLDialogElement;
    private projectListEl: HTMLElement;
    private newNameInput: HTMLInputElement;
    private exportStatusEl: HTMLElement;
    private openOutBtn: HTMLButtonElement;
    private lastOutputDir = '';
    private currentSceneName = 'main';
    private onProjectChanged: () => Promise<void>;
    private onLog: (level: 'info' | 'warn' | 'error', msg: string) => void;

    constructor(
        onProjectChanged: () => Promise<void>,
        onLog: (level: 'info' | 'warn' | 'error', msg: string) => void
    ) {
        this.onProjectChanged = onProjectChanged;
        this.onLog = onLog;

        this.dialog = document.createElement('dialog');
        this.dialog.className = 'editor-modal project-modal';
        this.dialog.innerHTML = `
            <div class="modal-head">
                <strong>Projects &amp; Offline Game Builder</strong>
                <button type="button" id="pm-close">Close</button>
            </div>
            <div class="pm-grid">
                <section class="pm-section">
                    <h3>Switch / Open Project</h3>
                    <div id="pm-list" class="pm-list"></div>
                    <div class="pm-row">
                        <button type="button" id="pm-open-folder">Browse Project Folder...</button>
                    </div>
                </section>
                <section class="pm-section">
                    <h3>Create New Project</h3>
                    <div class="pm-row">
                        <input id="pm-new-name" placeholder="My-3D-Game" value="My-3D-Game" />
                        <button type="button" class="btn-accent" id="pm-create">Create &amp; Open</button>
                    </div>
                    <hr class="pm-sep" />
                    <h3>Build / Export Standalone Offline Game</h3>
                    <p class="pm-desc">Bundles your active scene, scripts, assets, and PlayCanvas Engine into an offline build with zero internet required.</p>
                    <div class="pm-row">
                        <button type="button" class="btn-accent" id="pm-export-web">Build Offline Web Game</button>
                        <button type="button" class="btn-accent" id="pm-export-win">Build Windows Desktop (.exe)</button>
                    </div>
                    <div class="pm-status" id="pm-export-status">Ready to build.</div>
                    <div class="pm-row">
                        <button type="button" id="pm-open-out" disabled>Open Build Folder</button>
                    </div>
                </section>
            </div>
        `;
        document.body.appendChild(this.dialog);

        this.projectListEl = this.dialog.querySelector('#pm-list')!;
        this.newNameInput = this.dialog.querySelector('#pm-new-name')!;
        this.exportStatusEl = this.dialog.querySelector('#pm-export-status')!;
        this.openOutBtn = this.dialog.querySelector('#pm-open-out')!;

        this.dialog.querySelector('#pm-close')!.addEventListener('click', () => this.dialog.close());
        this.dialog.querySelector('#pm-create')!.addEventListener('click', () => this.createProject());
        this.dialog.querySelector('#pm-open-folder')!.addEventListener('click', () => this.browseProject());
        this.dialog.querySelector('#pm-export-web')!.addEventListener('click', () => this.runExport('web'));
        this.dialog.querySelector('#pm-export-win')!.addEventListener('click', () => this.runExport('win64'));
        this.openOutBtn.addEventListener('click', () => {
            if (this.lastOutputDir) api.openFolder(this.lastOutputDir);
        });
    }

    async open(sceneName: string) {
        this.currentSceneName = sceneName;
        await this.refreshList();
        if (!this.dialog.open) this.dialog.showModal();
    }

    private async refreshList() {
        const res = await api.listProjects();
        this.projectListEl.innerHTML = '';
        for (const p of res.projects) {
            const row = document.createElement('div');
            const isActive = p.id === res.activeProject || p.dir === res.activeProjectDir;
            row.className = `pm-item ${isActive ? 'active' : ''}`;
            row.innerHTML = `
                <div>
                    <div class="pm-item-name">${escapeHtml(p.name)}</div>
                    <div class="pm-item-path">${escapeHtml(p.dir)}</div>
                </div>
            `;
            const actions = document.createElement('div');
            actions.style.display = 'flex';
            actions.style.gap = '6px';

            const btn = document.createElement('button');
            btn.textContent = isActive ? 'Active' : 'Open';
            btn.disabled = isActive;
            btn.onclick = () => this.switchToProject(p);
            actions.appendChild(btn);

            if (!isActive) {
                const delBtn = document.createElement('button');
                delBtn.textContent = 'Delete';
                delBtn.style.background = '#5b2525';
                delBtn.style.borderColor = '#823434';
                delBtn.onclick = async () => {
                    if (!window.confirm(`Delete project "${p.name}" permanently from disk?`)) return;
                    try {
                        await api.deleteProject(p.id);
                        await this.refreshList();
                        this.onLog('info', `Deleted project "${p.name}".`);
                    } catch (err) {
                        this.exportStatusEl.textContent = err instanceof Error ? err.message : String(err);
                    }
                };
                actions.appendChild(delBtn);
            }

            row.appendChild(actions);
            this.projectListEl.appendChild(row);
        }
    }

    private async switchToProject(p: ProjectInfo) {
        await api.openProject(p.id);
        await this.onProjectChanged();
        this.dialog.close();
    }

    private async browseProject() {
        const folder = await pickNativeFolder('Select PlayCanvas-Editor Project Folder');
        if (!folder) return;
        try {
            await api.openProject(folder);
            await this.onProjectChanged();
            this.dialog.close();
        } catch (err) {
            this.exportStatusEl.textContent = err instanceof Error ? err.message : String(err);
        }
    }

    private async createProject() {
        const name = this.newNameInput.value.trim();
        if (!name) return;
        try {
            await api.createProject(name);
            await this.onProjectChanged();
            this.dialog.close();
        } catch (err) {
            this.exportStatusEl.textContent = err instanceof Error ? err.message : String(err);
        }
    }

    private async runExport(target: 'web' | 'win64') {
        this.exportStatusEl.textContent = `Building ${target === 'win64' ? 'Windows Desktop (.exe)' : 'Offline Web'} package...`;
        this.openOutBtn.disabled = true;
        try {
            const res = await api.exportProject(this.currentSceneName, target);
            this.lastOutputDir = res.outputDir;
            this.openOutBtn.disabled = false;
            const msg = target === 'win64'
                ? `Desktop build ready!\nOutput: ${res.outputDir}\nLauncher: ${res.launcherPath}`
                : `Web build ready!\nOutput: ${res.outputDir}`;
            this.exportStatusEl.textContent = msg;
            this.onLog('info', msg.replace(/\n/g, ' | '));
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            this.exportStatusEl.textContent = `Build failed: ${msg}`;
            this.onLog('error', `Export failed: ${msg}`);
        }
    }
}

function escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
