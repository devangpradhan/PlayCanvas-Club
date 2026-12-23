import {
    BooleanInput,
    Button,
    ColorPicker,
    Container,
    Label,
    LabelGroup,
    NumericInput,
    Panel,
    SelectInput,
    SliderInput,
    TextInput,
    VectorInput
} from '@playcanvas/pcui';
import {
    createDefaultMaterial,
    type ColorTuple,
    type EntityData,
    type SceneData
} from '../shared/scene-schema';
import type { AssetInfo, ScriptInfo } from './api';

export interface InspectorCallbacks {
    onMutateScene: (recordHistory?: boolean) => void;
    onFocusEntity: (id: string) => void;
    onDuplicateEntity: (id: string) => void;
    onDeleteEntity: (id: string) => void;
    onEditScript: (scriptPath: string) => void;
}

export class InspectorPanel {
    readonly root: Container;
    private body: Container;
    private callbacks: InspectorCallbacks;

    constructor(callbacks: InspectorCallbacks) {
        this.callbacks = callbacks;
        this.root = new Container({ class: 'panel-col' });

        const header = new Container({ class: 'panel-header-bar' });
        header.append(new Label({ text: 'INSPECTOR', class: 'panel-heading' }));
        this.root.append(header);

        this.body = new Container({ class: 'inspector-scroll' });
        this.root.append(this.body);
    }

    render(scene: SceneData, selectedId: string | null, assets: AssetInfo[], scripts: ScriptInfo[]) {
        this.body.clear();
        const entity = selectedId ? scene.entities.find((e) => e.id === selectedId) ?? null : null;

        if (!entity) {
            this.renderSceneSettings(scene);
            return;
        }

        this.renderEntityInspector(scene, entity, assets, scripts);
    }

    private renderSceneSettings(scene: SceneData) {
        const info = new Label({
            text: 'No entity selected — editing Scene Settings',
            class: 'inspector-hint'
        });
        this.body.append(info);

        const envPanel = new Panel({ headerText: 'Environment & Lighting', collapsible: true });
        const s = scene.settings;

        const ambientPicker = new ColorPicker({ value: [...s.ambientColor, 1], channels: 3 });
        ambientPicker.on('change', (val: number[]) => {
            s.ambientColor = [val[0], val[1], val[2]];
            this.callbacks.onMutateScene(true);
        });
        envPanel.append(new LabelGroup({ text: 'Ambient Light', field: ambientPicker }));

        const skyPicker = new ColorPicker({ value: [...s.skyColor, 1], channels: 3 });
        skyPicker.on('change', (val: number[]) => {
            s.skyColor = [val[0], val[1], val[2]];
            this.callbacks.onMutateScene(true);
        });
        envPanel.append(new LabelGroup({ text: 'Sky Clear Color', field: skyPicker }));

        const fogType = new SelectInput({
            value: s.fog,
            options: [
                { t: 'None', v: 'none' },
                { t: 'Linear', v: 'linear' },
                { t: 'Exp', v: 'exp' },
                { t: 'Exp2', v: 'exp2' }
            ]
        });
        fogType.on('change', (val: string) => {
            s.fog = val as SceneData['settings']['fog'];
            this.callbacks.onMutateScene(true);
        });
        envPanel.append(new LabelGroup({ text: 'Fog Type', field: fogType }));

        const fogColor = new ColorPicker({ value: [...s.fogColor, 1], channels: 3 });
        fogColor.on('change', (val: number[]) => {
            s.fogColor = [val[0], val[1], val[2]];
            this.callbacks.onMutateScene(true);
        });
        envPanel.append(new LabelGroup({ text: 'Fog Color', field: fogColor }));

        const fogDensity = new NumericInput({ value: s.fogDensity, min: 0, max: 1, step: 0.005, precision: 4 });
        fogDensity.on('change', (val: number) => {
            s.fogDensity = val;
            this.callbacks.onMutateScene(true);
        });
        envPanel.append(new LabelGroup({ text: 'Fog Density', field: fogDensity }));

        this.body.append(envPanel);
    }

