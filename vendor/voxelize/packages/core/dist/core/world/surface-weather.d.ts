import { Color, DataTexture, Vector3, Vector4 } from "three/webgpu";
/**
 * Weather on surfaces: what rain and snow leave on the world, drawn by the
 * terrain shaders themselves. Rain darkens open ground (matte: wet soil
 * reads darker, never glossy), and pocks open ground with pixel splashes and
 * still water with rings while it falls. Snow near the
 * player is the host's to lay as blocks; only the far layer, which has no
 * blocks to lay it on, wears a coat that grows from patches to white.
 *
 * The host drives it with a handful of uniforms (`SurfaceWeatherUniforms`)
 * the chunk materials and the far layer read alike. At their
 * defaults (all of `surfaceWeather` zero) every term is skipped by a uniform
 * branch, so a world without weather renders exactly as before and pays
 * nothing.
 *
 * Every ground effect lives on the 1/16 block texel grid, so it belongs to
 * the block art, and every per-texel pattern hands over to its average as
 * texels shrink under a pixel, so the distance never sparkles.
 */
/** Texels per block side: the grid every ground effect snaps to. */
export declare const SURFACE_WEATHER_TEXELS = 16;
/** The tuning of every surface-weather term, shared by the shading and its CPU twins. */
export declare const SURFACE_WEATHER: {
    /** World normal y over which a face counts as facing up. */
    readonly upFrom: 0.55;
    readonly upTo: 0.9;
    /** Albedo scale of fully wet porous ground, and its saturation lift. */
    readonly wetDarken: 0.65;
    readonly wetSaturation: 0.15;
    /** Wetness a wall keeps, and what facing into the wind adds. */
    readonly sideWet: 0.25;
    readonly windwardWet: 0.6;
    /** The coat's drift field: two octaves (blocks per cell), weights, contrast. */
    readonly driftScaleLarge: 3.5;
    readonly driftScaleSmall: 1.3;
    readonly driftWeightLarge: 0.7;
    readonly driftContrast: 1.45;
    /**
     * Half-width of the coat's drift edge; the even speckle a fresh coat
     * starts with (single texels, the first minute); and the coat past which
     * the drifts begin to fill.
     */
    readonly driftSoftness: 0.12;
    readonly coatSpeckle: 0.2;
    readonly driftStart: 0.2;
    /**
     * The share of ground the coat covers on average at coat `c`, as
     * `speckle + (1 - speckle) smoothstep(from, to, drifts)` (fit to the drift
     * field, within about 1%): what a coat seen from too far to resolve its
     * drifts is drawn as.
     */
    readonly coatMean: {
        readonly from: -0.02;
        readonly to: 1.04;
    };
    /** Blocks per pixel over which the drift patches hand over to their mean. */
    readonly driftFadeFrom: 0.35;
    readonly driftFadeTo: 1;
    /** The roughening of the snow line, blocks: two octaves of (cell, swing). */
    readonly lineJitterLarge: {
        readonly cell: 23;
        readonly swing: 6;
    };
    readonly lineJitterSmall: {
        readonly cell: 7;
        readonly swing: 2;
    };
    /** The default half-width of the band the coat fades in over, blocks. */
    readonly lineBand: 6.25;
    /**
     * Drop pocks: texels per cell side (one splash at a time per cell), slots
     * per second per cell, the share of slots that splash at full rain, and
     * each frame's end (seconds) and brightness: a dot, a plus, a faint ring.
     */
    readonly pockCellTexels: 4;
    readonly pockRate: 0.8;
    readonly pockChance: 0.6;
    readonly pockFrames: readonly [0.04, 0.09, 0.15];
    readonly pockWeights: readonly [1, 0.8, 0.35];
    /** What a pock adds: this much of the sky's light, and of the ground's own. */
    readonly pockSky: 0.35;
    readonly pockGround: 0.35;
    /** Pixels per texel over which a pock hands over to its average shimmer. */
    readonly pockFadeFrom: 0.8;
    readonly pockFadeTo: 2;
    /**
     * Rain rings on still water: three layers of one-block cells,
     * a ring's life (s), its widest radius (blocks), the wave's sharpness
     * (radians per block), the share of slots that ring, the slope it tilts
     * the surface by, and the distance (blocks) it fades over.
     */
    readonly ringLayers: 3;
    readonly ringLife: 0.75;
    readonly ringRadius: 0.3;
    readonly ringSharpness: 45;
    readonly ringChance: 0.7;
    readonly ringSlope: 0.25;
    readonly ringFadeFrom: 14;
    readonly ringFadeTo: 36;
    /** How far a ring's crest lifts the water toward the sky it mirrors. */
    readonly ringCrest: 0.3;
};
/** A 1x1 map holding nothing: no coat, no wetness. */
export declare function makeSurfaceWeatherMap(data?: Uint8Array, width?: number, height?: number): DataTexture;
/**
 * The defaults: everything off. The host writes them; the chunk materials
 * and the far layer read the same nodes.
 * - `surfaceWeather` x: rain falling now, 0..1 (pocks on open ground, rings
 *   on open water); y, z: wetness and the far layer's coat gains, 0..1,
 *   each multiplying its channel of `surfaceWeatherMap`. All zero skips
 *   every term.
 * - `surfaceWeatherMap`: RGBA8, linear filtered: r coat, g wetness, b unused,
 *   a the coat line (see `surfaceWeatherLine`).
 * - `surfaceWeatherWindow`: `(x0, z0, 1 / width, 1 / depth)` in blocks: the
 *   map's uv is `(xz - (x0, z0)) * (1 / width, 1 / depth)`.
 * - `surfaceWeatherLine`: `(offset, scale, halfBand, unused)`: the coat line
 *   sits at `offset + a * scale`; the coat fades in, and wetness, pocks and
 *   rings fade out, across `line ± halfBand`.
 * - `surfaceCoatColor`: the far layer's coat colour (linear).
 * - `surfaceWind`: `(dirX, dirZ, strength 0..1, unused)`: walls facing into
 *   it get a little wetter.
 */
