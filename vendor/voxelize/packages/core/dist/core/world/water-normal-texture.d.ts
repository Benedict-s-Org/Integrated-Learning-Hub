import { DataTexture } from "three/webgpu";
/**
 * How the water surface's tileable slope map is baked. The fragment shader
 * samples it at several world scales and drifts, and sums the decoded slopes
 * into the surface normal; everything about the *shape* of the ripples lives
 * here, everything about their *scale and speed* lives in the layer table.
 */
export type WaterNormalTextureOptions = {
    /** Texels per side. A power of two, so the mip chain reaches 1x1. */
    size: number;
    /**
     * Lattice cells per tile at the coarsest octave. The noise wraps at this
     * period, which is what makes the tile seamless.
     */
    latticePeriod: number;
    /** Octaves of ridged noise summed into the height field. */
    octaves: number;
    /** Amplitude ratio between successive octaves. */
    gain: number;
    /**
     * Exponent of the ridge fold `(1 - |noise|)^sharpness`. Higher pinches
     * the crests thinner; 1 leaves them as wide as the troughs.
     */
    ridgeSharpness: number;
    /** Seeds the lattice gradients; the same seed bakes the same tile. */
    seed: number;
    /**
     * Requested anisotropic filtering. A water plane is looked at near
     * grazing most of the time, where isotropic mips blur the ripples out a
     * long way before they are subpixel. The renderer clamps this to the
     * device maximum.
     */
    anisotropy: number;
};
/**
 * One octave's wrapped lattice of unit gradients, `period` cells on a side,
 * interleaved (x, y). Built once per octave: the lattice is a few dozen
 * cells while the tile is tens of thousands of texels, so hashing at every
 * texel was most of the bake.
 */
type GradientLattice = {
    period: number;
    gradients: Float32Array;
};
type RidgeOptions = Pick<WaterNormalTextureOptions, "latticePeriod" | "octaves" | "gain" | "ridgeSharpness" | "seed">;
/** The per-octave lattices `ridgedHeight` reads, built once per bake. */
export declare function makeRidgeLattices(options: RidgeOptions): GradientLattice[];
/**
 * Ridged multifractal height at tile coordinate (u, v) in 0..1: each octave
 * folds its noise about zero so the zero crossings become sharp crests with
 * smooth troughs between them — the wind-ripple silhouette. A sum of plain
 * sinusoids has no such creases, and a surface without them reads as a
 * sheet of gel however it moves. Pass the lattices from
 * {@link makeRidgeLattices} when evaluating many points.
 */
export declare function ridgedHeight(u: number, v: number, options: RidgeOptions, lattices?: GradientLattice[]): number;
/**
 * Bakes the height field and its central-difference slopes into RGBA8:
 * red and green carry the x and y slopes, normalized so the steepest facet
 * in the tile lands at ±1 after the decode in shading/water-surface.ts (`rg * 2 - 1`); blue is
 * the height in 0..1 (crest detection, future parallax); alpha is opaque.
 * The tile's slope integrates to zero over a period, so every mip level
 * averages toward a flat normal — distant water goes calm on its own.
 */
export declare function bakeWaterNormalData(options: WaterNormalTextureOptions): {
    data: Uint8Array;
    maxAbsSlope: number;
};
/**
 * The GPU texture the fluid shader samples for its surface normal. Baked
 * once per world at renderer construction, inside the load phase: a quarter
 * megabyte of data, 20-30ms of CPU measured at 256x256, no network round
 * trip and nothing to ship.
 */
export declare function makeWaterNormalTexture(options: WaterNormalTextureOptions): DataTexture;
export {};
//# sourceMappingURL=water-normal-texture.d.ts.map