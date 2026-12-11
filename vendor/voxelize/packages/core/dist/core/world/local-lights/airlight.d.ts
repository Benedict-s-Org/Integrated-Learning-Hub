import { Vector4 } from "three/webgpu";
import type { LightClusterGrid } from "./clustering";
import type { LightSourceRegistry } from "./registry";
import type { LightQualityTier } from "./types";
/**
 * Uniform slots of the air-light set: the steady lights of the richest tier
 * plus room for lights still fading out of it. Compile-time in every shader
 * that reads the set (the air effect, the chunk room fill).
 */
export declare const AIRLIGHT_SLOTS = 12;
export type LocalLightAirlightOptions = {
    /** Steady lights in the set, per quality tier (0 turns the layer off). */
    lightsPerTier: Record<LightQualityTier, number>;
    /** In-scatter per block of air along a view ray. */
    strength: number;
    /**
     * Radius of a light's scattering core, as a fraction of its range: the
     * glow is a broad haze thickening toward the source, never a hot point.
     */
    coreRatio: number;
    /** Soft ceiling on the linear light the air adds to a pixel. */
    maxAdded: number;
    /** Share of the air glow kept under open sky at night. */
    openSkyShare: number;
    /** Fade in and out of the set, in ms (the grid's slot fade). */
    fadeMs: number;
    /** An incumbent's score multiplier against challengers. */
    hysteresis: number;
    /** One set member's line of sight is re-tested every this many ms. */
    visibilityIntervalMs: number;
    /**
     * A line-of-sight hit this close to a light (blocks) still counts as
     * seeing it; the hit block holding the light always does. Kept under
     * half a block: a light one wall away (a lamp in the next room) is
     * hidden, however near the wall stands to it.
     */
    visibilityTolerance: number;
    /** Time constant of the daylight/submersion dimmer, in ms. */
    dimmerMs: number;
    /** Room fill: share of a light's energy bounced onto unlit surfaces. */
    fillStrength: number;
    /** Room fill reaches this multiple of a light's range. */
    fillRangeScale: number;
    /** Room fill core, as a multiple of the air core. */
    fillCoreScale: number;
    /**
     * 1: room fill lands only where the fragment's own flood reaches, so it
     * never passes a wall; 0: unmasked (reaches past the flood, and leaks).
     */
    fillFloodMask: number;
};
export declare const defaultAirlightOptions: LocalLightAirlightOptions;
export type AirlightInput = {
    grid: LightClusterGrid;
    registry: LightSourceRegistry;
    cameraX: number;
    cameraY: number;
    cameraZ: number;
    nowMs: number;
    tier: LightQualityTier;
    /** 0..1: how much of the camera's surroundings the sun lights now. */
    daylight: number;
    /** 0..1: how far under open sky the camera stands. */
    skyExposure: number;
    /** 0..1 camera submersion; the air layer yields to the water optics. */
    submersion: number;
    /**
     * Line of sight from the camera to a light: true when nothing blocks the
     * segment, when the first solid block hit is the block the light sits in
     * (a lamp block, a group's centre inside its ceiling), or when the hit
     * lies within `tolerance` blocks of the light.
     */
    isVisible: (fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number, tolerance: number) => boolean;
};
/**
 * The few local lights the camera can see, for effects that light the air
 * and the room rather than the surface next to each source (plan steps 5
 * and 8). Drawn from the clustered layer's selection, so it inherits that
 * selection's stability; on top, a light keeps its place against a
 * marginally stronger challenger (`hysteresis`), and every change — joining,
 * leaving, losing or regaining line of sight, the day coming up — fades.
 * All per-frame work runs on preallocated arrays.
 */
export declare class LocalLightAirlight {
    readonly options: LocalLightAirlightOptions;
    /** Shared by every material that reads the set; updated in place. */
    readonly uniforms: {
        count: import("..").ValueUniform<0>;
        /**
         * Per member, two `vec4`: position and range `(xyz, range)`, then
         * `(rgb x intensity x fade, scattering core radius)`.
         */
        members: import("..").ArrayUniform<Vector4, "vec4">;
        /**
         * Per member, the air glow's share: line of sight from the camera x
         * the daylight/open-sky/submersion dimmer, in x (yzw unused). Room fill
         * ignores it: a surface's bounce light does not depend on where the
         * camera stands.
         */
        seen: import("..").ArrayUniform<Vector4, "vec4">;
        /** 1 when any member glows in the air (the effect's early out). */
        airActive: import("..").ValueUniform<0>;
        strength: import("..").ValueUniform<0>;
        maxAdded: import("..").ValueUniform<0>;
        fillStrength: import("..").ValueUniform<0>;
        fillRangeScale: import("..").ValueUniform<0>;
        fillCoreScale: import("..").ValueUniform<0>;
        fillFloodMask: import("..").ValueUniform<0>;
    };
    /** Off for A/B captures; the set empties through its fades. */
    isEnabled: boolean;
    private readonly handles;
    private readonly weights;
    private readonly seenWeights;
    private readonly isChosen;
    private readonly isSeen;
    private count;
    private readonly topIndices;
    private readonly topScores;
    private dimmer;
    private lastUpdateAt;
    private lastVisibilityAt;
    private visibilityCursor;
    constructor(options?: Partial<LocalLightAirlightOptions>);
    /** Lights in the set right now, fading ones included. */
    get size(): number;
    update(input: AirlightInput): void;
    /** Highest-scoring selected lights, incumbents boosted; returns count. */
    private pickTop;
    private testVisibility;
    private slotOf;
    private removeAt;
    private writeUniforms;
}
//# sourceMappingURL=airlight.d.ts.map