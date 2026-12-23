import '@playcanvas/pcui/styles';
import { Button, Container, Label } from '@playcanvas/pcui';
import {
    createDefaultMaterial,
    createEntityId,
    createPrimitiveEntity,
    type EntityData,
    type SceneData
} from '../shared/scene-schema';
import {
    api,
    ensureBackendReady,
    isNeutralinoEnv,
    pickNativeFiles,
    wireDesktopLifecycle,
    type AssetInfo,
    type ScriptInfo
} from './api';
import { BottomDockPanel } from './assets-panel';
import { HierarchyPanel, type AddEntityKind } from './hierarchy';
import { SceneHistory } from './history';
import { InspectorPanel } from './inspector';
import { ProjectExportModal } from './project-modal';
import { ScriptEditorModal } from './script-modal';
import { EditorViewport, type GizmoMode, type GizmoSpace } from './viewport';

class PlayCanvasOfflineEditor {
    private scene!: SceneData;
    private sceneName = 'main';
    private projectName = 'Starter-Game';
    private projectDir = '';
    private selectedId: string | null = null;
    private assets: AssetInfo[] = [];
    private scripts: ScriptInfo[] = [];
    private isPlaying = false;
    private dirty = false;

    private history = new SceneHistory();
    private viewport!: EditorViewport;
    private hierarchy!: HierarchyPanel;
    private inspector!: InspectorPanel;
    private bottomDock!: BottomDockPanel;
    private scriptModal!: ScriptEditorModal;
    private projectModal!: ProjectExportModal;

    private titleLabel!: Label;
    private statusLabel!: Label;
    private saveBtn!: Button;
    private undoBtn!: Button;
    private redoBtn!: Button;
    private playBtn!: Button;
    private spaceBtn!: Button;
    private toolBtns!: Record<GizmoMode, Button>;
    private gizmoSpace: GizmoSpace = 'world';

    async start() {
        wireDesktopLifecycle();

        const root = document.getElementById('editor-root')!;
        this.buildLayout(root);

        try {
            this.setStatus('Connecting to local backend...');
            const health = await ensureBackendReady();
            this.projectName = health.activeProject;
            this.projectDir = health.activeProjectDir;

            await this.viewport.init();
            await this.loadActiveProject();
            this.wireShortcuts();
            this.log('info', `Loaded project "${this.projectName}" (${this.projectDir}).`);
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            this.setStatus(`Startup error: ${msg}`);
            this.log('error', msg);
        }
    }

