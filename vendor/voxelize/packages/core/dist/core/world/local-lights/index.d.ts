import { Box3, Group, Object3D, Scene, Vector3, Renderer } from "three/webgpu";
import type { LocalLightInputs } from "../shading/local-lights";
import { LocalLightAirlight } from "./airlight";
import { LightClusterGrid } from "./clustering";
import { LightSourceRegistry } from "./registry";
import { EmitterBlock, ScannableChunk } from "./scan";
import { ShadowFrameLedger } from "./shadow-ledger";
import { LocalShadowScheduler } from "./shadow-scheduler";
import { BlockLightProfile, LightHandle, LightQualityTier, LocalLightDescriptor, LocalLightSample, LocalLightsOptions, LocalLightStats } from "./types";
export * from "./types";
export { sampleFlicker } from "./flicker";
export { LightSourceRegistry, LIGHT_FLAG_STATIC, LIGHT_FLAG_MASKED, LIGHT_FLAG_FLICKER, LIGHT_FLAG_SHADOW_REQUEST, } from "./registry";
export { LightClusterGrid, MAX_CLUSTERED_LIGHTS, MAX_LIGHTS_PER_CELL, } from "./clustering";
export { BlockProfileTable, SectionTracker } from "./scan";
export type { EmitterBlock, ScannableChunk } from "./scan";
export { BLOCK_LIGHT_OWNERSHIP_GAIN, BLOCK_LIGHT_OWNERSHIP_TAIL, blockLightFloodRemainder, blockLightOwnershipGain, EMISSIVE_LEVELS, LAMBERT_REACH, LAMBERT_WRAP, lambertReachGain, lambertWrapAt, } from "./shader";
export { ShadowFrameLedger } from "./shadow-ledger";
export { LocalShadowScheduler } from "./shadow-scheduler";
export type { ShadowInvalidationCause, ShadowInvalidationEntry, ShadowTexelRecord, } from "./shadow-scheduler";
export { LocalShadowAtlas, POINT_FACE_GUARD_TAN_HALF, SHADOW_FACE_FORWARD, SHADOW_FACE_RIGHT, SHADOW_FACE_UP, SPOT_GUARD_SCALE, linearizeShadowDepth, makeShadowFaceProjection, orientPointFaceCamera, orientSpotCamera, projectPointLightFragment, } from "./shadow-atlas";
/**
 * What the facade needs from the world it lights. Resolved lazily because
 * chunk shape and the block registry only exist after the server handshake.
 */
export interface LocalLightsWorldConfig {
    chunkSize: number;
    maxHeight: number;
    subChunks: number;
    maxLightLevel: number;
}
/**
 * Local light emitters: the engine-owned registry, selection, clustering,
 * and GPU packing behind `world.localLights`. The game declares semantic
 * block profiles and dynamic sources; chunk scanning, diffing, aggregation,
 * culling, and rendering state are owned here.
 *
 * A world that registers no lights and declares no profiles pays one uniform
 * compare per fragment and nothing per frame on the CPU.
 */
