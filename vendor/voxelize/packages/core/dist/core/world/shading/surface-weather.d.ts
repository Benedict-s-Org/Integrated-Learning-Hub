import { type SurfaceWeatherUniforms } from "../surface-weather";
import type { ChunkUniforms } from "./chunk-uniforms";
import type { FloatNode, Vec2Node, Vec3Node, Vec4Node } from "./types";
/** `surfaceWeatherHash2` on the CPU: one value per unit cell of `p`. */
export declare const weatherHash2: import("three/tsl").FnNode<[import("three").Vector2 | import("three/webgpu").Node<"vec2">], import("three/webgpu").Node<"float">>;
/** `surfaceWeatherHash3` on the CPU. */
export declare const weatherHash3: import("three/tsl").FnNode<[import("three").Vector3 | import("three/webgpu").Node<"vec3">], import("three/webgpu").Node<"float">>;
/** Value noise on the integer lattice (`surfaceWeatherNoise`). */
export declare const weatherNoise: import("three/tsl").FnNode<[import("three").Vector2 | import("three/webgpu").Node<"vec2">], import("three/webgpu").Node<"float">>;
/**
 * The surface-weather shading of one world, over its uniforms: wet ground,
 * rain pocks and rings near the player, the coat on the far layer.
 */
export declare function surfaceWeather(u: SurfaceWeatherUniforms & Pick<ChunkUniforms, "skyFogDimension" | "skyFogOffset" | "skyFogMiddleColor" | "skyFogTopColor" | "skyFogExponent">): {
    sample: (xz: Vec2Node) => Vec4Node;
    above: (xz: Vec2Node, y: FloatNode, lineCode: FloatNode) => import("three/webgpu").Node<"float">;
    skyAlong: (dir: Vec3Node) => Vec3Node;
    wetAlbedo: (albedo: Vec3Node, wet: FloatNode) => Vec3Node;
    faceWet: (normal: Vec3Node) => FloatNode;
    pock: (texel: Vec2Node, seconds: FloatNode, chance: FloatNode) => FloatNode;
    rings: import("three/tsl").FnNode<[import("three").Vector2 | import("three/webgpu").Node<"vec2">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">], import("three/webgpu").VarNode<"vec3", import("three/webgpu").ConstNode<"vec3", import("three").Vector3>>>;
    farAlbedo: (albedo: Vec3Node, p: Vec3Node, normal: Vec3Node, footprint: FloatNode) => Vec3Node;
    /** Whether any weather term is live: all zero skips every one. */
    isActive: import("three/webgpu").Node<"bool">;
    pockMean: number;
};
export type SurfaceWeatherShading = ReturnType<typeof surfaceWeather>;
//# sourceMappingURL=surface-weather.d.ts.map