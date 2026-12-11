import { Color, NodeMaterial, type Texture, Vector2, Vector4 } from "three/webgpu";
import type { SurfaceWeatherUniforms } from "../surface-weather";
import type { ChunkUniforms, ShaderLightingUniforms } from "./chunk-uniforms";
import { type SkyFogInputs } from "./sky-fog";
/**
 * Everything the far layer reads from the world: the chunks' sky fog and
 * daylight, their seam (written by the far layer), their weather, and the
 * chunk water's sky and tint.
 */
export type FarTerrainSharedUniforms = SkyFogInputs & SurfaceWeatherUniforms & Pick<ChunkUniforms, "sunlightIntensity" | "minLightLevel" | "baseAmbient" | "faceShades" | "farCoverMask" | "farCover" | "farSeam"> & Pick<ShaderLightingUniforms, "sunDirection" | "sunColor" | "ambientColor" | "skyTopColor" | "skyMiddleColor" | "waterFresnelStrength" | "waterTint" | "waterLookMirror" | "celestialDirection" | "directSunlight">;
/**
 * The chunk fragment's daylight terms for an open face in full sun (no
 * shadow, no occlusion, no block light), as the numbers both shaders use.
 * The chunk material (chunk-material.ts) is the source of truth;
 * far-terrain.test.ts reads both and fails when either side changes alone.
 */
export declare const CHUNK_DAYLIGHT: {
    /** `max(rawNdotL * 0.85 + 0.15, 0)`: the wrapped sun. */
    readonly sunWrap: {
        readonly scale: 0.85;
        readonly bias: 0.15;
    };
    /** `smoothstep(0.75, 0.95, texLuma)`: how bright a texture counts as. */
    readonly brightTexture: {
        readonly from: 0.75;
        readonly to: 0.95;
    };
    /** `mix(1, 0.7, isBrightTex)`: the sun a bright texture keeps. */
    readonly brightTextureSun: 0.7;
    /** `ambientColor * 0.4`: the sky ambient a face looking down gets. */
    readonly groundAmbient: 0.4;
    /** `mix(0.72, 1, shadow)`: the sky ambient a shaded face keeps. */
    readonly shadedAmbient: 0.72;
    /** `ambientColor * 0.04 * (1 - shadow)`: light bounced into shade. */
    readonly bounce: 0.04;
    /** `vec3(0.025, 0.03, 0.04) * sunVisibility`: starlight under open sky. */
    readonly starlight: readonly [0.025, 0.03, 0.04];
    /** Daylight white balance. */
    readonly daylightBalance: readonly [1, 1, 1];
    /** The ACES fit `(x (2.51 x + 0.03)) / (x (2.43 x + 0.59) + 0.14)`. */
    readonly toneMap: {
        readonly a: 2.51;
        readonly b: 0.03;
        readonly c: 2.43;
        readonly d: 0.59;
        readonly e: 0.14;
    };
};
/**
 * The chunk water's Fresnel on a top face, as the numbers both shaders use;
 * far-terrain.test.ts fails when either side changes alone.
 */
export declare const CHUNK_WATER_FRESNEL: {
    base: number;
    max: number;
};
/**
 * How much of its tint the chunk water's colour takes with distance, on a
 * top face where the vertical term is 0: `near` up close, toward `far` as
 * `1 - exp(-distance * perBlock)` grows, scaled by `reach`.
 */
