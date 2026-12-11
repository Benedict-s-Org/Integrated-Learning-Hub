import { BufferGeometry, type Camera, Mesh, type NodeMaterial, type Renderer, type Texture } from "three/webgpu";
import { Coords3 } from "../../types";
import { VOLUMETRIC_CLOUD_MAX_LAYERS, type VolumetricCloudsSharedInputs } from "./shading/volumetric-clouds";
/** How a volumetric deck is drawn. */
export type VolumetricCloudStyle = "voxel" | "soft";
/** One horizontal slab of cloud. */
export type VolumetricCloudLayer = {
    /** Height of the slab's underside, in blocks. */
    bottom: number;
    /** Height of the slab's top, in blocks. */
    top: number;
    /** Share of the sky the slab covers, `0..1`. */
    coverage: number;
    /** Light lost per block through cloud at full density. */
    extinction: number;
    /**
     * Blocks per texel of the noise volume. In the voxel style this is the
     * size of one cloud cube.
     */
    cell: Coords3;
    /** How many noise tiles one sweep of the coverage map spans. */
    coverageScale: number;
    /** Fraction of the slab height over which the underside rounds off. */
    bottomRound: number;
    /** Fraction of the slab height over which the top rounds off. */
    topRound: number;
    /** Brightness of the slab's underside relative to its top, `0..1`. */
    shadeFloor: number;
    /** Shifts this slab's noise so two slabs never repeat each other. */
    offset: number;
    /**
     * Share of the deck's drift speed this slab moves with: valley cloud
     * barely moves while the high deck sails over it.
     */
    drift: number;
};
export type VolumetricCloudsOptions = {
    style: VolumetricCloudStyle;
    /** At most two slabs. */
    layers: VolumetricCloudLayer[];
    /** Texels of the tileable noise volume. */
    noiseSize: Coords3;
    /** The drift speed along `-z`, in blocks per second of the shared clock. */
    speed: number;
    /** How far a ray marches, in blocks. */
    maxDistance: number;
    /** Fraction of `maxDistance` where the deck starts fading into the haze. */
    fadeStartRatio: number;
    seed: number;
};
export { VOLUMETRIC_CLOUD_MAX_LAYERS };
export declare const defaultVolumetricCloudsOptions: VolumetricCloudsOptions;
/**
 * What a volumetric deck reads from the rest of the world (fog, sky glow,
 * sun, and the cloud colour the day cycle drives): pass the classic deck's
 * `Clouds.shared` and both decks light and haze alike.
 */
export type VolumetricCloudsSharedUniforms = VolumetricCloudsSharedInputs;
/**
 * Clouds marched through a tileable noise volume instead of meshed. Drawn as
 * one screen-covering triangle after the scene's transparency composites,
 * reading a copy of the scene's depth so a slab wraps around the terrain
 * that rises through it: a low layer becomes a sea of cloud with the peaks
 * standing out of it.
 *
 * The voxel style steps cell by cell (each texel is one cloud cube, shaded by
 * the face the ray crossed into it); the soft style marches evenly through a
 * filtered volume.
 */
export declare class VolumetricClouds extends Mesh<BufferGeometry, NodeMaterial> {
    options: VolumetricCloudsOptions;
    isInitialized: boolean;
    private texture;
    private pool;
    private readonly uniforms;
    private depthCopy;
    /**
     * The half of the deck behind the blended layers: the same march over
     * the same uniforms, split at their distance, drawn in its own render
     * under their composite.
     */
    private readonly behind;
    /**
     * The deck marched at half the frame's size, before its draws into the
     * frame: they take their even stretches from it and march only the
     * pixels it cannot stand in for (see `createVolumetricCloudCoarseMaterial`).
     */
    private readonly coarse;
    /** The render and the camera the half-size march was last drawn for. */
    private coarseFrame;
    private coarseCamera;
    private generation;
    private isDisposed;
    private isHidden;
    /** The layers as drawn, defaults filled in, for the per-frame drift. */
    private resolvedLayers;
    /** The render whose blended layers the back half drew under. */
    private splitFrame;
    /** The render a depth copy was lent for ({@link borrowDepth}). */
    private borrowedDepthFrame;
    constructor(options: Partial<VolumetricCloudsOptions>, shared: VolumetricCloudsSharedUniforms);
    /** Change the style or the layers in place; the noise is kept. */
    configure(options: Partial<VolumetricCloudsOptions>): void;
    setSeed: (seed: number) => void;
    /** Hide the deck without dropping it (the camera under water). */
    setHidden(hidden: boolean): void;
    /**
     * Drift the deck with a clock every viewer shares, so two clients see the
     * same cloud in the same place. Pass a slewed clock (`World.shaderClock`):
     * the shared clock itself snaps on every server correction, and the deck
     * would jump with it.
     */
    update(driftClock: number): void;
    /**
     * Draws the half of the deck behind the scene's blended layers, under
     * their composite: `layers` is the accumulation's weight target, read for
     * where they stand. Called with the scene's target bound, just before the
     * composite; the deck's own draw later this frame is the front half.
     */
    drawBehindBlended(renderer: Renderer, camera: Camera, layers: Texture): void;
    /**
     * Marches the deck at half the size of the bound target, for the draw
     * into it that follows this frame. Call it between renders, with the
     * frame's target bound and its depth final: the world does, before the
     * deck draws ({@link drawBehindBlended} does for a frame with see-through
     * layers). A frame that skips it marches every pixel in the deck's own
     * draw, as does the soft style, whose grain is per pixel.
     */
    prepare(renderer: Renderer, camera: Camera): void;
    onBeforeRender: (renderer: unknown, _scene: unknown, camera: Camera) => void;
    /**
     * Hands the deck a copy of the frame's depth that already exists this
     * render (the world's, made as its blended layers open: nothing after
     * it writes depth), so the deck makes none of its own. Without one it
     * copies the bound target's depth itself.
     */
    borrowDepth(renderer: Renderer, depth: Texture): void;
    private captureDepth;
    dispose(): void;
    private applyOptions;
    private regenerate;
}
//# sourceMappingURL=volumetric-clouds.d.ts.map