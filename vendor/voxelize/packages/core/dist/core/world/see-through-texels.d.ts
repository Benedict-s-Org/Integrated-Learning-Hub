import { BufferGeometry, type Material, Mesh, type Texture } from "three/webgpu";
/** Which kinds of texel a see-through surface's textures hold. */
export type TexelClasses = {
    /** Texels at or above the solid alpha: they hide what is behind them. */
    solid: boolean;
    /** Texels between the hole and solid alphas: they tint what is behind. */
    translucent: boolean;
};
/** The two alphas that sort a texel into a hole, a tint or a solid. */
export type TexelAlphaCuts = {
    /** Below this a texel is a hole: the see-through materials' alpha test. */
    hole: number;
    /** At or above this a texel is solid. */
    solid: number;
};
/** What a surface whose pixels cannot be read is taken to hold: both. */
export declare const UNREADABLE_TEXELS: Readonly<TexelClasses>;
export declare function classifyTexels(pixels: ArrayLike<number>, cuts: TexelAlphaCuts): TexelClasses;
export declare function mergeTexelClasses(into: TexelClasses, from: TexelClasses): TexelClasses;
/**
 * The RGBA8 pixels of an image a texture (or a keyframe) draws from, or null
 * when they cannot be read on the CPU: a video, an image still loading.
 */
export declare function readImagePixels(image: unknown): Uint8ClampedArray | null;
/** {@link classifyTexels} over a whole texture, cached per texture version. */
export declare function textureTexelClasses(texture: Texture | null | undefined, cuts: TexelAlphaCuts): TexelClasses;
/**
 * How a see-through mesh draws its texels when blended layers do not depend
 * on draw order:
 * - `as-is`: its material already draws every texel the right way: a cutout
 *   with no translucent texels writes depth for all of them, a blended
 *   surface with no solid ones blends all of them.
 * - `solid`: a blended surface whose texels are all solid draws as a cutout.
 * - `translucent`: a cutout whose kept texels are all translucent blends.
 * - `split`: solid texels draw with depth, translucent ones blend, from the
 *   same buffers in two draws.
 */
export type TexelPlan = "as-is" | "solid" | "translucent" | "split";
export declare function texelPlanOf(material: Pick<Material, "depthWrite">, classes: TexelClasses, canCut: boolean): TexelPlan;
/**
 * Whether a material can drop its solid texels after its alpha test: the
 * chunk material carries the cut (`cutsSolidTexels`); any other material
 * has no place for it.
 */
export declare function canCutSolidTexels(material: Material): material is import("./shading").ChunkMaterial;
export type TexelForks = {
    solid: Material;
    translucent: Material;
};
/**
 * A geometry drawing `source`'s buffers under a draw range of its own, with
 * the bounds the culling reads. Never dispose it on its own while `source`
 * lives: disposing a geometry frees its attributes' buffers, and these are
 * `source`'s.
 */
export declare function shareBuffers(source: BufferGeometry): BufferGeometry<import("three").NormalBufferAttributes, import("three").BufferGeometryEventMap>;
/**
 * Splits a see-through mesh's texels by their alpha (see {@link TexelPlan}).
 * Solid texels hide what is behind them, so they draw with the depth
 * writers, and the depth they leave hides the blended layers behind them;
 * translucent texels tint what is behind, so they blend and write nothing.
 * One material fork per side carries the cut, made once per material.
 */
export declare class SeeThroughTexelSplit {
    readonly cuts: TexelAlphaCuts;
    /** A copy of a material that keeps its live uniforms and textures. */
    private readonly fork;
    private readonly forks;
    private readonly layers;
    constructor(cuts: TexelAlphaCuts, 
    /** A copy of a material that keeps its live uniforms and textures. */
    fork: (material: Material) => Material);
    forksOf(material: Material): TexelForks;
    /**
     * Points `mesh` at the draws `plan` asks for, `base` being the material it
     * was built with. The child that draws translucent texels is made the
     * first time a split needs it and hidden, never disposed, when a later
     * plan does not: it draws from the mesh's own buffers.
     */
    apply(mesh: Mesh, base: Material, plan: TexelPlan): Mesh | null;
    /** Drops `material`'s forks: its shader changed, and they copied the old. */
    forget(material: Material): void;
    /** The child that draws `mesh`'s translucent texels, once one was made. */
    layerOf(mesh: Mesh): Mesh | null;
}
//# sourceMappingURL=see-through-texels.d.ts.map