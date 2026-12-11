/**
 * The seam between the loaded chunks and the far layer. Over the outer half
 * chunk of the loaded area the chunk shader yields pixels to the far layer
 * by an ordered dither and the far layer draws exactly those, so blocks hand
 * over to columns across a short band instead of along a line, with no gap
 * and no double surface: both shaders build the seam from shading/far-seam.ts
 * and read the same mask, so they agree pixel for pixel on who draws. The
 * TypeScript twins of its rules are what the unit tests pin.
 */
/** The 4x4 Bayer matrix, row-major, each of 0..15 once. */
export declare const FAR_SEAM_BAYER: readonly number[];
/** The dither threshold of screen pixel `(x, y)`, as the shading computes it. */
export declare function farSeamDither(x: number, y: number): number;
/**
 * The ramp scale for a band of `band` blocks: the mask's own ramp spans
 * half a chunk, so a shorter band steepens it; 0 (or a band of 0) keeps the
 * edge hard.
 */
export declare function farSeamScale(chunkSize: number, band: number): number;
/** The bilinear coverage of a mask at continuous texel coordinates. */
export declare function sampleCoverageBilinear(mask: Uint8Array, size: number, tx: number, tz: number): number;
/**
 * The seam weight at world `(x, z)`, as `farSeamWeight` computes it: 0 at
 * the loaded edge and outside, 1 half a chunk inside (sooner with a scale
 * above 1).
 */
export declare function farSeamWeightAt(mask: Uint8Array, originCx: number, originCz: number, size: number, chunkSize: number, scale: number, x: number, z: number): number;
/** Whether the chunk shader keeps a pixel of `weight` against `dither`. */
export declare const chunkKeepsSeamPixel: (weight: number, dither: number) => boolean;
/** Whether the far layer keeps a pixel it covers, the chunk's complement. */
export declare const farKeepsSeamPixel: (weight: number, dither: number) => boolean;
//# sourceMappingURL=far-terrain-seam.d.ts.map