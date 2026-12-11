/**
 * Sun shadows over the far layer, cast by its own heights. For every texel
 * of a height map, the shadow line: the height below which a point there is
 * shaded, because the land or canopy toward the sun stands above the ray
 * from the point to the sun. One number per texel serves a top, a cliff
 * face and a crown alike, which the far shader compares its height against.
 * Pure, so a worker can run it.
 */
export type FarShadowInput = {
    /** Highest surface per texel (ground or canopy), row-major, z by x. */
    heights: Float32Array;
    /** Texels per side. */
    size: number;
    /** Blocks per texel. */
    texelBlocks: number;
    /** Unit vector toward the sun. */
    sun: readonly [number, number, number];
    /** Blocks along the ground a shadow may reach. */
    maxDistance: number;
};
/** A line no surface lies under: lit everywhere. */
export declare const FAR_SHADOW_NONE = -4096;
/**
 * The shadow line per texel into `out`. Nothing is shadowed while the sun
 * is below SUN_LOW (the far layer is lit by the sky alone by then) or
 * straight overhead.
 */
export declare function farShadowLines(input: FarShadowInput, out?: Float32Array): Float32Array;
/** An IEEE half float's bits, rounded to nearest, for a half-float texture. */
export declare function toHalfFloat(value: number): number;
//# sourceMappingURL=far-terrain-shadow.d.ts.map