    private renderEntityInspector(scene: SceneData, entity: EntityData, assets: AssetInfo[], scripts: ScriptInfo[]) {
        // Entity Header
        const entPanel = new Panel({ headerText: 'Entity', collapsible: false });

        const nameInput = new TextInput({ value: entity.name });
        nameInput.on('change', (val: string) => {
            if (val.trim()) {
                entity.name = val.trim();
                this.callbacks.onMutateScene(true);
            }
        });
        entPanel.append(new LabelGroup({ text: 'Name', field: nameInput }));

        const enabledInput = new BooleanInput({ value: entity.enabled !== false });
        enabledInput.on('change', (val: boolean) => {
            entity.enabled = val;
            this.callbacks.onMutateScene(true);
        });
        entPanel.append(new LabelGroup({ text: 'Enabled', field: enabledInput }));

        const actionRow = new Container({ class: 'inspector-btn-row' });
        const focusBtn = new Button({ text: 'Focus (F)', class: 'compact-btn' });
        focusBtn.on('click', () => this.callbacks.onFocusEntity(entity.id));
        const dupBtn = new Button({ text: 'Duplicate', class: 'compact-btn' });
        dupBtn.on('click', () => this.callbacks.onDuplicateEntity(entity.id));
        const delBtn = new Button({ text: 'Delete', class: 'compact-btn-danger' });
        delBtn.on('click', () => this.callbacks.onDeleteEntity(entity.id));
        actionRow.append(focusBtn);
        actionRow.append(dupBtn);
        actionRow.append(delBtn);
        entPanel.append(actionRow);
        this.body.append(entPanel);

        // Transform
        const txPanel = new Panel({ headerText: 'Transform', collapsible: true });
        const posInput = new VectorInput({ dimensions: 3, value: entity.position, step: 0.1, precision: 3 });
        posInput.on('change', (v: number[]) => {
            entity.position = [v[0], v[1], v[2]];
            this.callbacks.onMutateScene(true);
        });
        txPanel.append(new LabelGroup({ text: 'Position', field: posInput }));

        const rotInput = new VectorInput({ dimensions: 3, value: entity.rotation, step: 1, precision: 2 });
        rotInput.on('change', (v: number[]) => {
            entity.rotation = [v[0], v[1], v[2]];
            this.callbacks.onMutateScene(true);
        });
        txPanel.append(new LabelGroup({ text: 'Rotation', field: rotInput }));

        const scaleInput = new VectorInput({ dimensions: 3, value: entity.scale, step: 0.1, precision: 3 });
        scaleInput.on('change', (v: number[]) => {
            entity.scale = [v[0], v[1], v[2]];
            this.callbacks.onMutateScene(true);
        });
        txPanel.append(new LabelGroup({ text: 'Scale', field: scaleInput }));
        this.body.append(txPanel);

        // Render Component
        if (entity.components.render) {
            this.renderMeshSection(entity, assets);
        }

        // Light Component
        if (entity.components.light) {
            this.renderLightSection(entity);
        }

        // Camera Component
        if (entity.components.camera) {
            this.renderCameraSection(entity);
        }

        // Scripts Component
        this.renderScriptsSection(entity, scripts);

        // Add Component Bar
        const addPanel = new Panel({ headerText: 'Add Component', collapsible: false });
        const addRow = new Container({ class: 'inspector-btn-row' });

        if (!entity.components.render) {
            const btn = new Button({ text: '+ Render', class: 'compact-btn' });
            btn.on('click', () => {
                entity.components.render = {
                    enabled: true,
                    type: 'box',
                    castShadows: true,
                    receiveShadows: true,
                    material: createDefaultMaterial()
                };
                this.callbacks.onMutateScene(true);
            });
            addRow.append(btn);
        }
        if (!entity.components.light) {
            const btn = new Button({ text: '+ Light', class: 'compact-btn' });
            btn.on('click', () => {
                entity.components.light = {
                    enabled: true,
                    type: 'point',
                    color: [1, 0.95, 0.85],
                    intensity: 1.5,
                    range: 12,
                    castShadows: false
                };
                this.callbacks.onMutateScene(true);
            });
            addRow.append(btn);
        }
        if (!entity.components.camera) {
            const btn = new Button({ text: '+ Camera', class: 'compact-btn' });
            btn.on('click', () => {
                entity.components.camera = {
                    enabled: true,
                    fov: 50,
                    nearClip: 0.1,
                    farClip: 1000,
                    clearColor: [0.07, 0.09, 0.13],
                    isMain: false
                };
                this.callbacks.onMutateScene(true);
            });
            addRow.append(btn);
        }
        if (addRow.dom.children.length > 0) {
            addPanel.append(addRow);
            this.body.append(addPanel);
        }
    }