    private buildLayout(mountEl: HTMLElement) {
        const shell = new Container({ class: 'editor-shell' });

        // Top Toolbar
        const toolbar = new Container({ class: 'top-toolbar' });
        const brandGroup = new Container({ class: 'tb-group' });
        const projBtn = new Button({ text: 'Projects / Build', class: ['tb-btn', 'primary'] });
        projBtn.on('click', () => this.projectModal.open(this.sceneName));
        this.titleLabel = new Label({ text: 'PlayCanvas Offline Editor', class: 'tb-title' });
        brandGroup.append(projBtn);
        brandGroup.append(this.titleLabel);

        const gizmoGroup = new Container({ class: 'tb-group' });
        const moveBtn = new Button({ text: 'Move (W)', class: ['tb-btn', 'active'] });
        const rotBtn = new Button({ text: 'Rotate (E)', class: 'tb-btn' });
        const scaleBtn = new Button({ text: 'Scale (R)', class: 'tb-btn' });
        this.toolBtns = { translate: moveBtn, rotate: rotBtn, scale: scaleBtn };
        moveBtn.on('click', () => this.setGizmoMode('translate'));
        rotBtn.on('click', () => this.setGizmoMode('rotate'));
        scaleBtn.on('click', () => this.setGizmoMode('scale'));

        this.spaceBtn = new Button({ text: 'Space: World', class: 'tb-btn' });
        this.spaceBtn.on('click', () => {
            this.gizmoSpace = this.gizmoSpace === 'world' ? 'local' : 'world';
            this.spaceBtn.text = `Space: ${this.gizmoSpace === 'world' ? 'World' : 'Local'}`;
            this.viewport.setGizmoSpace(this.gizmoSpace);
        });
        gizmoGroup.append(moveBtn);
        gizmoGroup.append(rotBtn);
        gizmoGroup.append(scaleBtn);
        gizmoGroup.append(this.spaceBtn);

        const editGroup = new Container({ class: 'tb-group' });
        this.undoBtn = new Button({ text: 'Undo', class: 'tb-btn' });
        this.redoBtn = new Button({ text: 'Redo', class: 'tb-btn' });
        this.saveBtn = new Button({ text: 'Save (Ctrl+S)', class: 'tb-btn' });
        this.undoBtn.on('click', () => this.undo());
        this.redoBtn.on('click', () => this.redo());
        this.saveBtn.on('click', () => this.saveScene());
        editGroup.append(this.undoBtn);
        editGroup.append(this.redoBtn);
        editGroup.append(this.saveBtn);

        const runGroup = new Container({ class: 'tb-group' });
        this.playBtn = new Button({ text: 'Play Game', class: ['tb-btn', 'play'] });
        this.playBtn.on('click', () => this.togglePlayMode());
        const exportBtn = new Button({ text: 'Export Build', class: ['tb-btn', 'primary'] });
        exportBtn.on('click', () => this.projectModal.open(this.sceneName));
        this.statusLabel = new Label({ text: 'Ready', class: 'tb-status' });
        runGroup.append(this.playBtn);
        runGroup.append(exportBtn);
        runGroup.append(this.statusLabel);

        toolbar.append(brandGroup);
        toolbar.append(gizmoGroup);
        toolbar.append(editGroup);
        toolbar.append(runGroup);
        shell.append(toolbar);

        // Main Workspace (Left Hierarchy | Center Viewport + Bottom Dock | Right Inspector)
        const workspace = document.createElement('div');
        workspace.className = 'editor-workspace';

        this.hierarchy = new HierarchyPanel({
            onSelect: (id) => this.selectEntity(id),
            onAddEntity: (kind) => this.addEntity(kind),
            onDeleteEntity: (id) => this.deleteEntity(id),
            onDuplicateEntity: (id) => this.duplicateEntity(id),
            onRenameEntity: (id, name) => this.renameEntity(id, name),
            onReparentEntity: (id, newParentId) => this.reparentEntity(id, newParentId)
        });
        this.hierarchy.root.dom.classList.add('dock-left');

        const centerCol = document.createElement('div');
        centerCol.className = 'dock-center';

        const viewportHost = document.createElement('div');
        viewportHost.className = 'viewport-host';
        centerCol.appendChild(viewportHost);

        this.viewport = new EditorViewport(viewportHost, {
            onSelect: (id) => this.selectEntity(id),
            onTransformChanged: (id, pos, rot, scale) => {
                const ent = this.scene.entities.find((e) => e.id === id);
                if (!ent) return;
                ent.position = pos;
                ent.rotation = rot;
                ent.scale = scale;
                this.markDirty();
                this.history.push(this.scene, this.selectedId);
                this.refreshHistoryButtons();
                this.inspector.render(this.scene, this.selectedId, this.assets, this.scripts);
            },
            onLog: (lvl, msg) => this.log(lvl, msg)
        });

        this.bottomDock = new BottomDockPanel({
            onImportAssets: () => this.importAssets(),
            onPlaceAsset: (asset) => this.placeAssetInScene(asset),
            onDeleteAsset: (asset) => this.deleteAsset(asset),
            onCreateScript: () => this.scriptModal.openNew(),
            onEditScript: (path) => this.scriptModal.openExisting(path),
            onAttachScript: (path) => this.attachScriptToSelected(path),
            onDeleteScript: (path) => this.deleteScript(path),
            onOpenAssetsFolder: () => api.openFolder(this.projectDir)
        });
        centerCol.appendChild(this.bottomDock.root.dom);

        this.inspector = new InspectorPanel({
            onMutateScene: (recordHistory = true) => {
                this.markDirty();
                if (recordHistory) {
                    this.history.push(this.scene, this.selectedId);
                    this.refreshHistoryButtons();
                }
                this.viewport.syncScene(this.scene);
                this.hierarchy.render(this.scene, this.selectedId);
            },
            onFocusEntity: (id) => this.viewport.focusEntity(id),
            onDuplicateEntity: (id) => this.duplicateEntity(id),
            onDeleteEntity: (id) => this.deleteEntity(id),
            onEditScript: (path) => this.scriptModal.openExisting(path)
        });
        this.inspector.root.dom.classList.add('dock-right');

        workspace.appendChild(this.hierarchy.root.dom);
        workspace.appendChild(centerCol);
        workspace.appendChild(this.inspector.root.dom);
        shell.dom.appendChild(workspace);

        mountEl.appendChild(shell.dom);

        this.scriptModal = new ScriptEditorModal(async (savedPath) => {
            await this.refreshAssetsAndScripts();
            this.log('info', `Saved script: ${savedPath}`);
        });

        this.projectModal = new ProjectExportModal(
            () => this.loadActiveProject(),
            (lvl, msg) => this.log(lvl, msg)
        );
    }

