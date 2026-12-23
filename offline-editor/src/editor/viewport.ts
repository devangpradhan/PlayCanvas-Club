import * as pc from 'playcanvas';
import { CameraControls } from 'playcanvas/scripts/esm/camera-controls.mjs';
import { Grid } from 'playcanvas/scripts/esm/grid.mjs';
import type { EntityData, SceneData } from '../shared/scene-schema';
import { applyMaterialData, bootStandaloneGame, type RunningGameHandle } from '../runtime/game-runtime';
import { getProjectFileUrl } from './api';

export type GizmoMode = 'translate' | 'rotate' | 'scale';
export type GizmoSpace = 'world' | 'local';

export interface ViewportCallbacks {
    onSelect: (entityId: string | null) => void;
    onTransformChanged: (entityId: string, pos: [number, number, number], rot: [number, number, number], scale: [number, number, number]) => void;
    onLog: (level: 'info' | 'warn' | 'error', msg: string) => void;
}

export class EditorViewport {
    private hostEl: HTMLElement;
    private editCanvas: HTMLCanvasElement;
    private playCanvas: HTMLCanvasElement | null = null;
    private playHandle: RunningGameHandle | null = null;

    private app!: pc.AppBase;
    private editorCam!: pc.Entity;
    private gridEntity!: pc.Entity;
    private sceneRoot!: pc.Entity;
    private gizmoLayer!: pc.Layer;
    private picker!: pc.Picker;
    private gizmo: pc.TranslateGizmo | pc.RotateGizmo | pc.ScaleGizmo | null = null;

    private gizmoMode: GizmoMode = 'translate';
    private gizmoSpace: GizmoSpace = 'world';
    private selectedId: string | null = null;

    private entityById = new Map<string, pc.Entity>();
    private idByEntity = new WeakMap<pc.Entity, string>();
    private createdMaterials: pc.StandardMaterial[] = [];
    private loadedAssetPaths = new Map<string, string>();

    private downX = 0;
    private downY = 0;
    private onGizmoHandle = false;
    private resizeObserver: ResizeObserver;
    private callbacks: ViewportCallbacks;

    constructor(hostEl: HTMLElement, callbacks: ViewportCallbacks) {
        this.hostEl = hostEl;
        this.callbacks = callbacks;

        this.editCanvas = document.createElement('canvas');
        this.editCanvas.className = 'editor-canvas';
        this.editCanvas.tabIndex = 0;
        this.hostEl.appendChild(this.editCanvas);

        this.resizeObserver = new ResizeObserver(() => {
            if (this.app?.graphicsDevice) {
                this.app.resizeCanvas();
            }
        });
        this.resizeObserver.observe(this.hostEl);
    }

    async init() {
        const device = await pc.createGraphicsDevice(this.editCanvas);
        device.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);

        const options = new pc.AppOptions();
        options.graphicsDevice = device;
        options.componentSystems = [
            pc.RenderComponentSystem,
            pc.CameraComponentSystem,
            pc.LightComponentSystem,
            pc.ScriptComponentSystem
        ];
        options.resourceHandlers = [
            pc.TextureHandler,
            pc.ContainerHandler,
            pc.ScriptHandler
        ];

        this.app = new pc.AppBase(this.editCanvas);
        this.app.init(options);
        this.app.setCanvasFillMode(pc.FILLMODE_NONE);
        this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
        this.app.resizeCanvas();

        this.sceneRoot = new pc.Entity('SceneRoot');
        this.app.root.addChild(this.sceneRoot);

        // Editor grid
        this.gridEntity = new pc.Entity('EditorGrid');
        this.gridEntity.addComponent('script');
        this.gridEntity.script!.create(Grid);
        this.gridEntity.setLocalScale(24, 24, 24);
        this.app.root.addChild(this.gridEntity);