    private renderMeshSection(entity: EntityData, assets: AssetInfo[]) {
        const r = entity.components.render!;
        const panel = new Panel({ headerText: 'Render & Material', collapsible: true });

        const typeSel = new SelectInput({
            value: r.type,
            options: [
                { t: 'Box', v: 'box' },
                { t: 'Sphere', v: 'sphere' },
                { t: 'Plane', v: 'plane' },
                { t: 'Cylinder', v: 'cylinder' },
                { t: 'Cone', v: 'cone' },
                { t: 'Capsule', v: 'capsule' },
                { t: '3D Model Asset (.glb)', v: 'asset' }
            ]
        });
        typeSel.on('change', (val: string) => {
            r.type = val as typeof r.type;
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'Mesh Type', field: typeSel }));

        if (r.type === 'asset') {
            const models = assets.filter((a) => a.ext === '.glb' || a.ext === '.gltf');
            const modelOpts = [{ t: '(None)', v: '' }, ...models.map((m) => ({ t: m.path, v: m.path }))];
            const assetSel = new SelectInput({ value: r.assetPath || '', options: modelOpts });
            assetSel.on('change', (val: string) => {
                r.assetPath = val || undefined;
                this.callbacks.onMutateScene(true);
            });
            panel.append(new LabelGroup({ text: 'GLB Asset', field: assetSel }));
        } else {
            const mat = r.material;

            const diffPicker = new ColorPicker({ value: [...mat.diffuse, 1], channels: 3 });
            diffPicker.on('change', (val: number[]) => {
                mat.diffuse = [val[0], val[1], val[2]] as ColorTuple;
                this.callbacks.onMutateScene(true);
            });
            panel.append(new LabelGroup({ text: 'Diffuse', field: diffPicker }));

            const em = mat.emissive ?? [0, 0, 0];
            const emPicker = new ColorPicker({ value: [em[0], em[1], em[2], 1], channels: 3 });
            emPicker.on('change', (val: number[]) => {
                mat.emissive = [val[0], val[1], val[2]] as ColorTuple;
                this.callbacks.onMutateScene(true);
            });
            panel.append(new LabelGroup({ text: 'Emissive', field: emPicker }));

            const metalSlider = new SliderInput({ value: mat.metalness ?? 0.1, min: 0, max: 1, precision: 2 });
            metalSlider.on('change', (val: number) => {
                mat.metalness = val;
                this.callbacks.onMutateScene(true);
            });
            panel.append(new LabelGroup({ text: 'Metalness', field: metalSlider }));

            const glossSlider = new SliderInput({ value: mat.gloss ?? 0.55, min: 0, max: 1, precision: 2 });
            glossSlider.on('change', (val: number) => {
                mat.gloss = val;
                this.callbacks.onMutateScene(true);
            });
            panel.append(new LabelGroup({ text: 'Glossiness', field: glossSlider }));

            const textures = assets.filter((a) => ['.png', '.jpg', '.jpeg', '.webp'].includes(a.ext));
            const texOpts = [{ t: '(None)', v: '' }, ...textures.map((t) => ({ t: t.path, v: t.path }))];
            const texSel = new SelectInput({ value: mat.diffuseMap || '', options: texOpts });
            texSel.on('change', (val: string) => {
                mat.diffuseMap = val || undefined;
                this.callbacks.onMutateScene(true);
            });
            panel.append(new LabelGroup({ text: 'Texture Map', field: texSel }));
        }

