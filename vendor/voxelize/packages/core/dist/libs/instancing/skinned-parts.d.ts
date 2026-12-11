import * as THREE from "three/webgpu";
import { FacePainter, TexelDensity } from "./face-density";
export type Vec3Tuple = readonly [number, number, number];
/**
 * One box of a skinned body. Coordinates are mesh units with the entity's
 * origin at its feet, +y up and +z forward (the direction it faces); the
 * pool scales the whole mesh by the instance's size.
 *
 * Its index in the part list is its row in the part atlas.
 */
export interface SkinnedPart {
    /** The bone that moves this box (an index into the family's bones). */
    bone: number;
    /** Width (x), height (y), depth (z). */
    size: Vec3Tuple;
    /** Center of the box. */
    at: Vec3Tuple;
    /**
     * The joint the bone turns this box about (a hip, a neck). Every box on
     * one bone should share it. Defaults to the origin.
     */
    pivot?: Vec3Tuple;
    /**
     * The six faces' art: one CSS colour for every face, or a painter called
     * per face (0=+x, 1=-x, 2=+y, 3=-y, 4=+z front, 5=-z back) on a canvas
     * sized to the face at the atlas's texel density.
     */
    paint?: string | FacePainter;
}
/** Texels per block for part atlases built here, and the smallest face. */
export declare const DEFAULT_PART_TEXEL_DENSITY: TexelDensity;
/**
 * Bakes a part list into the geometry a {@link SkinnedInstancePool} draws:
 * every vertex carries its bone (`skinIndex`/`skinWeight`), its joint
 * (`pivotOffset`) and its atlas row (`partIndex`).
 *
 * @example
 * ```ts
 * const BONE = { BODY: 0, HEAD: 1 } as const;
 * const parts: SkinnedPart[] = [
 *   { bone: BONE.BODY, size: [0.6, 0.5, 0.9], at: [0, 0.55, 0], paint: "#8a6a4a" },
 *   { bone: BONE.HEAD, size: [0.4, 0.4, 0.4], at: [0, 0.8, 0.55],
 *     pivot: [0, 0.7, 0.4], paint: "#9b7b5a" },
 * ];
 * const geometry = buildSkinnedPartsGeometry(parts);
 * ```
 */
export declare function buildSkinnedPartsGeometry(parts: readonly SkinnedPart[]): THREE.BufferGeometry;
/**
 * Paints a part list's atlas: one row per part, six face cells per row,
 * every face at the same texels per block. Pair with
 * `atlasSurface(parts.length)`, the pool's default surface.
 */
export declare function paintSkinnedPartsAtlas(parts: readonly SkinnedPart[], density?: TexelDensity): THREE.CanvasTexture;
//# sourceMappingURL=skinned-parts.d.ts.map