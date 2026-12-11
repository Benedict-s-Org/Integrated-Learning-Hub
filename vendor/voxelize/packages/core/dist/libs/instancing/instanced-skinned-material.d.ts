import * as THREE from "three/webgpu";
import { type EntityShadowUniforms } from "../../core/world/entity-shadow-uniforms";
import { type LightConeUniforms } from "../../core/world/light-cones";
import { type SkyFogInputs } from "../../core/world/shading/sky-fog";
import { type Vec4Node } from "../../core/world/shading/types";
export type EntityFaceShades = readonly [
    number,
    number,
    number,
    number,
    number,
    number
];
export declare const DEFAULT_ENTITY_FACE_SHADES: EntityFaceShades;
export interface InstancedSkinnedMaterialOptions {
    map?: THREE.Texture;
    color?: THREE.Color;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    depthWrite?: boolean;
    useFaceUV?: boolean;
    atlasGridCols?: number;
    atlasGridRows?: number;
    partCount?: number;
    receiveShadows?: boolean;
    useVertexColor?: boolean;
    /**
     * One face of one part that glows at full albedo when an instance's
     * `instanceEmissive` attribute is set (e.g. a headlight lens).
     * Face indices follow `faceIndexOf`: 0=+x, 1=-x, 2=+y, 3=-y, 4=+z, 5=-z.
     */
    emissiveFace?: {
        partIndex: number;
        faceIndex: number;
        color: THREE.Color;
    };
    /**
     * Whether the material reads the live world's atmosphere (fog, sky fog,
     * underwater submersion, light cones). In-world entities want true;
     * offscreen studio renders (portraits, thumbnails) want false, or a bake
     * taken while the camera is underwater ships tinted forever. The local
     * fallback values are neutral at portrait range.
     *
     * It also decides the shadow inputs: bound materials share the one
     * {@link sharedEntityShadowUniforms} block the world lighting is copied
     * into once a frame; studio materials share one never-updated block of
     * their own, so a portrait renderer never binds the world's shadow maps.
     */
    isEnvironmentBound?: boolean;
    /**
     * Slack in blocks around the drawn geometry's bounding sphere, which
     * bounds each instance's own body for its shadows: room for limbs that
     * swing past their rest pose and for the body's own shadow imprint, which
     * is redrawn only every few frames as it moves. Defaults to
     * {@link ENTITY_SHADOW_SELF_BOUNDS_MARGIN}.
     */
    shadowSelfBoundsMargin?: number;
    /** Per-axis face brightness; {@link DEFAULT_ENTITY_FACE_SHADES} if unset. */
    faceShades?: EntityFaceShades;
}
/** {@link InstancedSkinnedMaterialOptions.shadowSelfBoundsMargin}'s default. */
export declare const ENTITY_SHADOW_SELF_BOUNDS_MARGIN = 0.15;
/**
 * The live world's atmosphere for entity materials: its sky fog, the
 * camera's water, and the light cones. The same nodes the chunks read.
 */
export type EntityFogUniforms = SkyFogInputs & {
    lightCones: LightConeUniforms;
};
/** The world whose atmosphere entity materials made from now on read. */
export declare function setSharedEntityFogUniforms(fog: EntityFogUniforms): void;
/** The live world's atmosphere, or null before any world set it. */
export declare function sharedEntityFog(): EntityFogUniforms | null;
/**
 * The page's light cones (the shared entity block's), for a material
 * outside the instanced pools that shades with them. Before any world has
 * set them, a cone-less stand-in, so a warmup builds the same program.
 */
export declare function sharedLightCones(): LightConeUniforms;
/**
 * Which cell of a part atlas a face is painted in: the arithmetic of the
 * fragment graph (`setupDiffuseColor`), in plain numbers so it can be held
 * to what an inexact rasterizer hands it. `partIndex` is the varying as it
 * arrives, which may be a hair off the whole number the vertices gave.
 */
