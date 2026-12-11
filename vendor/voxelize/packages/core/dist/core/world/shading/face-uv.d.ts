import type { Vec2Node, Vec3Node } from "./types";
/**
 * A greedy face's coordinates inside its atlas cell, from its normal and
 * its position (`local`, wrapped once per block for the texel, unwrapped
 * for the mip gradients). The chunk mesher lays a face's texture this way
 * (`greedyFaceUv` matches its corners' uvs), and the sun's coloured light
 * looks a face's texel up the same way where the sun ray through a
 * receiver crosses it (`sunTransmittance`).
 */
export declare function greedyFaceUv(normal: Vec3Node, local: Vec3Node): Vec2Node;
/**
 * The CPU twin of {@link greedyFaceUv}: a face's coordinates inside its
 * atlas cell (0..1 each) for a point `local` (already wrapped to 0..1 per
 * block) on a face with outward `normal`.
 */
export declare function greedyFaceUvCpu(normal: readonly [number, number, number], local: readonly [number, number, number]): [number, number];
//# sourceMappingURL=face-uv.d.ts.map