export declare class LocalLights {
    readonly options: LocalLightsOptions;
    readonly registry: LightSourceRegistry;
    readonly grid: LightClusterGrid;
    /** The L3 shadow tier: slot selection, cached faces, atlas renders. */
    readonly shadows: LocalShadowScheduler;
    /** The per-frame face-unit budget CSM and local shadows share. */
    readonly shadowLedger: ShadowFrameLedger;
    /**
     * The few lights the camera sees, lighting the air (a screen effect the
     * game adds) and the room (the chunk shader's fill). The game drives its
     * `update` once per drawn frame with the camera's daylight and sight
     * lines; an empty set costs the shaders one integer compare.
     */
    readonly airlight: LocalLightAirlight;
    /** Mutated in place; never reallocated. */
    readonly stats: LocalLightStats;
    private readonly shadowUniforms;
    private shadowLedgerUnitsPerFrame;
    private readonly getWorldConfig;
    private readonly getBlocks;
    private readonly declaredProfiles;
    private readonly declaredProfilesByName;
    private readonly pendingScans;
    /** Per section: when its current scan window opened and the scans in it. */
    private readonly scanWindows;
    private tracker;
    private profileTable;
    private tier;
    private lastCameraX;
    private lastCameraY;
    private lastCameraZ;
    private debugOverlay;
    private isDisposed;
    constructor(options: Partial<LocalLightsOptions>, getWorldConfig: () => LocalLightsWorldConfig, getBlocks: () => Iterable<EmitterBlock>);
    /**
     * Voxel opacity oracle for mount-aware shadow-face skipping, wired by the
     * world adapter. Null disables the skip (all six faces render).
     */
    set getIsOpaqueAt(fn: ((vx: number, vy: number, vz: number) => boolean) | null);
    /**
     * The shared uniform objects every chunk material binds. One set for the
     * whole world; updates are zero-copy.
     */
    /** What the chunk shading reads (shading/local-lights.ts). */
    get shadingInputs(): LocalLightInputs;
    /**
     * Declare (or replace) the semantic light profile for a block id or name.
     * Affects every present and future emitter of that block: all tracked
     * sections rescan through the amortized queue.
     */
    setBlockProfile(block: number | string, profile: BlockLightProfile): void;
    /**
     * Re-resolve every block profile and rescan the loaded world through the
     * bounded queue, for a change to how profiles resolve.
     */
    rebuildProfiles(): void;
    clearBlockProfile(block: number | string): void;
    add(descriptor: LocalLightDescriptor, position: Vector3): LightHandle;
    remove(handle: LightHandle): boolean;
    setPosition(handle: LightHandle, position: Vector3): boolean;
    setDirection(handle: LightHandle, direction: Vector3): boolean;
    setIntensity(handle: LightHandle, intensity: number): boolean;
    setColor(handle: LightHandle, color: [number, number, number]): boolean;
    setRange(handle: LightHandle, range: number): boolean;
    setEnabled(handle: LightHandle, isEnabled: boolean): boolean;
    /**
     * CPU sample of the selected lights' combined irradiance at a point, for
     * entities, held items, and particles. Writes into `out`; no allocation
     * (per-frame callers may reuse one `options` scratch object).
     *
     * `options.floodMask` is the caller's local flood-light level mapped
     * through the mask knee (1 = fully open); masked and shadow-fallback
     * lights multiply by it so an entity behind a wall stops tinting from a
     * blocked light. `options.timeMs` drives the same flicker curve the
     * shader evaluates.
     *
     * `out.claim` and `out.windowFade` mirror the chunk shader's
     * flood-ownership term: consumers that also apply a baked flood tint
     * scale that tint by `blockLightFloodRemainder({ scaledClaim:
     * out.claim × {@link blockLightOwnership}, floodLevel, windowFade:
     * out.windowFade })` so a point covered by analytic lights is never lit
     * by both models and the window-rim crossfade matches the ground
     * (`LightShined` does exactly this).
     */
    queryLocalLights(position: Vector3, out: LocalLightSample, options?: {
        floodMask?: number;
        timeMs?: number;
    }): void;
    setQualityTier(tier: LightQualityTier): void;
    getQualityTier(): LightQualityTier;
    /**
     * The drawing buffer's pixel count; the world feeds it every rendered
     * frame. Past `highResolutionPixels` (with hysteresis) cells keep fewer
     * steady lights, and the ones they drop fade out.
     */
    setRenderPixels(pixels: number): void;
    /**
     * This frame's flicker of every clustered light, for the shaders: the
     * world calls it once a frame with its shader clock, after {@link update}
     * (`LightClusterGrid.updateFlicker`).
     */
    updateFlicker(timeMs: number): void;
    /**
     * Flood-ownership weight of the current tier: `1` on every tier that
     * renders clustered lights (the analytic layer owns visible block-source
     * lighting exclusively — nothing double-lights), `0` at `off`/`potato`
     * (the exact legacy flood frame). This is an invariant, not
     * configuration — read-only introspection for CPU consumers
     * (`LightShined`) that mirror the chunk shader's `uLocalOwnership`
     * uniform; hybrid visible stacking is not a supported state.
     */
    get blockLightOwnership(): number;
    /**
     * 0 off, 1 cell occupancy heatmap, 2 isolated contribution, 3 leak mask,
     * 4 shadow-slot tint, 5 isolated local-shadow visibility, 6 flood-
     * ownership remainder (white = legacy flood renders, black = analytic
     * owns).
     */
    setDebugMode(mode: 0 | 1 | 2 | 3 | 4 | 5 | 6): void;
    getDebugMode(): number;
    /**
     * Wireframe bounds of every selected light, colored by state. Attached to
     * the given parent (typically the world); allocated on first use only.
     */
    showDebugOverlay(parent: {
        add(object: object): void;
    }): void;
    hideDebugOverlay(): void;
    /** A chunk's data arrived or re-arrived: queue every section for a scan. */
    handleChunkLoaded(cx: number, cz: number, chunk: ScannableChunk): void;
    /** A chunk left the render distance: its registrations release now. */
    handleChunkUnloaded(cx: number, cz: number): void;
    /**
     * A voxel changed. Only edits that touch an emitter queue a section
     * rescan; everything else costs one AABB test per active shadow slot.
     *
     * Takes the raw voxel words, not bare ids: rotating a torch in place
     * changes only the rotation bits, yet must re-anchor its light (the scan
     * signatures carry rotation) and refresh cached shadow maps (the stick
     * occludes differently) exactly like swapping the block would.
     */
    handleBlockUpdate(edit: {
        voxel: [number, number, number];
        /** Raw voxel words: id in the low 16 bits, rotation/stage above. */
        oldValue: number;
        newValue: number;
        chunk: ScannableChunk | null;
    }): void;
    /**
     * Per-frame work: drain the bounded scan queue, then run selection and
     * packing (which no-op when nothing changed). Called from `World.update`.
     */
    update(position: Vector3): void;
    /**
     * Open this frame's shadow budget and reserve units for dynamic faces
     * (moving hero lights, entity overlays) before the CSM cascades spend.
     */
    beginShadowFrame(entities?: Object3D[]): void;
    /**
     * Render whatever local shadow faces this frame's remaining budget grants:
     * moving-light refreshes and entity overlays first, then the invalidated
     * static FIFO. A frame with zero shadow slots returns immediately.
     */
    renderShadows(renderer: Renderer, scene: Scene, entities?: Object3D[], instancePools?: Group[], skipShadowObjects?: readonly Object3D[], poolBounds?: readonly (Box3 | null)[]): void;
    /**
     * Invalidate every cached shadow map intersecting `[min, max)` — for game
     * systems that alter occluding geometry outside the block-update stream.
     */
    invalidateShadowRegion(region: {
        min: Vector3;
        max: Vector3;
    }): void;
    /** A chunk mesh (re)built: refresh cached maps that reach into it. */
    handleChunkMeshed(cx: number, cz: number): void;
    /**
     * Builds the shadow frame's own pipelines ahead of the first shadowed
     * light (`LocalShadowScheduler.compilePrograms`), for a load warmup.
     */
    compileShadowPrograms(renderer: Renderer, casters?: Parameters<LocalShadowScheduler["compilePrograms"]>[1]): Promise<void>;
    /** Start a fresh peak-cost measurement window (benchmark harnesses). */
    resetPeakStats(): void;
    dispose(): void;
    private ensureTracker;
    private ensureProfileTable;
    /** Profiles or registry changed: rebuild the table, rescan the world. */
    private invalidateProfiles;
    /**
     * Chunk lookup for late profile changes. Populated by the world adapter;
     * null keeps late declarations working for future loads only.
     */
    getLoadedChunk: (cx: number, cz: number) => ScannableChunk | null;
    private findChunkForSection;
}
export declare const INVALID_LOCAL_LIGHT_HANDLE: number;
//# sourceMappingURL=index.d.ts.map