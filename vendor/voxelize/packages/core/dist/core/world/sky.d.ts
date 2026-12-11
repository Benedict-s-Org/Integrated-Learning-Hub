import { Color, type UniformNode, Vector2, Vector3 } from "three/webgpu";
import { CanvasBox, CanvasBoxOptions } from "../../libs/canvas-box";
import { type SkyGlowInputs } from "./shading/sky-fog";
import type { FloatNode } from "./shading/types";
export type SkyShadingCycleData = {
    start: number;
    name: string;
    color: {
        top: Color | string;
        middle: Color | string;
        bottom: Color | string;
    };
    skyOffset: number;
    voidOffset: number;
};
export type SkyOptions = {
    /**
     * The dimension of the dodecahedron sky. The inner canvas box is 0.8 times this dimension.
     */
    dimension: number;
    /**
     * The lerp factor for the sky gradient. The sky gradient is updated every frame by lerping the current color to the target color.
     * set by the `setTopColor`, `setMiddleColor`, and `setBottomColor` methods.
     */
    lerpFactor: number;
    transitionSpan: number;
    /**
     * The luminance at which painted sky textures begin to feed bloom. Defaults to `0.72`.
     */
    textureBloomThreshold: number;
    /**
     * The emissive boost applied to painted sky texels above `textureBloomThreshold`. Defaults to `2.0`.
     */
    textureBloomIntensity: number;
};
/**
 * The sky's own light, drawn by the dome and by every fogged surface from
 * one set of uniform nodes (`skyGlow`), so the haze in front of a sunset
 * wears exactly the light of the sky behind it. Colours are linear and
 * already scaled by their strength; all black, the default, adds nothing.
 * The world keeps `sunDirection` on the drawn disc each frame
 * (`getSunDiscDirection`); a host paints the colours.
 */
export type SkyGlowUniforms = {
    /** Toward the sun's disc, never clamped or tilted; the moon is opposite. */
    sunDirection: UniformNode<"vec3", Vector3>;
    /** The broad aura round the sun and the band along the horizon under it. */
    color: UniformNode<"vec3", Color>;
    /** The halo the haze scatters round the sun's disc. */
    sunHaloColor: UniformNode<"vec3", Color>;
    /** The halo round the moon's disc. */
    moonHaloColor: UniformNode<"vec3", Color>;
    /**
     * The discs as the host draws them in the sky (colour times how much of
     * it shows), for the fog to carry: terrain hides the drawn disc by depth
     * even where its haze has made it the sky's own colour.
     */
    sunDiscColor: UniformNode<"vec3", Color>;
    moonDiscColor: UniformNode<"vec3", Color>;
    /** The discs' angular radii in radians: x the sun, y the moon. */
    discRadii: UniformNode<"vec2", Vector2>;
    /**
     * The moon's face as the fog carries it. xy is its phase: the direction
     * of its light in the disc's own frame (`moonPhaseLit`), x across the
     * terminator and y toward the eye. z is how many texels across the host
     * draws the moon (`moonTexelFace`), 0 for a smooth disc. (0, 1, 0), the
     * default, is a smooth full moon; a host with neither never touches it.
     */
    moonFace: UniformNode<"vec3", Vector3>;
};
export declare const createSkyGlowUniforms: () => SkyGlowUniforms;
/** The glow as `skyGlow` reads it, veiled by `directSunlight`. */
export declare const skyGlowInputsOf: (glow: SkyGlowUniforms, directSunlight: FloatNode) => SkyGlowInputs;
/**
 * Direction from the viewer to the centre of the painted sun disc for a
 * time of day (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset). The disc
 * is the centre of the sky box's bottom face, and {@link Sky.update} spins
 * the box about Z by one turn per day, so the sun points straight down at
 * midnight, rises along +X, stands at the zenith at noon and sets along -X.
 * The moon is the top face, diametrically opposite.
 *
 * This is where the disc is *drawn*. The shading light
 * (`ShaderLightingUniforms.sunDirection`) is deliberately not this: it is
 * held above a minimum elevation, tilted off the sun's plane, and blended
 * toward the moon through twilight so terrain shading and shadows stay
 * readable. Anything that has to line up with the disc the player sees — a
 * reflection on water — reads this instead.
 */
export declare function getSunDiscDirection(timeOfDay: number, target: Vector3): Vector3;
/**
 * The celestial disc above the horizon: the sun while it is up, the moon
 * (its antipode) once it has set. The choice flips at the instant both sit
 * on the horizon, and nothing shows it: a disc at zero elevation only
 * mirrors into a ray that is itself horizontal.
 */