    private async loadActiveProject() {
        if (this.isPlaying) await this.togglePlayMode();

        const health = await api.health();
        this.projectName = health.activeProject;
        this.projectDir = health.activeProjectDir;

        const scenesRes = await api.listScenes();
        this.sceneName = scenesRes.scenes.includes('main') ? 'main' : scenesRes.scenes[0] || 'main';
        const sceneRes = await api.loadScene(this.sceneName);
        this.scene = sceneRes.scene;
        this.selectedId = this.scene.entities[0]?.id ?? null;
        this.dirty = false;

        this.history.clear(this.scene, this.selectedId);
        await this.refreshAssetsAndScripts();
        this.syncAllViews();
        this.updateTitle();
        this.setStatus(`Loaded ${this.projectName}`);
    }

    private async refreshAssetsAndScripts() {
        const [assetsRes, scriptsRes] = await Promise.all([api.listAssets(), api.listScripts()]);
        this.assets = assetsRes.assets;
        this.scripts = scriptsRes.scripts;
        this.bottomDock.setData(this.assets, this.scripts);
        if (this.scene) {
            this.inspector.render(this.scene, this.selectedId, this.assets, this.scripts);
        }
    }

    private syncAllViews() {
        this.viewport.syncScene(this.scene);
        this.viewport.selectEntity(this.selectedId);
        this.hierarchy.render(this.scene, this.selectedId);
        this.inspector.render(this.scene, this.selectedId, this.assets, this.scripts);
        this.refreshHistoryButtons();
    }

    private selectEntity(id: string | null) {
        this.selectedId = id;
        this.viewport.selectEntity(id);
        this.hierarchy.select(id);
        this.inspector.render(this.scene, this.selectedId, this.assets, this.scripts);
    }

    private addEntity(kind: AddEntityKind) {
        let entity: EntityData;
        if (kind === 'empty') {
            entity = {
                id: createEntityId(),
                name: 'Empty Entity',
                enabled: true,
                parentId: null,
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
                components: {}
            };
        } else if (kind === 'directional-light' || kind === 'point-light') {
            entity = {
                id: createEntityId(),
                name: kind === 'directional-light' ? 'Directional Light' : 'Point Light',
                enabled: true,
                parentId: null,
                position: [0, 3, 0],
                rotation: kind === 'directional-light' ? [45, 35, 0] : [0, 0, 0],
                scale: [1, 1, 1],
                components: {
                    light: {
                        enabled: true,
                        type: kind === 'directional-light' ? 'directional' : 'point',
                        color: [1, 0.96, 0.88],
                        intensity: 1.6,
                        range: 14,
                        castShadows: kind === 'directional-light'
                    }
                }
            };
        } else if (kind === 'camera') {
            entity = {
                id: createEntityId(),
                name: 'Camera',
                enabled: true,
                parentId: null,
                position: [0, 2.5, 6],
                rotation: [-12, 0, 0],
                scale: [1, 1, 1],
                components: {
                    camera: {
                        enabled: true,
                        fov: 50,
                        nearClip: 0.1,
                        farClip: 1000,
                        clearColor: this.scene.settings.skyColor,
                        isMain: false
                    }
                }
            };
        } else {
            entity = createPrimitiveEntity(kind);
        }

        this.scene.entities.push(entity);
        this.selectedId = entity.id;
        this.commitMutation();
    }

