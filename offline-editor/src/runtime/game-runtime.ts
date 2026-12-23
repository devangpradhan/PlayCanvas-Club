import * as pc from 'playcanvas';
import type { EntityData, MaterialData, SceneData } from '../shared/scene-schema';

// Expose global pc namespace so user scripts work seamlessly without import maps
(globalThis as Record<string, unknown>).pc = pc;

export interface RuntimeOptions {
    assetBaseUrl?: string;
    scriptBaseUrl?: string;
    embeddedScripts?: Record<string, unknown>;
    onLog?: (level: 'info' | 'warn' | 'error', msg: string) => void;
}

export interface RunningGameHandle {
    app: pc.AppBase;
    destroy: () => void;
}

export function applyMaterialData(mat: pc.StandardMaterial, data: MaterialData, app: pc.AppBase, assetBaseUrl: string) {
    mat.diffuse.set(data.diffuse[0], data.diffuse[1], data.diffuse[2]);
    const em = data.emissive ?? [0, 0, 0];
    mat.emissive.set(em[0], em[1], em[2]);
    mat.metalness = data.metalness ?? 0.1;
    mat.useMetalness = true;
    mat.gloss = data.gloss ?? 0.55;
    mat.opacity = data.opacity ?? 1;
    mat.blendType = mat.opacity < 1 ? pc.BLEND_NORMAL : pc.BLEND_NONE;

    if (data.diffuseMap) {
        const url = `${assetBaseUrl}${encodeURI(data.diffuseMap)}`;
        app.assets.loadFromUrl(url, 'texture', (err, asset) => {
            if (!err && asset?.resource) {
                mat.diffuseMap = asset.resource as pc.Texture;
                mat.update();
            }
        });
    } else {
        mat.diffuseMap = null;
    }

    mat.update();
}

function applySceneSettings(app: pc.AppBase, scene: SceneData) {
    const s = scene.settings;
    app.scene.ambientLight.set(s.ambientColor[0], s.ambientColor[1], s.ambientColor[2]);
    if (app.scene.fog) {
        const fogMap: Record<string, string> = {
            none: pc.FOG_NONE,
            linear: pc.FOG_LINEAR,
            exp: pc.FOG_EXP,
            exp2: pc.FOG_EXP2
        };
        app.scene.fog.type = (fogMap[s.fog] || pc.FOG_NONE) as typeof app.scene.fog.type;
        app.scene.fog.color.set(s.fogColor[0], s.fogColor[1], s.fogColor[2]);
        app.scene.fog.density = s.fogDensity ?? 0.015;
        app.scene.fog.start = s.fogStart ?? 10;
        app.scene.fog.end = s.fogEnd ?? 80;
    }
}

