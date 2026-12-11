import type { FloatNode } from "./types";
/**
 * 3D simplex noise (Ashima / Ian McEwan), -1..1. The chunk shaders' swell,
 * sway and water streaks all read it, and `simplexNoise3` in fluid-waves.ts
 * is its CPU twin (floats ride the swell the player sees), so the two must
 * agree to the bit pattern of the math: change neither alone.
 */
export declare const simplexNoise3Node: import("three/tsl").FnNode<[import("three").Vector3 | import("three/webgpu").Node<"vec3">], FloatNode>;
//# sourceMappingURL=noise.d.ts.map