    private duplicateEntity(id: string) {
        const src = this.scene.entities.find((e) => e.id === id);
        if (!src) return;
        const copy: EntityData = JSON.parse(JSON.stringify(src));
        copy.id = createEntityId();
        copy.name = `${src.name} Copy`;
        copy.position = [src.position[0] + 0.8, src.position[1], src.position[2]];
        this.scene.entities.push(copy);
        this.selectedId = copy.id;
        this.commitMutation();
    }

    private deleteEntity(id: string) {
        const toRemove = new Set<string>([id]);
        let added = true;
        while (added) {
            added = false;
            for (const e of this.scene.entities) {
                if (e.parentId && toRemove.has(e.parentId) && !toRemove.has(e.id)) {
                    toRemove.add(e.id);
                    added = true;
                }
            }
        }
        this.scene.entities = this.scene.entities.filter((e) => !toRemove.has(e.id));
        if (this.selectedId && toRemove.has(this.selectedId)) {
            this.selectedId = null;
        }
        this.commitMutation();
    }

    private renameEntity(id: string, name: string) {
        const ent = this.scene.entities.find((e) => e.id === id);
        if (!ent) return;
        ent.name = name;
        this.commitMutation();
    }

    private reparentEntity(id: string, newParentId: string | null) {
        if (id === newParentId) return;
        const ent = this.scene.entities.find((e) => e.id === id);
        if (!ent) return;
        ent.parentId = newParentId;
        this.commitMutation();
    }

    private commitMutation() {
        this.markDirty();
        this.history.push(this.scene, this.selectedId);
        this.syncAllViews();
    }

    private undo() {
        const prev = this.history.undo();
        if (!prev) return;
        this.scene = prev.scene;
        this.selectedId = prev.selectedId;
        this.markDirty();
        this.syncAllViews();
    }

    private redo() {
        const next = this.history.redo();
        if (!next) return;
        this.scene = next.scene;
        this.selectedId = next.selectedId;
        this.markDirty();
        this.syncAllViews();
    }

    private refreshHistoryButtons() {
        this.undoBtn.disabled = !this.history.canUndo();
        this.redoBtn.disabled = !this.history.canRedo();
    }

    private setGizmoMode(mode: GizmoMode) {
        this.viewport.setGizmoMode(mode);
        for (const [k, btn] of Object.entries(this.toolBtns)) {
            if (k === mode) btn.class.add('active');
            else btn.class.remove('active');
        }
    }

    private async saveScene() {
        await api.saveScene(this.sceneName, this.scene);
        this.dirty = false;
        this.updateTitle();
        this.setStatus(`Saved ${this.sceneName}.scene.json`);
        this.log('info', `Saved scene "${this.sceneName}".`);
    }

    private async togglePlayMode() {
        if (this.isPlaying) {
            await this.viewport.exitPlayMode();
            this.isPlaying = false;
            this.playBtn.text = 'Play Game';
            this.playBtn.class.remove('stop');
            this.playBtn.class.add('play');
            this.setStatus('Edit Mode');
            return;
        }

        if (this.dirty) {
            await this.saveScene();
        }
        this.isPlaying = true;
        this.playBtn.text = 'Stop Game';
        this.playBtn.class.remove('play');
        this.playBtn.class.add('stop');
        this.setStatus('Playing (WASD / Space / Mouse active)');
        await this.viewport.enterPlayMode(this.scene);
    }

