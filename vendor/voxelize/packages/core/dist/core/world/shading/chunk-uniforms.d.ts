import { Color, DataTexture, FramebufferTexture, Matrix4, type Texture, type TextureNode, type UniformArrayNode, type UniformNode, Vector2, Vector3, Vector4 } from "three/webgpu";
import { type SurfaceWeatherUniforms } from "../surface-weather";
/**
 * A uniform array the CPU edits in place: `value` is the array of three
 * objects (or numbers) writers mutate, `node` the TSL buffer that copies
 * them to the GPU once a render.
 */
export type ArrayUniform<T, N extends ArrayElementType> = {
    readonly value: T[];
    readonly node: UniformArrayNode<N>;
};
type ArrayElementType = "vec2" | "vec3" | "vec4" | "color";
export declare function arrayUniform<T extends Vector2 | Vector3 | Vector4 | Color, N extends ArrayElementType>(values: T[], type: N): ArrayUniform<T, N>;
/**
 * The frame a scene colour capture lands in: the frame drawn before the
 * water (`World.captureWaterRefraction`). Linear filtered so the refracted
 * floor bends smoothly between texels.
 */
export declare function makeSceneColorTexture(width?: number, height?: number): FramebufferTexture;
/**
 * Every world-wide input the chunk shading reads, as TSL nodes: `node.value`
 * is what the host writes, as it wrote the `{ value }` records these
 * replace. One set per world (`ChunkRenderer.uniforms`).
 */