export declare function atlasCellOf(partIndex: number, faceIndex: number, columns: number): {
    row: number;
    col: number;
};
/** The arithmetic of `tintPigment`, for tests and offline previews. */
export declare function tintPigmentOf(rgb: readonly [number, number, number], tint: readonly [number, number, number]): [number, number, number];
/**
 * Every instanced, skinned entity (creatures, boats, drops): bones from a
 * shared texture, each instance's light, tint, hit flash and emissive face
 * from its own attributes, the body's face atlas, and the world's sun shadow,
 * cones and fog. Its program is one per option set; what varies per
 * material is uniform.
 */
export declare class InstancedSkinnedMaterial extends THREE.NodeMaterial {
    static get type(): string;
    shadowUniforms: EntityShadowUniforms;
    boneTexture: THREE.DataTexture;
    boneTextureWidth: number;
    boneTextureHeight: number;
    bonesPerInstance: number;
    /** The drawn geometry's bounding sphere, which bounds each body. */
    readonly shadowSelfSphere: THREE.Vector4;
    shadowSelfBoundsMargin: number;
    colorMap: THREE.Texture;
    readonly tint: THREE.Color;
    opacityValue: number;
    readonly hitColor: THREE.Color;
    maxBrightness: number;
    receiveShadowsValue: number;
    readonly atlasGrid: THREE.Vector2;
    /** +x, +y, +z and -x, -y, -z face brightness (`faceShades`). */
    readonly faceShadesPositive: THREE.Vector3;
    readonly faceShadesNegative: THREE.Vector3;
    /** (part, face) of the emissive face (`emissiveFace`). */
    readonly emissiveFace: THREE.Vector2;
    readonly emissiveColor: THREE.Color;
    readonly perDrawNode: THREE.ConstNode<"float", number>;
    private shadowSelfGeometry;
    /** Set while building: setupModelViewProjection runs after setupPosition. */
    private hasPartIndex;
    private readonly options;
    private readonly atmosphere;
    constructor(boneTexture: THREE.DataTexture, boneTextureWidth: number, boneTextureHeight: number, bonesPerInstance: number, options?: InstancedSkinnedMaterialOptions);
    customProgramCacheKey(): string;
    setupPosition(builder: THREE.NodeBuilder): THREE.AttributeNode<"vec3">;
    /**
     * Parts of one body sit a hair apart or swing through each other, and two
     * nearly coplanar faces flicker as depth precision and pose change: a few
     * depth steps per part give every such pair a fixed winner.
     */
    setupModelViewProjection(): ReturnType<THREE.NodeMaterial["setupModelViewProjection"]>;
    setupDiffuseColor(): void;
    setupLighting(): THREE.Node<"vec3">;
    setupOutput(builder: THREE.NodeBuilder, outputNode: Vec4Node): THREE.Node;
    /**
     * Bounds every instance by the geometry about to be drawn: its bounding
     * sphere, in the space the instance matrix carries into the world. three
     * keeps the sphere on the geometry, so this measures once per geometry.
     */
    onBeforeRender(_renderer: unknown, _scene: THREE.Scene, _camera: THREE.Camera, geometry: THREE.BufferGeometry): void;
    setMaxBrightness(maxBrightness: number): void;
    updateBoneTexture(texture: THREE.DataTexture): void;
    setReceiveShadows(receive: boolean): void;
    /** The face atlas (`options.map`), swapped in place. */
    setColorMap(map: THREE.Texture): void;
}
/**
 * The depth an instanced, skinned body casts into the sun's cascades: the
 * same skinning, depth alone. With `alphaCutMap` (an atlas the mesh's uvs
 * address directly), empty texels cast nothing, so a cut-out fin shadows
 * as its outline rather than its bounding quad.
 */
export declare class InstancedSkinnedDepthMaterial extends THREE.NodeMaterial {
    static get type(): string;
    boneTexture: THREE.DataTexture;
    boneTextureWidth: number;
    readonly alphaCutMap: THREE.Texture | null;
    readonly perDrawNode: THREE.ConstNode<"float", number>;
    constructor(boneTexture: THREE.DataTexture, boneTextureWidth: number, _boneTextureHeight: number, alphaCutMap?: THREE.Texture);
    customProgramCacheKey(): string;
    setupPosition(builder: THREE.NodeBuilder): THREE.AttributeNode<"vec3">;
    updateBoneTexture(texture: THREE.DataTexture): void;
}
//# sourceMappingURL=instanced-skinned-material.d.ts.map