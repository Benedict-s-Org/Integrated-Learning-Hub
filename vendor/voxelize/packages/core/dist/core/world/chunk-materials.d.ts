import { type Color, type Material, type Matrix4, Texture } from "three/webgpu";
import { Coords3 } from "../../types";
import { Block } from "./block";
import { ChunkRenderer } from "./chunk-renderer";
import { Registry } from "./registry";
import { ChunkMaterial, type ChunkMaterialOptions, type ChunkShadingInputs, isChunkMaterial } from "./shading/chunk-material";
import { type AtlasFilteringMode } from "./textures";
export { ChunkMaterial, isChunkMaterial };
export declare const SHARED_OPAQUE_MATERIAL_KEY = "shared-opaque";
export declare const SHARED_CUTOUT_MATERIAL_KEY = "shared-cutout";
export declare const SHARED_CUTOUT_PLANT_MATERIAL_KEY = "shared-cutout-plant";
export declare const SHARED_CUTOUT_CUBE_MATERIAL_KEY = "shared-cutout-cube";
/**
 * Every tufted block's tufts ({@link Block.tufts}): one double-sided cutout
 * material on the atlas, so the mesher lays each tuft quad once and a chunk's
 * tufts of every species are one batch.
 */
export declare const SHARED_TUFTS_MATERIAL_KEY = "shared-tufts";
/**
 * What the chunk material factory needs from the world: the renderer that
 * owns the material registry, and the shading inputs every chunk material
 * of the world reads alike.
 */
export interface ChunkMaterialHost {
    chunkRenderer: ChunkRenderer;
    shadingInputs: ChunkShadingInputs;
    hasCustomBlockMaterial(id: number): boolean;
    options: {
        textureUnitDimension: number;
        chunkSize: number;
        maxHeight: number;
        subChunks: number;
        swayProfileCapacity: number;
        blockTextureFiltering: AtlasFilteringMode;
    };
}
export declare function isSharedOpaqueMaterialBlock(block: Block): boolean;
/** Below this texel alpha a see-through chunk material discards the texel. */
export declare const SEE_THROUGH_ALPHA_TEST = 0.1;
/**
 * How a shared cutout bucket draws its texels. A closed cutout cube (a leaf
 * canopy, `isClosedCutoutCube`) draws in the opaque pass: a texel stands, at
 * full alpha, once it clears half coverage, or it is cut. Blended, a far or
 * grazing leaf face sampled a mip whose holes averaged its alpha down to a
 * half, and that half-alpha film read as plastic wrap over the canopy, the
 * sky pale through every side face. A tile's own texels are all 0 or 255,
 * so up close the cut is the tile's; at a distance the half-coverage test
 * keeps about as many texels as the tile has, so the canopy keeps its gaps.
 * The other cutouts (plants, light-attenuating panes) keep blending at
 * `SEE_THROUGH_ALPHA_TEST`.
 */
export declare function sharedCutoutBlending(isClosedCube: boolean): {
    transparent: boolean;
    alphaTest: number;
};
/**
 * A material of its own with the same program, inputs and per-material
 * values, for a block or face that is about to diverge from the one it
 * shared.
 */
export declare function forkChunkMaterial(material: ChunkMaterial): ChunkMaterial;
/** The bucket materials many blocks draw with at once. */
export declare const SHARED_CHUNK_MATERIAL_KEYS: readonly ["shared-opaque", "shared-cutout", "shared-cutout-plant", "shared-cutout-cube", "shared-tufts"];
/**
 * Why a face-level shader customization must not go ahead, or null when it
 * may. A face that is neither independent nor isolated draws with its
 * block's material, and for a block in a shared bucket that is the bucket's:
 * a shader set there replaces the shader of every block in the bucket. Per
 * stage faces of one cross-plant block once rewrote the shared plant
 * material that way, so every plant swayed with that one block's profile
 * and the per-block sway table went unread.
 */