export declare function getVisibleDiscDirection(timeOfDay: number, target: Vector3): Vector3;
/**
 * Sky consists of both a large dodecahedron used to render the 3-leveled sky gradient and a {@link CanvasBox} that renders custom sky textures (
 * for a sky box) within the dodecahedron sky.
 *
 * # Example
 * ```ts
 * // Create the sky texture.
 * const sky = new VOXELIZE.Sky();
 *
 * // Load a texture and paint it to the top of the sky.
 * world.loader.addTexture(ExampleImage, (texture) => {
 *   sky.paint("top", texture);
 * })
 *
 * // Add the sky to the scene.
 * world.add(sky);
 *
 * // Update the sky per frame.
 * sky.update(camera.position);
 * ```
 *
 * ![Sky](/img/docs/sky.png)
 *
 */
export declare class Sky extends CanvasBox {
    options: CanvasBoxOptions & SkyOptions;
    /**
     * The top color of the sky gradient. Change this by calling {@link Sky.setTopColor}.
     */
    uTopColor: import("./shading").ValueUniform<Color>;
    /**
     * The middle color of the sky gradient. Change this by calling {@link Sky.setMiddleColor}.
     */
    uMiddleColor: import("./shading").ValueUniform<Color>;
    /**
     * The bottom color of the sky gradient. Change this by calling {@link Sky.setBottomColor}.
     */
    uBottomColor: import("./shading").ValueUniform<Color>;
    uSkyOffset: import("./shading").ValueUniform<0>;
    uVoidOffset: import("./shading").ValueUniform<1200>;
    uTextureBloomThreshold: import("./shading").ValueUniform<number>;
    uTextureBloomIntensity: import("./shading").ValueUniform<number>;
    /**
     * The ambient water color the sky gradient fades toward while the camera
     * is submerged.
     */
    uUnderwaterAmbient: import("./shading").ValueUniform<Color>;
    /**
     * How much of the sky gradient is replaced by the underwater ambient,
     * driven by camera depth.
     */
    uUnderwaterFade: import("./shading").ValueUniform<0>;
    /**
     * 1 while the camera is under water: the dome then shows the sky only
     * through the Snell window, refracted, and the water's in-scatter
     * everywhere else.
     */
    uUnderwaterSubmerged: import("./shading").ValueUniform<0>;
    /** The celestial disc's direction, colour and light, for the refracted
     * disc the dome draws inside the Snell window. */
    uCelestialDirection: import("./shading").ValueUniform<Vector3>;
    uSunColor: import("./shading").ValueUniform<Color>;
    uSunlightIntensity: import("./shading").ValueUniform<1>;
    /** The share of the disc's light that reaches the world as a beam (the
     * chunk renderer's `directSunlight`): a veiled disc is not drawn. */
    uDirectSunlight: import("./shading").ValueUniform<1>;
    /**
     * The sky's own light (see {@link SkyGlowUniforms}). The world shares these
     * objects with the fog of every surface it draws.
     */
    readonly glow: SkyGlowUniforms;
    shadingData: SkyShadingCycleData[];
    private textureBloomMaterials;
    /** The gradient dome (`createSkyShading`). */
    private shading;
    /**
     * Create a new sky instance.
     *
     * @param dimension The dimension of the dodecahedron sky. The inner canvas box is 0.8 times this dimension.
     * @param lerpFactor The lerp factor for the sky gradient. The sky gradient is updated every frame by lerping the current color to the target color.
     * @param glow The glow's uniform objects, to share them with the fog.
     */
    constructor(options?: Partial<SkyOptions>, glow?: SkyGlowUniforms);
    setShadingPhases: (data: SkyShadingCycleData[]) => void;
    /**
     * Get the current top color of the sky gradient. This can be used as shader uniforms's value.
     *
     * @returns The current top color of the sky gradient.
     */
    getTopColor: () => Color;
    /**
     * Get the current middle color of the sky gradient. This can be used as shader uniforms's value. For instance,
     * this can be used to set the color of the fog in the world.
     *
     * @returns The current middle color of the sky gradient.
     */
    getMiddleColor: () => Color;
    /**
     * Get the current bottom color of the sky gradient. This can be used as shader uniforms's value.
     *
     * @returns The current bottom color of the sky gradient.
     */
    getBottomColor: () => Color;
    /**
     * Update the position of the sky box to the camera's x/z position, and lerp the sky gradient colors.
     *
     * @param position The new position to center the sky at.
     */
    update: (position: Vector3, time: number, timePerDay: number) => void;
    /**
     * Create the dodecahedron sky gradient: the two-ramp gradient, the sky's
     * own glow, and under water the Snell window.
     */
    private createSkyShading;
    private skyDomeColor;
    /**
     * Frees the box's layers (geometry, face canvases and materials, atlas)
     * and the gradient dome's geometry and shader. Call once the sky has left
     * the scene for good.
     */
    dispose(): void;
    /**
     * Painted sky texels past the bloom threshold glow, so a painted sun or
     * aurora feeds the bloom like the light it depicts.
     */
    private applyTextureBloomToMaterials;
}
//# sourceMappingURL=sky.d.ts.map