export declare function createChunkUniforms(): {
    fogColor: import("./uniforms").ValueUniform<Color>;
    fogNear: import("./uniforms").ValueUniform<100>;
    fogFar: import("./uniforms").ValueUniform<200>;
    fogHeightOrigin: import("./uniforms").ValueUniform<80>;
    fogHeightDensity: import("./uniforms").ValueUniform<0.005>;
    /** 0..1 blend from horizontal to true 3D fog distance (caves). */
    fogVerticalBlend: import("./uniforms").ValueUniform<0>;
    /**
     * Aerial perspective (`skyFog`): x the haze per block of path at the
     * base height, y that base height, z the height over which the air
     * thins by e, w the most of the sky it can lay over a surface. Off
     * (w 0) unless the host turns it on.
     */
    aerialHaze: import("./uniforms").ValueUniform<Vector4>;
    windDirection: import("./uniforms").ValueUniform<Vector2>;
    windOffset: import("./uniforms").ValueUniform<Vector2>;
    windSpeed: import("./uniforms").ValueUniform<1>;
    ao: import("./uniforms").ValueUniform<Vector4>;
    /** Biome tints by stage index (linear RGB multipliers). */
    stageTints: ArrayUniform<Vector3, "vec3">;
    /**
     * The colour table: 16 linear RGB multipliers a face with a pigment mask
     * takes by its voxel stage. Entry 0 is the untinted material.
     */
    pigmentTints: ArrayUniform<Vector3, "vec3">;
    faceShades: import("./uniforms").ValueUniform<Vector4>;
    minLightLevel: import("./uniforms").ValueUniform<0.04>;
    baseAmbient: import("./uniforms").ValueUniform<0.005>;
    sunlightIntensity: import("./uniforms").ValueUniform<1>;
    time: import("./uniforms").ValueUniform<0>;
    lightIntensityAdjustment: import("./uniforms").ValueUniform<0.8>;
    atlasSize: import("./uniforms").ValueUniform<16>;
    showGreedyDebug: import("./uniforms").ValueUniform<0>;
    /**
     * The far layer's chunk-coverage mask and its placement, written by
     * `FarTerrain`: chunk fragments read them to yield their outer half
     * chunk to the far layer across a dithered band (see far-seam.ts).
     */
    farCoverMask: TextureNode<"vec4">;
    /** x, y: mask origin in chunk columns; z: blocks per chunk; w: texels per side. */
    farCover: import("./uniforms").ValueUniform<Vector4>;
    /** The seam band's ramp scale; 0 keeps the loaded edge hard. */
    farSeam: import("./uniforms").ValueUniform<0>;
    skyFogTopColor: import("./uniforms").ValueUniform<Color>;
    skyFogMiddleColor: import("./uniforms").ValueUniform<Color>;
    skyFogBottomColor: import("./uniforms").ValueUniform<Color>;
    skyFogOffset: import("./uniforms").ValueUniform<0>;
    skyFogVoidOffset: import("./uniforms").ValueUniform<1200>;
    skyFogExponent: import("./uniforms").ValueUniform<0.6>;
    skyFogExponent2: import("./uniforms").ValueUniform<1.2>;
    skyFogDimension: import("./uniforms").ValueUniform<2000>;
    skyFogStrength: import("./uniforms").ValueUniform<1>;
    /**
     * The sky's own light, the same values the sky dome draws with
     * (`Sky.glow`), so every fogged surface glows toward the sun and moon
     * exactly as the sky behind it does. Black adds nothing.
     */
    skyGlowSunDirection: import("./uniforms").ValueUniform<Vector3>;
    skyGlowColor: import("./uniforms").ValueUniform<Color>;
    skySunHaloColor: import("./uniforms").ValueUniform<Color>;
    skyMoonHaloColor: import("./uniforms").ValueUniform<Color>;
    skySunDiscColor: import("./uniforms").ValueUniform<Color>;
    skyMoonDiscColor: import("./uniforms").ValueUniform<Color>;
    skyDiscRadii: import("./uniforms").ValueUniform<Vector2>;
    /**
     * The moon's face: its phase as `moonPhaseLit` reads it in xy ((0, 1)
     * is full), and in z how many texels across it is drawn (0: smooth).
     */
    skyMoonFace: import("./uniforms").ValueUniform<Vector3>;
    /**
     * What the water refracts: a copy of the frame drawn before it, or with
     * order-independent transparency the scene target's own colour, read
     * while the blended layers draw elsewhere.
     */
    sceneColor: TextureNode<"vec4">;
    sceneTextureSize: import("./uniforms").ValueUniform<Vector2>;
    waterRefractionReady: import("./uniforms").ValueUniform<0>;
    /**
     * The depth of the water near the panes in view, and how to read it
     * (`WaterDepthPass`): which side of the water each pane fragment draws.
     */
    waterDepth: TextureNode<"vec4">;
    waterDepthState: import("./uniforms").ValueUniform<0>;
    waterDepthViewport: import("./uniforms").ValueUniform<Vector2>;
    waterDepthClip: import("./uniforms").ValueUniform<Vector2>;
    /**
     * Behind each pixel, the nearest place the water near the panes ends
     * (`WaterDepthPass`), and the frame's own depth as the water starts to
     * draw: the two ends of the run of water a tank window shows.
     */
    waterExitDepth: TextureNode<"vec4">;
    waterExitReady: import("./uniforms").ValueUniform<0>;
    sceneDepth: TextureNode<"vec4">;
    sceneDepthReady: import("./uniforms").ValueUniform<0>;
    waterRefractionStrength: import("./uniforms").ValueUniform<0.08>;
    /**
     * 1 while blocks declared glass draw as panes (`World.setRenderEffects`):
     * at 0 they draw as ordinary see-through blocks.
     */
    glassPanes: import("./uniforms").ValueUniform<1>;
    /**
     * 1 while glass panes draw their depth (`renderEffects.glassDepth`): the
     * tint deepens with the path through the block (Beer-Lambert) and the
     * faces catch a Fresnel rim of sky, so a glass cube's faces separate.
     */
    glassDepth: import("./uniforms").ValueUniform<0>;
    /**
     * Per pixel, the product of what every pane in front of the scene lets
     * through (the accumulation's transmittance layer), while `ready` is 1
     * this frame: a pane filters what lies behind it by every pane in the
     * pixel, so a yellow pane over a blue one shows green.
     */
    glassLayer: TextureNode<"vec4">;
    glassLayerReady: import("./uniforms").ValueUniform<0>;
    /**
     * 1 while the glass layer's alpha holds the view's path through the
     * glass volumes in view this frame (`GlassOptics.volume`: the
     * order-independent transparency's volume pass adds each of their
     * faces' signed view depths into it). Read only by a volume's panes; no
     * texture of its own (the glass programs are at WebGPU's sixteen).
     */
    glassVolumeReady: import("./uniforms").ValueUniform<0>;
    waterNormalMap: TextureNode<"vec4">;
    cameraSubmersion: import("./uniforms").ValueUniform<0>;
    cameraWaterPlaneY: import("./uniforms").ValueUniform<0>;
    underwaterAmbient: import("./uniforms").ValueUniform<Color>;
    /** The water's view extinction against its tuned clarity (sun-scaled). */
    underwaterViewScale: import("./uniforms").ValueUniform<1>;
    surfaceWeather: import("./uniforms").ValueUniform<Vector3>;
    surfaceWeatherMap: TextureNode<"vec4">;
    surfaceWeatherWindow: import("./uniforms").ValueUniform<Vector4>;
    surfaceWeatherLine: import("./uniforms").ValueUniform<Vector4>;
    surfaceCoatColor: import("./uniforms").ValueUniform<Color>;
    surfaceWind: import("./uniforms").ValueUniform<Vector4>;
};
/**
 * The sun, the cascades and the water: the lighting half of the chunk
 * shading's inputs (`ChunkRenderer.shaderLightingUniforms`).
 */