export declare function sharedFaceCustomizationError(blockName: string, faceName: string | null, material: Material, materials: ReadonlyMap<string, Material>): Error | null;
/**
 * A voxel box's own copy of a chunk material: every live uniform and the
 * atlas shared, so it draws with the program the chunks compiled, but its
 * greedy faces read their texels through `frame` (`VoxelBoxTexelFrame`), so
 * they ride the box. Its draws count as `material`'s, so a face texture
 * animated from that material's draws still advances.
 */
export declare function forkVoxelBoxMaterial(material: ChunkMaterial, frame: {
    readonly value: Matrix4;
}): ChunkMaterial;
/**
 * Whether a block's geometry is drawn into the sun's shadow maps. The block
 * may say so itself (`castsShadow`); otherwise the rule of thumb: solids
 * and light-attenuating cutouts (leaves) cast, fluids and clear see-through
 * blocks (glass, barriers) do not.
 */
export declare function blockCastsShadow(block: Pick<Block, "castsShadow" | "isFluid" | "isSeeThrough" | "lightAttenuation">): boolean;
/**
 * The shared bucket a depth-writing cutout block collapses into, or `null`
 * for blocks that keep a per-id material. Plants live apart from leaves so
 * the plant-radius culling can hide a section's plants without taking its
 * canopy down, and because the two halves disagree on shadow casting
 * (`skipShadow` is a material property). Standalone cutouts that neither
 * sway nor attenuate light — doors, decor — stay per-id: folding them in
 * would silently change their shadow behavior.
 */
export declare function sharedCutoutMaterialKeyFor(block: Block): string | null;
/**
 * Whether a cutout is a closed unit cube that meshes the faces between
 * same-id neighbours to a depth (`standaloneFaceDepth`), like a leaf canopy
 * whose inner layers show through its holes. Such a block draws
 * single-sided: every plane between two of them carries two faces back to
 * back, and drawn double-sided both would show from either side and fight
 * over one depth. Single-sided, each side of the plane sees only the face
 * turned toward it, and the voxel the camera stands in shows none of its
 * own. The mesher lays an inward copy of every face such a block turns to
 * empty space, so its surface still shows from inside (the mesher's
 * `is_cutout_mass`; the two must agree).
 */
export declare function isClosedCutoutCube(block: Block): boolean;
export declare function makeChunkMaterialKey(world: {
    getBlockById(id: number): Block;
    hasCustomBlockMaterial(id: number): boolean;
}, id: number, faceName?: string, voxel?: Coords3): string;
/**
 * A chunk material of `kind` reading the world's shading inputs, with the
 * unknown-texture checker until a texture is assigned.
 */
export declare function makeChunkMaterial(world: ChunkMaterialHost, options?: ChunkMaterialOptions): ChunkMaterial;
/**
 * Whether a face carries a whole texture of its own instead of a slot in the
 * shared atlas. Independent faces own one per block face; isolated faces own
 * one per voxel, plus the face-keyed default below for when there is no
 * voxel to ask (a held block, a drop, an inventory thumbnail).
 */
export declare function isOwnTextureFace(face: Block["faces"][0]): boolean;
/**
 * The texture an own-texture face should carry for `source`. Block art is
 * pixel art, so a texture minted here samples the way the atlas does. Mint
 * one per material rather than sharing: the sharing that matters — one GPU
 * upload per image — already happens at the texture's source.
 */
export declare function makeOwnFaceTexture(source: Color | HTMLImageElement | Texture): Texture;
/** Point an own-texture face's material at `texture`. */
export declare function setOwnFaceTexture(material: ChunkMaterial, texture: Texture): void;
/**
 * Turns each fluid chunk material to the side the camera sees it from: the
 * back while the camera is under water, so the water's surface shows from
 * below, the front otherwise. Only a fluid that counts as water turns. Lava
 * seen from under water is still the top of a lava pool, and drawn by its
 * back it vanished, leaving the floor under it.
 */
export declare function setFluidMaterialSides(materials: Iterable<Material>, isCameraUnderwater: boolean, isWater: (blockId: number) => boolean): void;
export declare function loadChunkMaterials(world: ChunkMaterialHost & {
    registry: Registry;
    getBlockById(id: number): Block;
}): Promise<void>;
//# sourceMappingURL=chunk-materials.d.ts.map