    private async importAssets() {
        const picked = await pickNativeFiles();
        if (!picked) return;
        if (isNeutralinoEnv() && Array.isArray(picked)) {
            for (const srcPath of picked) {
                await api.importAssetFromPath(srcPath);
                this.log('info', `Imported asset: ${srcPath}`);
            }
        } else if (picked instanceof FileList) {
            for (const file of Array.from(picked)) {
                const buf = await file.arrayBuffer();
                const base64 = arrayBufferToBase64(buf);
                await api.uploadAssetBase64(file.name, base64);
                this.log('info', `Imported asset: ${file.name}`);
            }
        }
        await this.refreshAssetsAndScripts();
    }

    private placeAssetInScene(asset: AssetInfo) {
        const isModel = asset.ext === '.glb' || asset.ext === '.gltf';
        if (isModel) {
            const entity: EntityData = {
                id: createEntityId(),
                name: asset.name.replace(/\.[^.]+$/, ''),
                enabled: true,
                parentId: null,
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
                components: {
                    render: {
                        enabled: true,
                        type: 'asset',
                        assetPath: asset.path,
                        castShadows: true,
                        receiveShadows: true,
                        material: createDefaultMaterial()
                    }
                }
            };
            this.scene.entities.push(entity);
            this.selectedId = entity.id;
            this.commitMutation();
            this.log('info', `Placed 3D model "${asset.path}" into scene.`);
            return;
        }

        // Texture: apply to selected entity's material
        const sel = this.selectedId ? this.scene.entities.find((e) => e.id === this.selectedId) : null;
        if (!sel || !sel.components.render) {
            this.log('warn', 'Select an entity with a Render component first to apply a texture.');
            this.bottomDock.switchTab('console');
            return;
        }
        sel.components.render.material.diffuseMap = asset.path;
        this.commitMutation();
        this.log('info', `Applied texture "${asset.path}" to "${sel.name}".`);
    }

    private async deleteAsset(asset: AssetInfo) {
        await api.deleteAsset(asset.path);
        await this.refreshAssetsAndScripts();
        this.log('info', `Deleted asset: ${asset.path}`);
    }

    private attachScriptToSelected(scriptPath: string) {
        const sel = this.selectedId ? this.scene.entities.find((e) => e.id === this.selectedId) : null;
        if (!sel) {
            this.log('warn', 'Select an entity first to attach a script.');
            this.bottomDock.switchTab('console');
            return;
        }
        sel.components.scripts = sel.components.scripts ?? [];
        if (!sel.components.scripts.some((s) => s.file === scriptPath)) {
            sel.components.scripts.push({ file: scriptPath, enabled: true });
            this.commitMutation();
            this.log('info', `Attached "${scriptPath}" to "${sel.name}".`);
        }
    }

    private async deleteScript(scriptPath: string) {
        await api.deleteScript(scriptPath);
        await this.refreshAssetsAndScripts();
        this.log('info', `Deleted script: ${scriptPath}`);
    }

    private wireShortcuts() {
        window.addEventListener('keydown', (e) => {
            const tag = (e.target as HTMLElement | null)?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (this.isPlaying) return;

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                this.saveScene();
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                this.undo();
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                this.redo();
            } else if (e.key.toLowerCase() === 'w') {
                this.setGizmoMode('translate');
            } else if (e.key.toLowerCase() === 'e') {
                this.setGizmoMode('rotate');
            } else if (e.key.toLowerCase() === 'r') {
                this.setGizmoMode('scale');
            } else if (e.key.toLowerCase() === 'f') {
                this.viewport.focusEntity(this.selectedId);
            } else if (e.key === 'Delete' && this.selectedId) {
                this.deleteEntity(this.selectedId);
            }
        });
    }

    private markDirty() {
        this.dirty = true;
        this.updateTitle();
    }

    private updateTitle() {
        this.titleLabel.text = `${this.projectName} — ${this.sceneName}${this.dirty ? ' *' : ''}`;
    }

    private setStatus(text: string) {
        this.statusLabel.text = text;
    }

    private log(level: 'info' | 'warn' | 'error', msg: string) {
        this.bottomDock.appendLog(level, msg);
    }
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

function boot() {
    const editor = new PlayCanvasOfflineEditor();
    editor.start();
}

if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', boot);
} else {
    boot();
}
