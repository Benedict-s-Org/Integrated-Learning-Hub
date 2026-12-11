import type { ChunkUniforms } from "./chunk-uniforms";
import type { FloatNode, Vec3Node } from "./types";
/**
 * The march a water surface finds what it mirrors with: along the
 * reflected ray in world space, steps growing with distance, each projected
 * into the frame drawn before the water and tested against its depth.
 */
export declare const WATER_REFLECTION: Readonly<{
    /** Coarse steps; the first is `firstStep` blocks, each `growth` times the last. */
    steps: 22;
    firstStep: 0.5;
    growth: 1.24;
    /** Halvings between the last step in front and the first behind. */
    refineSteps: 5;
    /**
     * How far behind the frame's surface the ray may be and still count as
     * hitting it, in blocks plus a share of the step: thinner and the ray
     * slips between a tree's leaves; thicker and a trunk mirrors on the sky.
     */
    thickness: 0.9;
    thicknessPerStep: 0.6;
    /** The reflection fades over this much of the frame's edge (uv). */
    edgeFade: 0.07;
    /** And over the far part of the ray (blocks), where the march thins out. */
    rayFadeStart: 60;
    rayFadeEnd: 95;
    /** Surfaces this far (blocks) leave the march to the sky reflection. */
    surfaceFadeStart: 80;
    surfaceFadeEnd: 120;
}>;
export type WaterReflectionInputs = Pick<ChunkUniforms, "sceneColor" | "sceneDepth" | "waterDepthClip">;
/**
 * What the frame drawn before the water shows along `dir` from `origin`
 * (a point on the surface): its colour, and how much of the reflection it
 * is (0 where the ray leaves the frame, finds nothing, or runs far).
 * Samples at level 0 only, so it may run in any control flow.
 */
export declare function marchWaterReflection(c: WaterReflectionInputs, origin: Vec3Node, dir: Vec3Node, surfaceDistance: FloatNode): {
    color: Vec3Node;
    weight: FloatNode;
};
//# sourceMappingURL=water-reflection.d.ts.map