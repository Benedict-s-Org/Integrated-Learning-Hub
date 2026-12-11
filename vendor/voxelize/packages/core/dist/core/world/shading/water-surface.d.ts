import type { BlendedPassInputs } from "./chunk-material";
import type { ChunkUniforms, ShaderLightingUniforms } from "./chunk-uniforms";
import type { ChunkVaryings } from "./chunk-vertex";
import type { LocalLightShading } from "./local-lights";
import type { SkyFogShading } from "./sky-fog";
import type { SurfaceWeatherShading } from "./surface-weather";
import type { FloatNode, Vec3Node, Vec4Node } from "./types";
export type WaterSurfaceInputs = {
    v: ChunkVaryings;
    /** The water's texture as lit like any face (outgoingLight). */
    lit: Vec3Node;
    /** The texture alpha after the alpha test. */
    alpha: FloatNode;
    totalLight: Vec3Node;
    shadow: FloatNode;
    sunExposure: FloatNode;
    voxelLight: Vec4Node;
};
export type WaterSurfaceDeps = {
    chunk: ChunkUniforms;
    lighting: ShaderLightingUniforms;
    sky: SkyFogShading;
    weather: SurfaceWeatherShading;
    local: LocalLightShading;
    /**
     * Shade continuously in world space (`renderEffects.smoothWater`): no
     * step per 1/16-block texel in the ripples, the Snell window, the rain
     * rings, the reflection's strength or the sun's glint. A program of its
     * own; without it the water builds exactly as before.
     */
    isSmooth?: boolean;
    /**
     * The order-independent pass the water draws in (its phase and the
     * separating surface: the depth of the water near the panes). While the
     * pass splits at that surface, the frame the water reads lacks what draws
     * after it (glass standing above this water, solid ice among it), so the
     * refraction reads only pixels this surface covers.
     */
    blended?: BlendedPassInputs | null;
};
/**
 * The normal a fluid face takes its light by (the chunk lighting's sun,
 * sky and face shade; the water's own reflection keeps the face's normal).
 * Water sloping down to a lower level is the face of the falling body, the
 * same water as the wall it runs into, so it is lit as that wall: its
 * normal laid level, by how far it is a slope (`spillSlopeOf`). Lit as its
 * own facet, each fold of a cascade (the triangles a surface takes where a
 * corner drops to the next level) turned to the sun and the sky that the
 * walls beside it turn from: lighter triangles among the walls, N.L 0.87
 * against 0.31 at midday, read as faces missing. A level surface and a wall
 * keep their own normal, and from under the water every face does.
 */
export declare const waterLightNormalNode: import("three/tsl").FnNode<[number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">], import("three/webgpu").Node<"vec3">>;
/**
 * How much a water face is water running over an edge, 0..1 (see
 * `WATER_OPTICS.spillAlpha`): a wall in the air (`sideFace`, not a tank
 * window `isPane`) or a surface sloping down to a lower level (normal y
 * inside `spillSlope`), seen from the air. A level surface, a window and
 * anything seen from under the water are not.
 */
export declare const waterSpillNode: import("three/tsl").FnNode<[number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">], import("three/webgpu").Node<"float">>;
/**
 * The fluid branch of the chunk shading: the water surface seen from the
 * air (ripples, flow, reflection, glint, refraction through the floor, a
 * tank window's run of water) and from below (the Snell window), with the
 * water's own absorption on top. Discards the faces water should not show.
 */
export declare function waterSurface(deps: WaterSurfaceDeps): {
    prepare: (v: ChunkVaryings) => {
        layers: {
            uv: import("three/webgpu").VarNode<"vec2", import("three/webgpu").Node<"vec2">>;
            dx: import("three/webgpu").VarNode<"vec2", import("three/webgpu").Node<"vec2">>;
            dy: import("three/webgpu").VarNode<"vec2", import("three/webgpu").Node<"vec2">>;
            bump: number;
        }[];
    };
    shade: (inputs: WaterSurfaceInputs, prepared: ReturnType<(v: ChunkVaryings) => {
        layers: {
            uv: import("three/webgpu").VarNode<"vec2", import("three/webgpu").Node<"vec2">>;
            dx: import("three/webgpu").VarNode<"vec2", import("three/webgpu").Node<"vec2">>;
            dy: import("three/webgpu").VarNode<"vec2", import("three/webgpu").Node<"vec2">>;
            bump: number;
        }[];
    }>) => {
        color: import("three/webgpu").VarNode<"vec3", import("three/webgpu").ConvertNode<"vec3">>;
        alpha: import("three/webgpu").VarNode<"float", import("three/webgpu").ConvertNode<"float">>;
    };
};
export type WaterSurfaceShading = ReturnType<typeof waterSurface>;
//# sourceMappingURL=water-surface.d.ts.map