export async function instantiateSceneIntoApp(
    app: pc.AppBase,
    scene: SceneData,
    options: RuntimeOptions = {}
): Promise<{ entityMap: Map<string, pc.Entity>; createdMaterials: pc.StandardMaterial[] }> {
    const assetBaseUrl = options.assetBaseUrl ?? '/project-files/assets/';
    const scriptBaseUrl = options.scriptBaseUrl ?? '/project-files/scripts/';
    const log = options.onLog ?? ((lvl, m) => console[lvl](m));

    applySceneSettings(app, scene);

    const entityMap = new Map<string, pc.Entity>();
    const createdMaterials: pc.StandardMaterial[] = [];

    // Pass 1: Create all entities
    for (const data of scene.entities) {
        const entity = new pc.Entity(data.name);
        entity.enabled = data.enabled !== false;
        entity.setLocalPosition(data.position[0], data.position[1], data.position[2]);
        entity.setLocalEulerAngles(data.rotation[0], data.rotation[1], data.rotation[2]);
        entity.setLocalScale(data.scale[0], data.scale[1], data.scale[2]);
        if (data.tags?.length) {
            entity.tags.add(...data.tags);
        }
        entityMap.set(data.id, entity);
    }

    // Pass 2: Build hierarchy
    for (const data of scene.entities) {
        const entity = entityMap.get(data.id)!;
        const parent = data.parentId ? entityMap.get(data.parentId) : null;
        if (parent) {
            parent.addChild(entity);
        } else {
            app.root.addChild(entity);
        }
    }

    // Pass 3: Attach components & load assets/scripts
    const scriptLoadPromises: Promise<void>[] = [];

    for (const data of scene.entities) {
        const entity = entityMap.get(data.id)!;
        const comps = data.components || {};

        if (comps.camera) {
            const c = comps.camera;
            const sky = scene.settings.skyColor;
            const cc = c.clearColor ?? sky;
            entity.addComponent('camera', {
                enabled: c.enabled !== false,
                fov: c.fov ?? 50,
                nearClip: c.nearClip ?? 0.1,
                farClip: c.farClip ?? 1000,
                clearColor: new pc.Color(cc[0], cc[1], cc[2])
            });
        }

        if (comps.light) {
            const l = comps.light;
            entity.addComponent('light', {
                enabled: l.enabled !== false,
                type: l.type ?? 'directional',
                color: new pc.Color(l.color[0], l.color[1], l.color[2]),
                intensity: l.intensity ?? 1.5,
                range: l.range ?? 20,
                castShadows: Boolean(l.castShadows),
                innerConeAngle: l.innerConeAngle ?? 40,
                outerConeAngle: l.outerConeAngle ?? 45
            });
        }

        if (comps.render) {
            const r = comps.render;
            if (r.type === 'asset' && r.assetPath) {
                const url = `${assetBaseUrl}${encodeURI(r.assetPath)}`;
                app.assets.loadFromUrl(url, 'container', (err, asset) => {
                    if (err || !asset?.resource) {
                        log('error', `Failed to load 3D asset "${r.assetPath}": ${err}`);
                        return;
                    }
                    const container = asset.resource as pc.ContainerResource;
                    const instance = container.instantiateRenderEntity({
                        castShadows: r.castShadows !== false,
                        receiveShadows: r.receiveShadows !== false
                    });
                    entity.addChild(instance);
                });
            } else if (r.type !== 'asset') {
                const mat = new pc.StandardMaterial();
                applyMaterialData(mat, r.material, app, assetBaseUrl);
                createdMaterials.push(mat);
                entity.addComponent('render', {
                    enabled: r.enabled !== false,
                    type: r.type,
                    material: mat,
                    castShadows: r.castShadows !== false,
                    receiveShadows: r.receiveShadows !== false
                });
            }
        }

        if (comps.scripts?.length) {
            entity.addComponent('script');
            for (const s of comps.scripts) {
                if (s.enabled === false || !s.file) continue;
                const p = (async () => {
                    try {
                        let ScriptClass: unknown = options.embeddedScripts?.[s.file];
                        if (!ScriptClass) {
                            const modUrl = `${scriptBaseUrl}${encodeURI(s.file)}?t=${Date.now()}`;
                            const mod = await import(/* @vite-ignore */ modUrl);
                            ScriptClass = mod.default ?? Object.values(mod)[0];
                        }
                        if (typeof ScriptClass === 'function') {
                            entity.script?.create(ScriptClass as typeof pc.Script, {
                                properties: s.attributes
                            });
                        } else {
                            log('warn', `Script "${s.file}" does not export a valid pc.Script class.`);
                        }
                    } catch (err) {
                        log('error', `Error loading script "${s.file}": ${err instanceof Error ? err.message : String(err)}`);
                    }
                })();
                scriptLoadPromises.push(p);
            }
        }
    }

    await Promise.all(scriptLoadPromises);
    return { entityMap, createdMaterials };
}

export async function bootStandaloneGame(
    canvas: HTMLCanvasElement,
    scene: SceneData,
    options: RuntimeOptions = {}
): Promise<RunningGameHandle> {
    const device = await pc.createGraphicsDevice(canvas);
    device.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const appOptions = new pc.AppOptions();
    appOptions.graphicsDevice = device;
    appOptions.keyboard = new pc.Keyboard(window);
    appOptions.mouse = new pc.Mouse(canvas);
    appOptions.componentSystems = [
        pc.RenderComponentSystem,
        pc.CameraComponentSystem,
        pc.LightComponentSystem,
        pc.ScriptComponentSystem
    ];
    appOptions.resourceHandlers = [
        pc.TextureHandler,
        pc.ContainerHandler,
        pc.ScriptHandler
    ];

    const app = new pc.AppBase(canvas);
    app.init(appOptions);
    app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    app.setCanvasResolution(pc.RESOLUTION_AUTO);

    const onResize = () => app.resizeCanvas();
    window.addEventListener('resize', onResize);

    const { createdMaterials } = await instantiateSceneIntoApp(app, scene, options);

    // Ensure at least one camera exists so Play Mode never shows a blank screen
    const hasCamera = scene.entities.some((e: EntityData) => e.components?.camera);
    if (!hasCamera) {
        const fallbackCam = new pc.Entity('Fallback Camera');
        fallbackCam.addComponent('camera', {
            clearColor: new pc.Color(0.07, 0.09, 0.13)
        });
        fallbackCam.setPosition(0, 3, 8);
        fallbackCam.lookAt(0, 0.5, 0);
        app.root.addChild(fallbackCam);
    }

    app.start();

    return {
        app,
        destroy: () => {
            window.removeEventListener('resize', onResize);
            createdMaterials.forEach((m) => m.destroy());
            app.destroy();
        }
    };
}
