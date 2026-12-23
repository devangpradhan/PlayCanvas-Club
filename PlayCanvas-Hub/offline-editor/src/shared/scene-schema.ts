export type Vec3Tuple = [number, number, number];
export type ColorTuple = [number, number, number];

export type PrimitiveShape = 'box' | 'sphere' | 'plane' | 'cylinder' | 'cone' | 'capsule';

export interface MaterialData {
    diffuse: ColorTuple;
    emissive?: ColorTuple;
    metalness?: number;
    gloss?: number;
    opacity?: number;
    diffuseMap?: string;
}

export interface RenderComponentData {
    enabled: boolean;
    type: PrimitiveShape | 'asset';
    assetPath?: string;
    castShadows: boolean;
    receiveShadows: boolean;
    material: MaterialData;
}

export interface LightComponentData {
    enabled: boolean;
    type: 'directional' | 'point' | 'spot';
    color: ColorTuple;
    intensity: number;
    range: number;
    castShadows: boolean;
    innerConeAngle?: number;
    outerConeAngle?: number;
}

export interface CameraComponentData {
    enabled: boolean;
    fov: number;
    nearClip: number;
    farClip: number;
    clearColor: ColorTuple;
    isMain: boolean;
}

export interface ScriptAttachmentData {
    file: string;
    enabled: boolean;
    attributes?: Record<string, string | number | boolean>;
}

export interface EntityData {
    id: string;
    name: string;
    enabled: boolean;
    parentId: string | null;
    position: Vec3Tuple;
    rotation: Vec3Tuple;
    scale: Vec3Tuple;
    tags?: string[];
    components: {
        render?: RenderComponentData;
        light?: LightComponentData;
        camera?: CameraComponentData;
        scripts?: ScriptAttachmentData[];
    };
}

export interface SceneSettings {
    ambientColor: ColorTuple;
    skyColor: ColorTuple;
    fog: 'none' | 'linear' | 'exp' | 'exp2';
    fogColor: ColorTuple;
    fogDensity: number;
    fogStart: number;
    fogEnd: number;
}

export interface SceneData {
    version: 1;
    name: string;
    settings: SceneSettings;
    entities: EntityData[];
}

export interface ProjectMeta {
    name: string;
    version: string;
    mainScene: string;
    createdAt: string;
}

export function createEntityId(): string {
    return `ent_${Math.random().toString(36).slice(2, 10)}`;
}

export function createDefaultMaterial(diffuse: ColorTuple = [0.85, 0.85, 0.88]): MaterialData {
    return {
        diffuse,
        emissive: [0, 0, 0],
        metalness: 0.1,
        gloss: 0.55,
        opacity: 1
    };
}

export function createPrimitiveEntity(shape: PrimitiveShape, name?: string): EntityData {
    const label = name || shape.charAt(0).toUpperCase() + shape.slice(1);
    const defaultColors: Record<PrimitiveShape, ColorTuple> = {
        box: [0.95, 0.42, 0.2],
        sphere: [0.22, 0.68, 0.95],
        plane: [0.25, 0.28, 0.33],
        cylinder: [0.35, 0.82, 0.52],
        cone: [0.98, 0.76, 0.22],
        capsule: [0.72, 0.48, 0.95]
    };
    const pos: Vec3Tuple = shape === 'plane' ? [0, 0, 0] : [0, 0.5, 0];
    const scale: Vec3Tuple = shape === 'plane' ? [14, 1, 14] : [1, 1, 1];
    return {
        id: createEntityId(),
        name: label,
        enabled: true,
        parentId: null,
        position: pos,
        rotation: [0, 0, 0],
        scale,
        components: {
            render: {
                enabled: true,
                type: shape,
                castShadows: shape !== 'plane',
                receiveShadows: true,
                material: createDefaultMaterial(defaultColors[shape])
            }
        }
    };
}

export function createDefaultScene(sceneName = 'main'): SceneData {
    return {
        version: 1,
        name: sceneName,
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
                    scripts: [
                        {
                            file: 'player-controller.js',
                            enabled: true
                        }
                    ]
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
                    scripts: [
                        {
                            file: 'rotator.js',
                            enabled: true
                        }
                    ]
                }
            }
        ]
    };
}
