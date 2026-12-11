import type { ChunkUniforms } from "./chunk-uniforms";
import type { BoolNode, FloatNode, Vec2Node } from "./types";
/**
 * The seam between the loaded chunks and the far layer (far-terrain-seam.ts):
 * over the outer half chunk of the loaded area chunk fragments yield pixels
 * to the far layer by an ordered dither, and the far layer draws exactly
 * those. Both read this, so they agree on every pixel.
 */
export declare function farSeam(u: Pick<ChunkUniforms, "farCoverMask" | "farCover" | "farSeam">): {
    dither: () => FloatNode;
    texelAt: (worldXz: Vec2Node) => Vec2Node;
    isInside: (texel: Vec2Node) => BoolNode;
    hard: (texel: Vec2Node) => FloatNode;
    weight: (texel: Vec2Node) => FloatNode;
    chunkYields: (worldXz: Vec2Node) => BoolNode;
};
export type FarSeamShading = ReturnType<typeof farSeam>;
//# sourceMappingURL=far-seam.d.ts.map