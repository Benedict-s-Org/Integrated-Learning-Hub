import * as THREE from "three/webgpu";
import { EntitySurfaceOptions } from "./entity-surface";
import { EntityFaceShades, InstancedSkinnedMaterialOptions } from "./instanced-skinned-material";
export interface SkinnedTextureSource {
    acquire(family: string, variant: string, isBaby: boolean, build: () => THREE.Texture): THREE.Texture;
    key(family: string, variant: string, isBaby: boolean): string;
    isPoolOwned: boolean;
}
export declare const ownedTextureSource: SkinnedTextureSource;
export declare function setDefaultSkinnedTextureSource(source: SkinnedTextureSource): void;
/**
 * One family of GPU-instanced, bone-skinned entities: its variants, its
 * rig, and how to build each variant's geometry and texture. Adding a
 * variant is a row in `variants`; adding a family is one of these and a
 * {@link SkinnedInstancePool} over it.
 *
 * Geometry is one box per part, every vertex carrying `skinIndex` /
 * `skinWeight` (its bone), `pivotOffset` (the bone's pivot) and `partIndex`
 * (its row in the part atlas); see `buildSkinnedParts` for a builder that
 * writes all of them from a part list.
 */
export interface SkinnedFamilyConfig<TVariant extends string = string, TTexture extends THREE.Texture = THREE.Texture> {
    family: string;
    variants: readonly TVariant[];
    boneCount: number | ((variant: TVariant) => number);
    partCount: number;
    hasBabies: boolean;
    buildGeometry: (variant: TVariant, isBaby: boolean) => THREE.BufferGeometry;
    buildTexture: (variant: TVariant, isBaby: boolean) => TTexture;
    isBakeableVariant?: (variant: string) => boolean;
    surface?: (variant: TVariant, isBaby: boolean) => EntitySurfaceOptions;
    material?: (variant: TVariant, isBaby: boolean) => Partial<InstancedSkinnedMaterialOptions>;
    hasAlphaCutShadow?: (variant: TVariant) => boolean;
    emissive?: (variant: TVariant, isBaby: boolean) => number;
    rigInfo?: (variant: TVariant, isBaby: boolean, measured: SkinnedRigInfo) => object;
    hitEffectIntensity?: number;
    faceShades?: EntityFaceShades;
    textureSource?: SkinnedTextureSource;
}
export declare function familyBoneCount<TVariant extends string>(config: Pick<SkinnedFamilyConfig<TVariant>, "boneCount">, variant: TVariant): number;
export interface SkinnedRigInfo {
    type: string;
    boneCount: number;
    legLength: number | null;
    meshTop: number | null;
    reach: number;
}
/**
 * Renders every live instance of a {@link SkinnedFamilyConfig}: one
 * `InstancedMesh` per variant (and per baby variant), skinned on the GPU from
 * a flat bone texture, lit per instance, flashed red on a hit, and shadowed.
 *
 * Instances are addressed by the global slot `allocate` returns. Per frame:
 * `setInstanceMatrix` (the root transform), `setBoneMatrix` /
 * `setBoneMatrices` (each bone relative to its pivot), and
 * `setInstanceLightColor` (the voxel light at the instance). Once per
 * instance, `setInstanceTint` gives one individual its own colouring over
 * the variant's paint. Writes that do not change anything upload nothing.
 *
 * Implements `WarmablePool`, so an {@link InstancedEntityRoster} bakes every
 * variant before play begins.
 */
export declare class SkinnedInstancePool<TVariant extends string = string, TInfo extends SkinnedRigInfo = SkinnedRigInfo> extends THREE.Group {
    readonly config: SkinnedFamilyConfig<TVariant, THREE.Texture>;
    private variantPools;
    private globalSlotToVariant;
    private nextGlobalSlot;
    private maxInstancesPerVariant;
    private variants;
    private textureSource;
    private hitEffectIntensity;
    private warnedFullKeys;
    private zeroMatrix;
    constructor(config: SkinnedFamilyConfig<TVariant>, maxInstancesPerVariant?: number);
    private poolKey;
    private getOrCreateVariantPool;
    warmNextVariant(): boolean;
    peekNextVariantKey(): string | null;
    warmableVariantCount(): number;
    private initializeVariantPool;
    allocate(variant: TVariant, isBaby?: boolean): number;
    free(globalSlot: number): void;
    private warnFull;
    private updateMeshCount;
    private resolve;
    getInstanceFrame(globalSlot: number, matrix: THREE.Matrix4, bounds: THREE.Box3): boolean;
    getInstanceReach(globalSlot: number): number;
    setInstanceMatrix(globalSlot: number, matrix: THREE.Matrix4): void;
    setBoneMatrix(globalSlot: number, boneIndex: number, matrix: THREE.Matrix4): void;
    setBoneMatrices(globalSlot: number, matrices: THREE.Matrix4[]): void;
    markHit(globalSlot: number): void;
    setInstanceLightColor(globalSlot: number, r: number, g: number, b: number): void;
    setInstanceTint(globalSlot: number, r: number, g: number, b: number): void;
    setEmissive(globalSlot: number, value: number): void;
    update(_deltaTime: number, renderer: THREE.Renderer): void;
    getRigInfo(variant: TVariant, isBaby?: boolean): TInfo | undefined;
    getInstanceType(globalSlot: number): string | undefined;
    getActiveCount(): number;
    listVariantMeshes(): Map<string, THREE.InstancedMesh>;
    dispose(): void;
}
//# sourceMappingURL=skinned-instance-pool.d.ts.map