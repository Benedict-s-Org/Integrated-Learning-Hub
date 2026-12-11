import { type ColorRepresentation, Vector2, Vector4 } from "three/webgpu";
import type { ChunkShadingHooks } from "./shading/chunk-material";
/**
 * A surface for a hot, viscous fluid: a dark cooled crust broken into plates
 * over glowing seams, drifting along the fluid's own flow, built on the chunk
 * lighting shader so it sits in the same world as every other block face.
 *
 * - Flow. A top face drifts along the mesher's per-corner surface flow (the
 *   same field that bends the water's crests), a wall slides straight down,
 *   so a fall runs faster than the sheet feeding it, and an underside stays.
 *   Offsets restart every cycle behind a two-generation cross-over, the usual
 *   flow-map trick, so a varying flow field never shears the pattern for
 *   longer than one cycle. A still pool drifts a little on a heading drawn
 *   per generation.
 * - Crust. Each generation is a cellular field of plates. A plate forms hot
 *   when its generation rises, darkens as it cools, and heats up again and
 *   breaks as its generation fades, so the crust reforms continuously
 *   instead of cross-fading. A slow heat field makes some patches run
 *   hotter than others, so the cycle never pulses over a whole lake at once.
 * - Voxel grain. Everything is evaluated per texel on the block-aligned grid
 *   (`texelsPerBlock`, 16 by default), offsets advance in whole texels, and
 *   heat maps onto a six-entry palette in flat bands: pixel art, not a
 *   smooth noise render. A texel smaller than a screen pixel would alias
 *   into sparkle (there is no mip chain for a procedural pattern), so the
 *   pattern settles to its mean colour past a screen-footprint threshold.
 * - Light. Crust (palette 0 and 1) is lit by the sun and sky like a solid
 *   face, over a small self-light so it stays readable in the dark; seams
 *   (palette 2 to 5) glow at their own colour. Block light is left out on
 *   purpose: the fluid's own emitted light would flood its crust to full
 *   brightness and flatten it. A per-direction face shade darkens walls and
 *   undersides so a fall reads as a solid column, and crust plates pick up a
 *   faint dome relief from the sun's heading.
 *
 * Every value is a uniform, so a game can tune the look live on the returned
 * uniforms without a recompile. The hooks plug into `World.customizeMaterial`
 * for the fluid block, with kind `seeThrough`: the crust replaces the water's
 * surface optics, not the solid shading.
 */
export type CrustedFluidShaderOptions = {
    /**
     * Six colours from coldest to hottest: dark crust, lit crust, ember,
     * seam, hot seam, seam core. The first two are lit; the rest glow.
     */
    palette?: ColorRepresentation[];
    /** Texels per block of the grid the pattern snaps to. */
    texelsPerBlock?: number;
    /** Mean plate size, in texels. */
    plateTexels?: number;
    /** Seam half-width in plate units (distance to the plate border). */
    seamWidth?: number;
    /** Drift of a running top face, in blocks per second. */
    surfaceFlowSpeed?: number;
    /** Slide of a wall (a fall), in blocks per second. */
    fallFlowSpeed?: number;
    /**
     * Seconds per crust generation. Must divide the shader clock's wrap
     * period so the wrap lands on a generation boundary.
     */
    cycleSeconds?: number;
    /** Plate elongation down a wall (1 keeps them round). */
    fallStretch?: number;
    /** Heat thresholds for the ember, seam, hot seam and core bands. */
    bands?: [number, number, number, number];
    /** Fraction of a generation a new plate takes to cool into crust. */
    formTime?: number;
    /** Per-texel heat jitter, which dithers the band edges. */
    grain?: number;
    /**
     * Plate dome relief on crust, 0 to 1: how far the plate's shaded half
     * falls from the lit crust colour toward the dark one.
     */
    relief?: number;
    /** Crust hold on a wall: below 1 a fall runs hotter than a pool. */
    fallCrust?: number;
    /** Heat-field scale (per block), base, amplitude and speed (per second). */
    zone?: {
        scale: number;
        base: number;
        amplitude: number;
        speed: number;
    };
    /** Crust brightness without any light. */
    crustSelfLight?: number;
    /** Crust response to the sun and sky light reaching the face. */
    crustSceneLight?: number;
    /** Multiplier on the glowing bands. */
    glowStrength?: number;
    /** Share of seam colour in the far mean colour. */
    meanGlow?: number;
    /**
     * Texels per screen pixel past which detail starts settling to the mean
     * colour; at 4x this it is settled.
     */
    farFadeTexelFootprint?: number;
    /**
     * How much more a grazing view may squeeze the pattern along one screen
     * axis than along the other before that axis alone settles it, like
     * anisotropic texture filtering. 1 settles by the squeezed axis alone,
     * which flattens a pool seen from its shore a few blocks out.
     */
    farFadeAnisotropy?: number;
    /** Face shade for the +-X walls, +-Z walls, underside and top. */
    faceShades?: {
        sideX: number;
        sideZ: number;
        bottom: number;
        top: number;
    };
    /** Scale on the shared surface wave height and speed. */
    wave?: {
        amplitude: number;
        speed: number;
    };
};
export declare const CRUSTED_FLUID_DEFAULTS: Required<CrustedFluidShaderOptions>;
/** A crusted fluid's chunk shading and the uniforms that tune it live. */
export type CrustedFluidSurface = {
    /** For `World.customizeMaterial(block, null, { kind: "seeThrough", hooks })`. */
    hooks: ChunkShadingHooks;
    uniforms: ReturnType<typeof crustUniforms>;
};
declare function crustUniforms(o: Required<CrustedFluidShaderOptions>): {
    /** Six colours, coldest to hottest. */
    palette: import("three/webgpu").UniformArrayNode<string>;
    /** Surface flow, fall flow (blocks/s), cycle seconds, fall stretch. */
    flow: import("./shading").ValueUniform<Vector4>;
    /** Texels per block, plate texels, seam width, far-fade footprint. */
    shape: import("./shading").ValueUniform<Vector4>;
    farAnisotropy: import("./shading").ValueUniform<number>;
    bands: import("./shading").ValueUniform<Vector4>;
    /** Form time, grain, relief, fall crust. */
    life: import("./shading").ValueUniform<Vector4>;
    /** Heat-field scale, base, amplitude, speed. */
    zone: import("./shading").ValueUniform<Vector4>;
    /** Crust self light, crust scene light, glow strength, mean glow. */
    light: import("./shading").ValueUniform<Vector4>;
    /** Face shade of the +-X walls, +-Z walls, underside, top. */
    faceShades: import("./shading").ValueUniform<Vector4>;
    /** Scale on the swell's amplitude and speed. */
    wave: import("./shading").ValueUniform<Vector2>;
};
/**
 * The crusted fluid surface: its lighting hook (the crust replaces the lit
 * colour), its derivative preparation and its wave scale, over uniforms a
 * game can tune live.
 */
export declare function createCrustedFluidSurface(options?: CrustedFluidShaderOptions): CrustedFluidSurface;
export {};
//# sourceMappingURL=crusted-fluid-shader.d.ts.map