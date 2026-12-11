import type { FloatNode, Vec3Node } from "./types";
/**
 * Flood level (0..1 per channel) to light: brightness from the brightest
 * channel down the geometric per-level curve, hue from the channels' level
 * gaps (`BLOCK_LIGHT_TRANSFER.hueLevels`). A channel's share fades in over
 * its first level, and a channel that has run out borrows the hue of the
 * analytic lights around the fragment (`fill`, zero when there are none),
 * capped by what its gap still allows. The CPU twin is
 * `blockLightCurveRGB` (block-light-transfer.ts); change neither alone.
 */
export declare const blockLightCurveFilledNode: import("three/tsl").FnNode<[import("three").Vector3 | import("three/webgpu").Node<"vec3">, import("three").Vector3 | import("three/webgpu").Node<"vec3">], import("three/webgpu").Node<"vec3">>;
export declare const blockLightCurveNode: (level: Vec3Node) => Vec3Node;
export declare const blockLightCurve1Node: (level: FloatNode) => FloatNode;
/**
 * The stained glass's share of a lamp's analytic light at a fragment: the
 * flood's hue over the analytic hue, per channel (`analyticFilterTint`, its
 * CPU twin).
 */
export declare const analyticFilterTintNode: (flood: Vec3Node, hue: Vec3Node) => Vec3Node;
/** The ACES fit the chunk light multiplier is tone-mapped through. */
export declare const acesFitNode: <T extends FloatNode | Vec3Node>(x: T) => T;
/**
 * Windowed inverse square: a hot core of `kernelCoreRatio x range` that
 * fades evenly to zero at `range` (`localLightFalloff` is its CPU twin).
 * `d2` is the squared distance the core is measured with, which a ceiling
 * light flattens (`blockLightMountFade`).
 */
export declare const blockLightKernelFalloff: import("three/tsl").FnNode<[number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">], import("three/webgpu").Node<"float">>;
/**
 * 0 on a ceiling a light hangs just under (its falloff flattens there), 1
 * elsewhere (`BLOCK_LIGHT_TRANSFER.mountNear`/`mountFar`).
 */
export declare const blockLightMountFade: import("three/tsl").FnNode<[import("three").Vector3 | import("three/webgpu").Node<"vec3">, import("three").Vector3 | import("three/webgpu").Node<"vec3">], import("three/webgpu").Node<"float">>;
/**
 * Lamplight white balance: block light moves toward its own luminance by
 * `adaptation x torchDominance` before the warm tint, so a flame reads warm
 * rather than saturated (`blockLightAdaptNode` on the CPU).
 */
export declare const blockLightAdaptNode: (light: Vec3Node, torchDominance: FloatNode) => import("three/webgpu").Node<"vec3">;
export declare const luminance709: (color: Vec3Node) => FloatNode;
export declare const BLOCK_LIGHT_GAIN: 2.2;
/** The analytic kernel's core, as a fraction of a light's range. */
export declare const BLOCK_LIGHT_TRANSFER_KERNEL_CORE: 0.2;
//# sourceMappingURL=block-light.d.ts.map