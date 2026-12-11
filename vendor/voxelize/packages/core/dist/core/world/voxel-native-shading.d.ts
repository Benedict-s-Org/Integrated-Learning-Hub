import type { FloatNode, Vec2Node, Vec3Node } from "./shading/types";
/**
 * Shader helpers that keep procedural effects on the same grain as the
 * blocks around them: patterns that step in whole texels instead of sliding,
 * signals quantised into a few flat bands instead of smooth gradients, and
 * animation clocks that tick in frames instead of flowing. A scanline, a
 * pulse or a ripple built on these reads as pixel art beside a 16-texel
 * block; built on raw `sin` and `smoothstep` it reads as a render from a
 * different engine.
 *
 * TSL nodes (`*Node`), with a TypeScript twin of each for CPU-side effects
 * (a particle's stepped growth, a mesh's stepped scale) and for tests. The
 * two must agree: the tests pin the twin, and the twin pins the maths.
 */
/**
 * The centre of the texel `p` falls in, on a grid of `texelsPerUnit` texels
 * per world unit (16 is the block grain). Any float vector.
 */
export declare function snapToTexelNode<T extends FloatNode | Vec2Node | Vec3Node>(p: T, texelsPerUnit: FloatNode | number): T;
/**
 * `x` clamped to 0..1 and quantised to `steps` flat levels, 0 and 1
 * included (`steps` 2 is a hard threshold at one half).
 */
export declare function bandNode(x: FloatNode, steps: FloatNode | number): FloatNode;
/** A clock that holds each frame, for flip-book animation. */
export declare function stepTimeNode(t: FloatNode, framesPerSecond: FloatNode | number): FloatNode;
/** {@link snapToTexelNode}, for one axis. */
export declare function snapToTexel(p: number, texelsPerUnit: number): number;
/** {@link bandNode}'s twin. */
export declare function band(x: number, steps: number): number;
/** {@link stepTimeNode}'s twin. */
export declare function stepTime(t: number, framesPerSecond: number): number;
/**
 * Rounds a length up to whole texels, never below one: a mesh scaled
 * through this grows in visible steps of the grid rather than smoothly, and
 * a sliver never rounds away to nothing.
 */
export declare function snapLengthToTexels(length: number, texelsPerUnit: number): number;
//# sourceMappingURL=voxel-native-shading.d.ts.map