        const castSh = new BooleanInput({ value: r.castShadows !== false });
        castSh.on('change', (val: boolean) => {
            r.castShadows = val;
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'Cast Shadows', field: castSh }));

        const remBtn = new Button({ text: 'Remove Render', class: 'compact-btn-danger' });
        remBtn.on('click', () => {
            delete entity.components.render;
            this.callbacks.onMutateScene(true);
        });
        panel.append(remBtn);

        this.body.append(panel);
    }

    private renderLightSection(entity: EntityData) {
        const l = entity.components.light!;
        const panel = new Panel({ headerText: 'Light', collapsible: true });

        const typeSel = new SelectInput({
            value: l.type,
            options: [
                { t: 'Directional', v: 'directional' },
                { t: 'Point', v: 'point' },
                { t: 'Spot', v: 'spot' }
            ]
        });
        typeSel.on('change', (val: string) => {
            l.type = val as typeof l.type;
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'Light Type', field: typeSel }));

        const colPicker = new ColorPicker({ value: [...l.color, 1], channels: 3 });
        colPicker.on('change', (val: number[]) => {
            l.color = [val[0], val[1], val[2]];
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'Color', field: colPicker }));

        const intensity = new NumericInput({ value: l.intensity, min: 0, max: 20, step: 0.1, precision: 2 });
        intensity.on('change', (val: number) => {
            l.intensity = val;
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'Intensity', field: intensity }));

        if (l.type !== 'directional') {
            const range = new NumericInput({ value: l.range, min: 0.5, max: 200, step: 0.5, precision: 2 });
            range.on('change', (val: number) => {
                l.range = val;
                this.callbacks.onMutateScene(true);
            });
            panel.append(new LabelGroup({ text: 'Range', field: range }));
        }

        const castSh = new BooleanInput({ value: Boolean(l.castShadows) });
        castSh.on('change', (val: boolean) => {
            l.castShadows = val;
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'Cast Shadows', field: castSh }));

        const remBtn = new Button({ text: 'Remove Light', class: 'compact-btn-danger' });
        remBtn.on('click', () => {
            delete entity.components.light;
            this.callbacks.onMutateScene(true);
        });
        panel.append(remBtn);

        this.body.append(panel);
    }

    private renderCameraSection(entity: EntityData) {
        const c = entity.components.camera!;
        const panel = new Panel({ headerText: 'Camera', collapsible: true });

        const fov = new SliderInput({ value: c.fov, min: 15, max: 120, precision: 1 });
        fov.on('change', (val: number) => {
            c.fov = val;
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'FOV', field: fov }));

        const near = new NumericInput({ value: c.nearClip, min: 0.01, max: 50, step: 0.05, precision: 2 });
        near.on('change', (val: number) => {
            c.nearClip = val;
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'Near Clip', field: near }));

        const far = new NumericInput({ value: c.farClip, min: 10, max: 10000, step: 50, precision: 0 });
        far.on('change', (val: number) => {
            c.farClip = val;
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'Far Clip', field: far }));

        const ccPicker = new ColorPicker({ value: [...c.clearColor, 1], channels: 3 });
        ccPicker.on('change', (val: number[]) => {
            c.clearColor = [val[0], val[1], val[2]];
            this.callbacks.onMutateScene(true);
        });
        panel.append(new LabelGroup({ text: 'Clear Color', field: ccPicker }));

        const remBtn = new Button({ text: 'Remove Camera', class: 'compact-btn-danger' });
        remBtn.on('click', () => {
            delete entity.components.camera;
            this.callbacks.onMutateScene(true);
        });
        panel.append(remBtn);

        this.body.append(panel);
    }

    private renderScriptsSection(entity: EntityData, scripts: ScriptInfo[]) {
        const panel = new Panel({ headerText: 'Scripts', collapsible: true });
        const attached = entity.components.scripts ?? [];

        for (let i = 0; i < attached.length; i++) {
            const item = attached[i];
            const row = new Container({ class: 'script-attach-row' });
            row.append(new Label({ text: item.file, class: 'script-attach-name' }));
            const editBtn = new Button({ text: 'Edit', class: 'compact-btn' });
            editBtn.on('click', () => this.callbacks.onEditScript(item.file));
            const removeBtn = new Button({ text: 'X', class: 'compact-btn-danger' });
            removeBtn.on('click', () => {
                attached.splice(i, 1);
                entity.components.scripts = attached;
                this.callbacks.onMutateScene(true);
            });
            row.append(editBtn);
            row.append(removeBtn);
            panel.append(row);
        }

        if (scripts.length > 0) {
            const addRow = new Container({ class: 'script-attach-row' });
            const sel = new SelectInput({
                value: scripts[0].path,
                options: scripts.map((s) => ({ t: s.path, v: s.path }))
            });
            const addBtn = new Button({ text: '+ Attach', class: 'compact-btn' });
            addBtn.on('click', () => {
                const file = String(sel.value || '');
                if (!file) return;
                entity.components.scripts = entity.components.scripts ?? [];
                if (!entity.components.scripts.some((x) => x.file === file)) {
                    entity.components.scripts.push({ file, enabled: true });
                    this.callbacks.onMutateScene(true);
                }
            });
            addRow.append(sel);
            addRow.append(addBtn);
            panel.append(addRow);
        } else {
            panel.append(new Label({ text: 'No scripts in project yet (create one below).', class: 'inspector-hint' }));
        }

        this.body.append(panel);
    }
}
