/**
 * The far layer's materials as GPU data: one texture-array layer per block
 * face the materials name, and per class a row of layer indices and shares
 * the fragment shader reads to paint each face (far-terrain.ts). Pure: the
 * caller uploads the arrays.
 */
import type { FarFaceLook, FarFaceSide, FarTerrainMaterial, FarTerrainTree } from "./far-terrain-tiles";
/** Texels per side of every layer: one block face of pixel art. */
export declare const FAR_LAYER_SIZE = 16;
/** Texels of the class table per class row (see FarMaterialTable). */
export declare const FAR_MATERIAL_TEXELS = 3;
/** Added to a layer index in the class table when its face takes the tint. */
export declare const FAR_TINTED_LAYER = 1000;
/**
 * Added to a class's top layer index when that top is a fluid's surface (a
 * lake or river standing above the far sea): the shader draws it as water.
 */
export declare const FAR_FLUID_LAYER = 2000;
/**
 * Per class `FAR_MATERIAL_TEXELS` RGBA texels, row-major by class:
 * 0. top layer, then up to three flat cover layers (-1 for none);
 * 1. the flat covers' cumulative shares, then the side block's depth;
 * 2. the cap (the top block's side), side and deep layers, and the
 *    underside layer.
 * The materials' classes come first, then one per tree species from
 * `treeClass` on: its leaves on top and underneath, its log for walls.
 * A layer index carries `FAR_TINTED_LAYER` when its face takes the tint,
 * and a class's top layer `FAR_FLUID_LAYER` when it is a fluid's surface.
 */
export type FarMaterialTable = {
    classes: number;
    /** The class of the first tree species. */
    treeClass: number;
    /** RGBA float texels, `FAR_MATERIAL_TEXELS` per class. */
    table: Float32Array;
    /** `FAR_LAYER_SIZE`² RGBA8 sRGB texels per layer, bottom row first. */
    layers: Uint8Array;
    layerCount: number;
};
export type FarFaceKey = `${number}:${FarFaceSide}` | `${number}:${FarFaceSide}:${number}`;
/** The key a block face's look is kept under, by the stage that picks it. */
export declare function farFaceKey(block: number, side: FarFaceSide, stage?: number): FarFaceKey;
/**
 * Every face a set of materials and tree species paints with, once each, as
 * the block, its side and the stage that picks its look.
 */
export declare function farMaterialFaces(materials: readonly FarTerrainMaterial[], trees?: readonly FarTerrainTree[]): [number, FarFaceSide, number][];
/**
 * One face's texels as a `FAR_LAYER_SIZE` layer: box-filtered in linear
 * light when larger, nearest when smaller, rows flipped so the image's top
 * is the layer's top. See-through texels (a leaf's gaps) keep their
 * transparency in alpha, the share of the texel the face covers, for a
 * crown to see into; their colour is a darker shade of the face's own, as
 * the inside of a canopy looks, for the faces drawn opaque and for the
 * mips, which average it in.
 */
export declare function farLayerTexels(look: FarFaceLook, out: Uint8Array, offset: number): void;
/**
 * The table and layers for `materials` and the tree species, with `look`
 * resolving each face farMaterialFaces names. A material's covers are flat
 * covers the shader dithers in per block, the first three by share.
 */
export declare function buildFarMaterialTable(materials: readonly FarTerrainMaterial[], look: (block: number, side: FarFaceSide, stage: number) => FarFaceLook, trees?: readonly FarTerrainTree[]): FarMaterialTable;
/**
 * A palette as materials: one solid layer per class and no covers, then a
 * last class for floating land with `skyTop` on top and `skySide` around.
 */
export declare function farPaletteTable(palette: ArrayLike<number>, skyTop?: readonly [number, number, number], skySide?: readonly [number, number, number]): FarMaterialTable;
//# sourceMappingURL=far-terrain-materials.d.ts.map