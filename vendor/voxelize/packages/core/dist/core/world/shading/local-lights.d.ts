import type { LocalLightAirlight } from "../local-lights/airlight";
import { type LightClusterGrid } from "../local-lights/clustering";
import type { ChunkUniforms, TextureInput } from "./chunk-uniforms";
import type { BoolNode, FloatNode, Vec3Node, Vec4Node } from "./types";
export type LocalLightInputs = {
    grid: LightClusterGrid["uniforms"];
    shadow: {
        atlas: TextureInput;
        /** [atlas px, cell px, linear depth bias (blocks), normal bias (texels)] */
        params: Vec4Node & {
            value: unknown;
        };
        /** [pcf radius (texels), shadow strength, unused, unused] */
        params2: Vec4Node & {
            value: unknown;
        };
    };
    air: LocalLightAirlight["uniforms"];
};
/**
 * The clustered local lights (torches, lanterns, held lights) of one world.
 *
 * Record layout (one row per selected light, six RGBA32F texels):
 *   t0 = [x, y, z, range]
 *   t1 = [r*i, g*i, b*i, flags]   flags: 1 masked | 2 flicker | 4 shadowed | shape << 4
 *   t2 = spot [dir.xyz, cosOuter] / capsule [end offset.xyz, 0]
 *   t3 = [flickerSpeed, flickerAmplitude, flickerPhase, spotInvCosDelta]
 *        (the flicker terms are the CPU's; shaders read `flickerNow`, one
 *        row a light: this frame's [intensity scale, origin offset xyz])
 *   t4 = [shadow slot (-1 none), static face mask, dynamic face mask, near]
 *   t5 = [far, guard tanHalf, shadow fade weight, 0]
 *
 * Grid slots (R32UI): data row + 1 in the low byte (0 ends the cell's
 * list), the slot's fade weight in the high byte. Shadow lookup mirrors the
 * camera construction in `shadow-atlas.ts` (face bases, guard FOV); depth
 * compares run in linear light-space distance so bias is a world unit.
 */
export declare function localLightShading(u: LocalLightInputs, world: Pick<ChunkUniforms, "time" | "cameraSubmersion" | "cameraWaterPlaneY">): {
    surface: (pos: Vec3Node, normal: Vec3Node, flood: Vec3Node, slotLimit: number, useShadows: boolean, gate?: BoolNode | null, wrapFloor?: FloatNode | null) => {
        total: import("three/webgpu").VarNode<"vec3", import("three/webgpu").ConstNode<"vec3", import("three").Vector3>>;
        floodRemainder: import("three/webgpu").VarNode<"float", import("three/webgpu").ConstNode<"float", number>>;
        lightHue: import("three/webgpu").VarNode<"vec3", import("three/webgpu").ConstNode<"vec3", import("three").Vector3>>;
    };
    roomFill: import("three/tsl").FnNode<[import("three").Vector3 | import("three/webgpu").Node<"vec3">, import("three").Vector3 | import("three/webgpu").Node<"vec3">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, import("three").Vector3 | import("three/webgpu").Node<"vec3">], import("three/webgpu").VarNode<"vec3", import("three/webgpu").ConstNode<"vec3", import("three").Vector3>>>;
    specular: import("three/tsl").FnNode<[import("three").Vector3 | import("three/webgpu").Node<"vec3">, import("three").Vector3 | import("three/webgpu").Node<"vec3">, import("three").Vector3 | import("three/webgpu").Node<"vec3">, import("three").Vector3 | import("three/webgpu").Node<"vec3">], import("three/webgpu").VarNode<"vec3", import("three/webgpu").ConstNode<"vec3", import("three").Vector3>>>;
    debugColor: (pos: Vec3Node, base: Vec3Node, normal: Vec3Node, flood: Vec3Node, cluster: Vec3Node, remainder: FloatNode) => Vec3Node;
    isDebugging: import("three/webgpu").Node<"bool">;
    clusteredCount: import("./uniforms").ValueUniform<0>;
};
export type LocalLightShading = ReturnType<typeof localLightShading>;
//# sourceMappingURL=local-lights.d.ts.map