        // Editor viewport camera
        this.editorCam = new pc.Entity('EditorCamera');
        this.editorCam.addComponent('camera', {
            clearColor: new pc.Color(0.08, 0.1, 0.14),
            farClip: 2000
        });
        this.editorCam.setPosition(6.5, 5, 9.5);
        this.editorCam.lookAt(0, 0.5, 0);
        this.editorCam.addComponent('script');
        this.editorCam.script!.create(CameraControls, {
            properties: { sceneSize: 10 }
        });
        this.app.root.addChild(this.editorCam);

        this.gizmoLayer = pc.Gizmo.createLayer(this.app);
        this.picker = new pc.Picker(this.app, 1, 1);
        this.rebuildGizmo();

        this.editCanvas.addEventListener('pointerdown', this.handlePointerDown);
        this.editCanvas.addEventListener('pointerup', this.handlePointerUp);

        this.app.start();
    }

    private rebuildGizmo() {
        this.gizmo?.destroy();
        const cam = this.editorCam.camera!;
        if (this.gizmoMode === 'translate') {
            this.gizmo = new pc.TranslateGizmo(cam, this.gizmoLayer);
        } else if (this.gizmoMode === 'rotate') {
            this.gizmo = new pc.RotateGizmo(cam, this.gizmoLayer);
        } else {
            this.gizmo = new pc.ScaleGizmo(cam, this.gizmoLayer);
        }
        this.gizmo.coordSpace = this.gizmoSpace;

        this.gizmo.on('pointer:down', (_x: number, _y: number, meshInstance?: pc.MeshInstance) => {
            this.onGizmoHandle = Boolean(meshInstance);
        });
        this.gizmo.on('transform:start', () => {
            if (this.editorCam.script) this.editorCam.script.enabled = false;
        });
        this.gizmo.on('transform:end', () => {
            if (this.editorCam.script) this.editorCam.script.enabled = true;
            if (this.selectedId) {
                const ent = this.entityById.get(this.selectedId);
                if (ent) {
                    const p = ent.getLocalPosition();
                    const r = ent.getLocalEulerAngles();
                    const s = ent.getLocalScale();
                    this.callbacks.onTransformChanged(
                        this.selectedId,
                        [roundNum(p.x), roundNum(p.y), roundNum(p.z)],
                        [roundNum(r.x), roundNum(r.y), roundNum(r.z)],
                        [roundNum(s.x), roundNum(s.y), roundNum(s.z)]
                    );
                }
            }
        });

        if (this.selectedId) {
            const target = this.entityById.get(this.selectedId);
            if (target) this.gizmo.attach(target);
        }
    }

    setGizmoMode(mode: GizmoMode) {
        if (this.gizmoMode === mode) return;
        this.gizmoMode = mode;
        this.rebuildGizmo();
    }

    setGizmoSpace(space: GizmoSpace) {
        this.gizmoSpace = space;
        if (this.gizmo) {
            this.gizmo.coordSpace = space;
        }
    }

    selectEntity(id: string | null) {
        this.selectedId = id;
        const target = id ? this.entityById.get(id) ?? null : null;
        if (target) {
            this.gizmo?.attach(target);
        } else {
            this.gizmo?.detach();
        }
    }

    focusEntity(id: string | null) {
        const target = id ? this.entityById.get(id) : null;
        const pos = target ? target.getPosition() : new pc.Vec3(0, 0.5, 0);
        const offset = new pc.Vec3(4.5, 3.2, 5.5);
        this.editorCam.setPosition(pos.x + offset.x, pos.y + offset.y, pos.z + offset.z);
        this.editorCam.lookAt(pos);
    }

    syncScene(scene: SceneData) {
        if (!this.app) return;

        // Clear gizmo attachment before rebuilding entities
        this.gizmo?.detach();
        this.sceneRoot.children.slice().forEach((c) => c.destroy());
        this.entityById.clear();
        this.loadedAssetPaths.clear();
        this.createdMaterials.splice(0).forEach((m) => m.destroy());

        // Apply scene environment settings to editor viewport
        const s = scene.settings;
        this.app.scene.ambientLight.set(s.ambientColor[0], s.ambientColor[1], s.ambientColor[2]);
        if (this.editorCam.camera) {
            this.editorCam.camera.clearColor = new pc.Color(s.skyColor[0], s.skyColor[1], s.skyColor[2]);
        }
        if (this.app.scene.fog) {
            const fogMap: Record<string, string> = {
                none: pc.FOG_NONE,
                linear: pc.FOG_LINEAR,
                exp: pc.FOG_EXP,
                exp2: pc.FOG_EXP2
            };
            this.app.scene.fog.type = (fogMap[s.fog] || pc.FOG_NONE) as typeof this.app.scene.fog.type;
            this.app.scene.fog.color.set(s.fogColor[0], s.fogColor[1], s.fogColor[2]);
            this.app.scene.fog.density = s.fogDensity ?? 0.015;
            this.app.scene.fog.start = s.fogStart ?? 10;
            this.app.scene.fog.end = s.fogEnd ?? 80;
        }

        // Create entities
        for (const data of scene.entities) {
            const ent = new pc.Entity(data.name);
            ent.enabled = data.enabled !== false;
            ent.setLocalPosition(data.position[0], data.position[1], data.position[2]);
            ent.setLocalEulerAngles(data.rotation[0], data.rotation[1], data.rotation[2]);
            ent.setLocalScale(data.scale[0], data.scale[1], data.scale[2]);
            this.entityById.set(data.id, ent);
            this.idByEntity.set(ent, data.id);
        }

        // Hierarchy
        for (const data of scene.entities) {
            const ent = this.entityById.get(data.id)!;
            const parent = data.parentId ? this.entityById.get(data.parentId) : null;
            (parent || this.sceneRoot).addChild(ent);
        }

        // Components (without executing user scripts in edit mode)
        const assetBaseUrl = getProjectFileUrl('assets/');
        for (const data of scene.entities) {
            const ent = this.entityById.get(data.id)!;
            this.applyEntityComponents(ent, data, assetBaseUrl);
        }

        if (this.selectedId && this.entityById.has(this.selectedId)) {
            this.gizmo?.attach(this.entityById.get(this.selectedId)!);
        }
    }

    private applyEntityComponents(ent: pc.Entity, data: EntityData, assetBaseUrl: string) {
        const comps = data.components || {};

        if (comps.light) {
            const l = comps.light;
            ent.addComponent('light', {
                enabled: l.enabled !== false,
                type: l.type ?? 'directional',
                color: new pc.Color(l.color[0], l.color[1], l.color[2]),
                intensity: l.intensity ?? 1.5,
                range: l.range ?? 20,
                castShadows: Boolean(l.castShadows),
                innerConeAngle: l.innerConeAngle ?? 40,
                outerConeAngle: l.outerConeAngle ?? 45
            });
            this.addEditorHelperMarker(ent, new pc.Color(1, 0.9, 0.3), 'sphere', 0.28);
        }

        if (comps.camera) {
            this.addEditorHelperMarker(ent, new pc.Color(0.35, 0.85, 1), 'box', 0.32);
        }

        if (comps.render) {
            const r = comps.render;
            if (r.type === 'asset' && r.assetPath) {
                const url = `${assetBaseUrl}${encodeURI(r.assetPath)}`;
                this.app.assets.loadFromUrl(url, 'container', (err, asset) => {
                    if (err || !asset?.resource) {
                        this.callbacks.onLog('error', `Failed to load GLB "${r.assetPath}": ${err}`);
                        return;
                    }
                    if (!this.entityById.has(data.id)) return;
                    const container = asset.resource as pc.ContainerResource;
                    const instance = container.instantiateRenderEntity({
                        castShadows: r.castShadows !== false,
                        receiveShadows: r.receiveShadows !== false
                    });
                    ent.addChild(instance);
                });
            } else if (r.type !== 'asset') {
                const mat = new pc.StandardMaterial();
                applyMaterialData(mat, r.material, this.app, assetBaseUrl);
                this.createdMaterials.push(mat);
                ent.addComponent('render', {
                    enabled: r.enabled !== false,
                    type: r.type,
                    material: mat,
                    castShadows: r.castShadows !== false,
                    receiveShadows: r.receiveShadows !== false
                });
            }
        }
    }

    private addEditorHelperMarker(parent: pc.Entity, color: pc.Color, shape: 'sphere' | 'box', size: number) {
        const helper = new pc.Entity('__editor_helper');
        const mat = new pc.StandardMaterial();
        mat.diffuse = color;
        mat.emissive = color.clone().mulScalar(0.5);
        mat.update();
        this.createdMaterials.push(mat);
        helper.addComponent('render', {
            type: shape,
            material: mat,
            castShadows: false,
            receiveShadows: false
        });
        helper.setLocalScale(size, size, size);
        parent.addChild(helper);
    }

    private handlePointerDown = (ev: PointerEvent) => {
        this.downX = ev.offsetX;
        this.downY = ev.offsetY;
    };

    private handlePointerUp = (ev: PointerEvent) => {
        const moved = Math.hypot(ev.offsetX - this.downX, ev.offsetY - this.downY);
        if (!this.onGizmoHandle && moved <= 4) {
            this.pickAt(ev.offsetX, ev.offsetY);
        }
        this.onGizmoHandle = false;
    };

    private async pickAt(x: number, y: number) {
        if (!this.app) return;
        const world = this.app.scene.layers.getLayerByName('World');
        if (!world) return;
        const w = Math.max(1, this.editCanvas.clientWidth);
        const h = Math.max(1, this.editCanvas.clientHeight);
        this.picker.resize(w, h);
        this.picker.prepare(this.editorCam.camera!, this.app.scene, [world]);
        const [hit] = await this.picker.getSelectionAsync(x, y);

        if (!hit) {
            this.callbacks.onSelect(null);
            return;
        }

        let cur: pc.GraphNode | null = 'node' in hit ? hit.node : hit.entity;
        while (cur) {
            if (cur instanceof pc.Entity && this.idByEntity.has(cur)) {
                this.callbacks.onSelect(this.idByEntity.get(cur)!);
                return;
            }
            cur = cur.parent;
        }
        this.callbacks.onSelect(null);
    }

    async enterPlayMode(scene: SceneData) {
        await this.exitPlayMode();
        this.editCanvas.style.display = 'none';

        this.playCanvas = document.createElement('canvas');
        this.playCanvas.className = 'play-canvas';
        this.playCanvas.tabIndex = 0;
        this.hostEl.appendChild(this.playCanvas);
        this.playCanvas.focus();

        this.playHandle = await bootStandaloneGame(this.playCanvas, scene, {
            assetBaseUrl: getProjectFileUrl('assets/'),
            scriptBaseUrl: getProjectFileUrl('scripts/'),
            onLog: this.callbacks.onLog
        });
    }

    async exitPlayMode() {
        if (this.playHandle) {
            this.playHandle.destroy();
            this.playHandle = null;
        }
        if (this.playCanvas) {
            this.playCanvas.remove();
            this.playCanvas = null;
        }
        this.editCanvas.style.display = 'block';
        this.app?.resizeCanvas();
    }

    destroy() {
        this.resizeObserver.disconnect();
        this.editCanvas.removeEventListener('pointerdown', this.handlePointerDown);
        this.editCanvas.removeEventListener('pointerup', this.handlePointerUp);
        this.gizmo?.destroy();
        this.picker?.destroy();
        this.createdMaterials.forEach((m) => m.destroy());
        this.app?.destroy();
    }
}

function roundNum(v: number): number {
    return Math.round(v * 1000) / 1000;
}