export declare function createShaderLightingUniforms(): {
    /**
     * The shading light: held above a minimum elevation, tilted off the
     * sun's plane, and blended toward the moon through twilight, so terrain
     * shading and shadows stay readable at every hour. Not where the sun is
     * drawn.
     */
    sunDirection: import("./uniforms").ValueUniform<Vector3>;
    /**
     * The celestial disc above the horizon as the sky box actually draws it
     * (`getVisibleDiscDirection`): the sun by day, the moon by night, never
     * clamped or tilted. Specular reflections read this, so the sun on the
     * water sits under the sun in the sky.
     */
    celestialDirection: import("./uniforms").ValueUniform<Vector3>;
    sunColor: import("./uniforms").ValueUniform<Color>;
    ambientColor: import("./uniforms").ValueUniform<Color>;
    shadowMap0: TextureNode<"vec4">;
    shadowMap1: TextureNode<"vec4">;
    shadowMap2: TextureNode<"vec4">;
    shadowMatrix0: import("./uniforms").ValueUniform<Matrix4>;
    shadowMatrix1: import("./uniforms").ValueUniform<Matrix4>;
    shadowMatrix2: import("./uniforms").ValueUniform<Matrix4>;
    cascadeSplit0: import("./uniforms").ValueUniform<16>;
    cascadeSplit1: import("./uniforms").ValueUniform<48>;
    cascadeSplit2: import("./uniforms").ValueUniform<128>;
    shadowBias: import("./uniforms").ValueUniform<0.00018>;
    shadowNormalBias: import("./uniforms").ValueUniform<0.0015>;
    shadowSlopeBiasScale: import("./uniforms").ValueUniform<0.0012>;
    shadowSlopeBiasMin: import("./uniforms").ValueUniform<0.00012>;
    shadowTopFaceBiasScale: import("./uniforms").ValueUniform<1>;
    shadowSideFaceBiasScale: import("./uniforms").ValueUniform<1>;
    shadowStrength: import("./uniforms").ValueUniform<1>;
    /**
     * The sun through see-through casters (`CSMRenderer`'s translucent
     * layer): the near cascades side by side, per texel the light the
     * nearest see-through caster lets through (rgb) and its depth (a). One
     * texture: the chunk shading is close to WebGPU's sixteen per stage.
     * Read only while `translucentShadowStrength` is above 0
     * (`sunTransmittance`).
     */
    translucentShadowAtlas: TextureNode<"vec4">;
    /**
     * How many regions lie side by side in it: the near cascades' light,
     * then (while `translucentLatticeOn`) their lattice halves.
     */
    translucentShadowLayers: import("./uniforms").ValueUniform<2>;
    translucentShadowStrength: import("./uniforms").ValueUniform<0>;
    /**
     * 1 while the layer carries its lattice half (`translucent-lattice.ts`):
     * a receiver in a see-through face's light takes that face's own texel
     * where its sun ray crosses the face, so a stained pane's lead lattice
     * lands on the floor as drawn, as sharp as the texture and wherever the
     * layer's texels fall. The frame below is the one the half was drawn in
     * (`TranslucentLatticeFrame`), held until it is drawn again.
     */
    translucentLatticeOn: import("./uniforms").ValueUniform<0>;
    translucentLatticeOrigin: import("./uniforms").ValueUniform<Vector3>;
    translucentLatticeSunward0: import("./uniforms").ValueUniform<Vector3>;
    translucentLatticeSunward1: import("./uniforms").ValueUniform<Vector3>;
    translucentLatticeAxisU0: import("./uniforms").ValueUniform<Vector3>;
    translucentLatticeAxisU1: import("./uniforms").ValueUniform<Vector3>;
    translucentLatticeAxisV0: import("./uniforms").ValueUniform<Vector3>;
    translucentLatticeAxisV1: import("./uniforms").ValueUniform<Vector3>;
    /**
     * The sun's intensity as the sky gives it (the chunk set's own copy
     * keeps a floor of 0.05): what entity shadows fade with at night.
     */
    sunlightIntensity: import("./uniforms").ValueUniform<1>;
    /**
     * How much shadow-map depth one block toward the sun spans (cascade 0),
     * for an entity measuring its own body in the map.
     */
    shadowDepthPerBlock: import("./uniforms").ValueUniform<0>;
    /**
     * The share of the sun (the moon by night) that reaches the world as a
     * direct beam, 0..1: 1 under a clear sky, falling as cloud veils the
     * disc. What only a beam draws (glints on water, caustics, the disc
     * seen through the surface from below) scales by it; diffuse daylight
     * (`sunlightIntensity`) does not. A host with weather lowers it.
     */
    directSunlight: import("./uniforms").ValueUniform<1>;
    waterTint: import("./uniforms").ValueUniform<Color>;
    waterAbsorption: import("./uniforms").ValueUniform<1>;
    waterLevel: import("./uniforms").ValueUniform<86>;
    waterStreakStrength: import("./uniforms").ValueUniform<0.1>;
    waterFresnelStrength: import("./uniforms").ValueUniform<0.5>;
    /**
     * The share of the sky's mirror that fully turned water keeps (a
     * regional look: a muddy pool, a swamp's tea); the sun's glint keeps
     * `WATER_OPTICS.regionalLook.reflectionKeep` whatever this is.
     * The engine's own is `WATER_OPTICS.regionalLook.reflectionKeep`; a
     * host lowers it where turned water lies in shallow pools whose sky
     * reflection, seen at a grazing angle beside a dark bank, reads as a
     * hole in the ground.
     */
    waterLookMirror: import("./uniforms").ValueUniform<number>;
    /** 0..1 scale on the caustic net seen on submerged faces from below. */
    bedCausticScale: import("./uniforms").ValueUniform<1>;
    skyTopColor: import("./uniforms").ValueUniform<Color>;
    skyMiddleColor: import("./uniforms").ValueUniform<Color>;
    shadowDebugMode: import("./uniforms").ValueUniform<0>;
};
export type ChunkUniforms = ReturnType<typeof createChunkUniforms> & SurfaceWeatherUniforms;
export type ShaderLightingUniforms = ReturnType<typeof createShaderLightingUniforms>;
/** A texture input: `node.value` swaps the texture it reads. */
export type TextureInput = TextureNode & {
    value: Texture;
};
export type ScalarInput = UniformNode<number>;
export type { DataTexture };
//# sourceMappingURL=chunk-uniforms.d.ts.map