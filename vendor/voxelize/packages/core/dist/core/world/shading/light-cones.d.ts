import { type LightConeUniforms } from "../light-cones";
import type { Vec3Node } from "./types";
/**
 * The light cones (flashlights, headlights) of one world: what they light
 * on a surface, and the glow a beam scatters toward the eye through the air
 * or water it crosses.
 */
export declare function lightConeShading(u: LightConeUniforms): {
    surface: import("three/tsl").FnNode<[import("three").Vector3 | import("three/webgpu").Node<"vec3">, import("three").Vector3 | import("three/webgpu").Node<"vec3">], import("three/webgpu").VarNode<"vec3", import("three/webgpu").ConstNode<"vec3", import("three").Vector3>>>;
    scatter: import("three/tsl").FnNode<[import("three").Vector3 | import("three/webgpu").Node<"vec3">, import("three").Vector3 | import("three/webgpu").Node<"vec3">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">], import("three/webgpu").VarNode<"vec3", import("three/webgpu").ConstNode<"vec3", import("three").Vector3>>>;
    applyScatter: (color: Vec3Node, worldPosition: Vec3Node) => Vec3Node;
    entityLit: (light: Vec3Node, worldPosition: Vec3Node) => Vec3Node;
};
export type LightConeShading = ReturnType<typeof lightConeShading>;
//# sourceMappingURL=light-cones.d.ts.map