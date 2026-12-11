/**
 * The density volume a {@link VolumetricClouds} layer samples: a tileable
 * RGBA8 block, `size[0] * size[1] * size[2]` texels, wrapping on every axis
 * so the deck repeats seamlessly as it drifts.
 *
 * - R: cloud shape. Low-frequency value noise eroded by inverted Worley
 *   cells, so a bank comes out in rounded billows instead of noise blobs.
 * - G: detail. Higher-frequency Worley, for the soft style to eat ragged
 *   edges out of the shape.
 * - B: coverage. Very low-frequency value noise the shader samples at a
 *   larger, non-commensurate scale, so where it is cloudy at all changes
 *   across distances far beyond one tile and the repeat never lines up.
 */
export type CloudNoiseVolumeOptions = {
    size: [number, number, number];
    seed: number;
};
export declare function generateCloudNoiseVolume({ size, seed, }: CloudNoiseVolumeOptions): Uint8Array;
//# sourceMappingURL=volumetric-clouds-noise.d.ts.map