export declare const CHUNK_WATER_TINT: {
    readonly near: 0.1;
    readonly far: 0.28;
    readonly perBlock: 0.008;
    readonly reach: 0.72;
};
/** `seaLevel` of a world with no far water. */
export declare const FAR_NO_SEA = -1000000000;
/** The far layer's own uniforms, written by `FarTerrain`. */
export declare function createFarTerrainUniforms(textures: {
    layers: Texture;
    materials: Texture;
    shadow: Texture;
    depth: Texture;
    look: Texture;
}): {
    /** The block faces' 16x16 texels, one layer each. */
    layers: import("three/webgpu").TextureNode<"vec4">;
    /** Per class: three texels of layer codes and cover shares. */
    materials: import("three/webgpu").TextureNode<"vec4">;
    /** Per texel, the height the sun's line through the far land stands at. */
    shadowMap: import("three/webgpu").TextureNode<"vec4">;
    /** (origin x, origin z, blocks per texel, texels); texels 0 for none. */
    shadowWindow: import("./uniforms").ValueUniform<Vector4>;
    /** Per texel, the sea's depth under the far water plane (/ DEPTH_RANGE). */
    depthMap: import("three/webgpu").TextureNode<"vec4">;
    depthWindow: import("./uniforms").ValueUniform<Vector4>;
    /** Per texel of the depth map's window, the water's regional look
     * (premultiplied RGBA, a chunk's `waterTints` encoding). */
    lookMap: import("three/webgpu").TextureNode<"vec4">;
    /** Past this far from `ringCenter` the layer draws nothing. */
    ringOuter: import("./uniforms").ValueUniform<0>;
    ringCenter: import("./uniforms").ValueUniform<Vector2>;
    /** The outer band (start, end) across which the layer thins into the fog. */
    farEdge: import("./uniforms").ValueUniform<Vector2>;
    seabedColor: import("./uniforms").ValueUniform<Color>;
    waterColor: import("./uniforms").ValueUniform<Color>;
    /**
     * The mean of the water block's own texture (linear): what turned water
     * takes its brightness from, as the chunk water does from its texture.
     * `waterColor` until the materials name a fluid.
     */
    waterTexture: import("./uniforms").ValueUniform<Color>;
    /** The far water plane's y; far below any land where there is none. */
    seaLevel: import("./uniforms").ValueUniform<-1000000000>;
    /**
     * How far under the top of its top block water's surface lies: a lake's
     * level is its water top (a whole block) less this.
     */
    waterDip: import("./uniforms").ValueUniform<0.125>;
};
export type FarTerrainUniforms = ReturnType<typeof createFarTerrainUniforms>;
/**
 * The land: each face's block picked from the class table by what the
 * face is (a top picks one of its flat covers per cell, a wall shows the
 * strata down from its column's ground, a crown its leaves), with the
 * climate tint on the faces that take it. A cell of `step` blocks wears
 * its block's 16 texels across the whole cell, as one big block: a cell
 * subtends about the same angle at every level (far-terrain-lod), so the
 * texels stay a pixel or two wide out to the reach instead of filtering
 * down to the face's mean, and the distant land keeps its pixel grain.
 */
export declare function createFarLandMaterial(shared: FarTerrainSharedUniforms, u: FarTerrainUniforms): NodeMaterial;
/**
 * The far water plane: the deep water no far floor stands under. It writes
 * the farthest depth, so every floor under the sea draws over it (see
 * {@link farSea}); its depth comes from the far tiles' own floor heights,
 * for the tiles that build no floor.
 */
export declare function createFarWaterMaterial(shared: FarTerrainSharedUniforms, u: FarTerrainUniforms, depthRange: number): NodeMaterial;
/**
 * The floor under the far water, for the chunk water to see through. Where
 * the loaded chunks end over open water, a view into their water runs out
 * of their floor before it reaches the bottom: the chunk water composites
 * what is behind it (its refraction capture), and there the far layer had
 * nothing, so a band of sky tinted blue ran along the loaded edge, as wide
 * as the water is deep and the view is low. This plane, past the loaded
 * chunks and deep enough for any sea the depth map holds, is that floor:
 * the seabed's colour, lit as the chunks light an open floor in sun. Seen
 * through the far sea's own surface it is that sea's deep floor
 * ({@link farSea}), and from under the water (where the far layer is fog
 * anyway) it draws nothing.
 */
export declare function createFarSeabedMaterial(shared: FarTerrainSharedUniforms, u: FarTerrainUniforms): NodeMaterial;
//# sourceMappingURL=far-terrain.d.ts.map