export declare function createSurfaceWeatherUniforms(): {
    surfaceWeather: import("./shading").ValueUniform<Vector3>;
    surfaceWeatherMap: import("three/webgpu").TextureNode<"vec4">;
    surfaceWeatherWindow: import("./shading").ValueUniform<Vector4>;
    surfaceWeatherLine: import("./shading").ValueUniform<Vector4>;
    surfaceCoatColor: import("./shading").ValueUniform<Color>;
    surfaceWind: import("./shading").ValueUniform<Vector4>;
};
export type SurfaceWeatherUniforms = ReturnType<typeof createSurfaceWeatherUniforms>;
/**
 * Colour the far layer's coat as a face's texels average (`pixels`, RGBA
 * bytes as the atlas holds them), so distant snow matches the blocks laid
 * near the player. Returns false, keeping the colour, while the texels are
 * not readable yet.
 */
export declare function applySurfaceCoatFace(uniforms: Pick<SurfaceWeatherUniforms, "surfaceCoatColor">, pixels: ArrayLike<number> | null): boolean;
/**
 * How far a chunk material takes the weather (`uSurfaceResponse`, per
 * material): its wetness. Zero skips the material entirely.
 */
export declare const SURFACE_RESPONSE: {
    /** Solid ground and everything drawn like it. */
    readonly solid: 1;
    /** Leaves and other cutouts. */
    readonly cutout: 1;
    /** Blended see-through blocks (glass): never darkened. */
    readonly seeThrough: 0;
    /** Fluids: their own rings, in the water's branch. */
    readonly fluid: 0;
};
/**
 * The voxel sunlight (0..1) over which a material's faces count as open to
 * the sky (`uSurfaceOpenLight`, per material). A solid face carries the
 * light of the air in front of it, which only the open sky keeps at its
 * full level. A see-through block (leaves, glass, plants) carries its own
 * voxel's light instead, which its own attenuation has already lowered: a
 * canopy's top leaves read 13 of 15 under open sky and the leaves a block
 * deeper 11, so they open lower and sharper.
 */
export declare const SURFACE_OPEN_LIGHT: {
    readonly solid: readonly [0.85, 0.98];
    readonly seeThrough: readonly [number, number];
};
/**
 * The mean brightness a pock adds to a texel over time at full chance:
 * what the pattern averages to once texels are too small to draw it.
 */
export declare const SURFACE_POCK_MEAN: number;
/** `surfaceWeatherHash(vec2)`. */
export declare function surfaceWeatherHash2(x: number, y: number): number;
/** `surfaceWeatherHash(vec3)`. */
export declare function surfaceWeatherHash3(x: number, y: number, z: number): number;
/** `surfaceWeatherNoise`. */
export declare function surfaceWeatherNoise(x: number, y: number): number;
/** `surfaceCoatDrift`. */
export declare function surfaceCoatDrift(x: number, z: number): number;
/** `surfaceCoatDensity`. */
export declare function surfaceCoatDensity(coat: number, drift: number): number;
/** `surfaceCoatMean`. */
export declare function surfaceCoatMean(coat: number): number;
/**
 * `surfaceWeatherPock`: the brightness a raindrop puts on a texel at a time
 * (0 when none), with the share of slots that splash.
 */
export declare function surfaceWeatherPock(texelX: number, texelZ: number, seconds: number, chance: number): number;
/** Splashes showing at once per square block at a time, with the share of slots that splash. */
export declare function surfacePocksShowing(cellX: number, cellZ: number, seconds: number, chance: number): boolean;
//# sourceMappingURL=surface-weather.d.ts.map