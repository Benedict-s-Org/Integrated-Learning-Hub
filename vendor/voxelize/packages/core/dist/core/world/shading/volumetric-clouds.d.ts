import { NodeMaterial, Vector2, Vector3 } from "three/webgpu";
import { type SkyFogInputs } from "./sky-fog";
import type { FloatNode, Vec3Node } from "./types";
export declare const VOLUMETRIC_CLOUD_MAX_LAYERS = 2;
/** What a volumetric deck reads from the classic deck and the world. */
export type VolumetricCloudsSharedInputs = {
    /** The deck's atmosphere: the world's sky fog at the deck's own range. */
    atmosphere: SkyFogInputs;
    cloudColor: Vec3Node;
    sideShade: FloatNode;
    bottomShade: FloatNode;
    fogDistanceScale: FloatNode;
    sunDirection: Vec3Node;
    sunColor: Vec3Node;
    sunlightIntensity: FloatNode;
};
export declare function createVolumetricCloudUniforms(): {
    noise: import("three/webgpu").Texture3DNode;
    noiseSize: import("./uniforms").ValueUniform<Vector3>;
    sceneDepth: import("three/webgpu").TextureNode<"vec4">;
    sceneDepthReady: import("./uniforms").ValueUniform<0>;
    /**
     * The see-through layers (glass, portals, water, particles) composite
     * over the scene in one pass, and nothing records where they stand, so
     * a deck drawn after them would paint over a pane in front of it. With
     * them in view the deck draws in two halves split at their distance: 1
     * marches the part behind them, under their composite; 2 the part in
     * front, over it; 0 marches the whole ray. The split comes from the
     * accumulation's weight target: its alpha-weighted sum (r) and that sum
     * times each layer's view depth (g).
     */
    blendedSplit: import("./uniforms").ValueUniform<0>;
    blendedLayers: import("three/webgpu").TextureNode<"vec4">;
    /**
     * The deck marched at half the frame's size this frame (premultiplied
     * colour and alpha), and whether it was: see
     * {@link createVolumetricCloudCoarseMaterial}.
     */
    coarse: import("three/webgpu").TextureNode<"vec4">;
    coarseReady: import("./uniforms").ValueUniform<0>;
    coarseSize: import("./uniforms").ValueUniform<Vector2>;
    /**
     * When a pixel takes the half-size march's blend instead of marching:
     * its four neighbours there must end within `x` of its own reach (a
     * share of it, plus `COARSE_REACH_SLACK` blocks: the same sky, or the
     * same slope), and their premultiplied colours must all lie within the
     * contrast `y` of each other, their alphas within `y` (open sky, the
     * inside of a face). Past either the pixel is on an outline, a crease
     * or where the land cuts the deck, and marches for itself, so `y` is
     * the most a blend is off by: at 0.04, under two levels of 255 on screen.
     */
    coarseTolerance: import("./uniforms").ValueUniform<Vector2>;
    /** The size of the frame the deck draws into, in pixels. */
    frameSize: import("./uniforms").ValueUniform<Vector2>;
    /** 0: voxel (each texel of the volume is a cloud cube), 1: soft. */
    style: import("./uniforms").ValueUniform<0>;
    maxDistance: import("./uniforms").ValueUniform<2400>;
    fadeStart: import("./uniforms").ValueUniform<1200>;
    layerCount: import("./uniforms").ValueUniform<0>;
    /** bottom, top, coverage, extinction per block at full density */
    layerSpan: import("three/webgpu").UniformArrayNode<string>;
    /** cell size in blocks (x, y, z), coverage scale in tiles */
    layerCell: import("three/webgpu").UniformArrayNode<string>;
    /** bottom rounding, top rounding, shade floor, noise offset */
    layerShape: import("three/webgpu").UniformArrayNode<string>;
    /**
     * The slab's drift, wrapped on the CPU so it stays small at any clock:
     * the cell grid's shift within one cell (x, z), in xy. A raw drift is
     * the shared clock times the speed, far past what a float32 can step
     * smoothly.
     */
    layerGridShift: import("three/webgpu").UniformArrayNode<string>;
    /** The detail noise's and the coverage map's shifts, each in its own tiles (x, z, x, z). */
    layerNoiseShift: import("three/webgpu").UniformArrayNode<string>;
};
export type VolumetricCloudUniforms = ReturnType<typeof createVolumetricCloudUniforms>;
/** The deck's draw into the frame. See {@link createCloudMaterial}. */
export declare function createVolumetricCloudMaterial(u: VolumetricCloudUniforms, shared: VolumetricCloudsSharedInputs): NodeMaterial;
/**
 * The deck marched at half the frame's size, into a target of its own, for
 * the frame's draw to take its even stretches from. A march costs by the
 * pixel (a ray near the horizon steps through a couple of hundred cells),
 * and most of a sky is open air or the inside of a face, where one ray in
 * four says as much as all of them.
 */
export declare function createVolumetricCloudCoarseMaterial(u: VolumetricCloudUniforms, shared: VolumetricCloudsSharedInputs): NodeMaterial;
//# sourceMappingURL=volumetric-clouds.d.ts.map