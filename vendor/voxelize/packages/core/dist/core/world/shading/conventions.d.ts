import type { FloatNode, Vec2Node, Vec3Node } from "./types";
/**
 * Clip-space depth (`clip.z / clip.w` of a projection three built for the
 * renderer) to the 0..1 a depth texture stores: WebGPU's clip depth already
 * is it, WebGL's runs -1..1. Picked when the shader is built, by the backend
 * it is built for.
 */
export declare const clipDepthTo01: (z: FloatNode) => FloatNode;
/**
 * Normalized device xy (-1..1, y up) to the uv a render target's texture is
 * read at: WebGPU's v runs down from the top row, where NDC y = 1 lands.
 * (Under the WebGL backend three flips render-target uvs back itself.)
 */
export declare const ndcToTargetUv: (ndc: Vec2Node) => Vec2Node;
/**
 * A uv laid out the GL way on a render target (v up from the bottom row,
 * as a viewport's y is), in the convention texture reads take.
 */
export declare const glUvToTargetUv: (uv: Vec2Node) => Vec2Node;
/**
 * Perspective depth (0..1, as stored) back to the distance along the view
 * axis, for a camera with these clip planes. The same expression holds for
 * WebGL's and WebGPU's projections: both store `far (z - near) / (z (far -
 * near))`.
 */
export declare const perspectiveDepthToViewZ: (depth: FloatNode, near: FloatNode, far: FloatNode) => FloatNode;
/**
 * A render target's texture uv (v down from the top row) back to
 * normalized device xy (-1..1, y up): the inverse of {@link ndcToTargetUv}.
 */
export declare const targetUvToNdc: (uv: Vec2Node) => Vec2Node;
/**
 * The flat face's normal at a fragment, from how its world position moves
 * across the screen, turned toward the camera. The raw cross product's sign
 * follows the screen's y (up under WebGL, down under WebGPU), so it is
 * oriented by the view instead. Take it in uniform control flow: it is a
 * derivative.
 */
export declare const screenFaceNormal: (worldPosition: Vec3Node) => Vec3Node;
//# sourceMappingURL=conventions.d.ts.map