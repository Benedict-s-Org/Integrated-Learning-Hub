import { LightHandle, LocalLightDescriptor } from "./types";
/** Registry slot index of a handle, without checking it is still live. */
export declare const lightHandleIndex: (handle: LightHandle) => number;
export declare const LIGHT_FLAG_STATIC = 1;
export declare const LIGHT_FLAG_MASKED = 2;
export declare const LIGHT_FLAG_FLICKER = 4;
export declare const LIGHT_FLAG_SHADOW_REQUEST = 8;
/** Its own fixture occludes it (`LocalLightDescriptor.fixtureShadow`). */
export declare const LIGHT_FLAG_FIXTURE_SHADOW = 16;
export declare const LIGHT_SHAPE_POINT = 0;
export declare const LIGHT_SHAPE_SPOT = 1;
export declare const LIGHT_SHAPE_CAPSULE = 2;
/**
 * A light's flicker phase, from the voxel it sits in: every client puts the
 * same torch at the same point of its flicker, whatever order each one
 * registered its lights in. (Keyed to the registry slot, the same torch
 * flickered out of step from one screen to the next.)
 */
export declare const flickerPhaseAt: (x: number, y: number, z: number) => number;
/**
 * Pooled structure-of-arrays storage for every registered local light.
 * Handles are generation-checked packed integers; all mutators are in-place
 * writes with zero allocation. The registry knows nothing about selection,
 * chunks, or the GPU — it is the single source of truth the rest of the
 * system reads.
 */
export declare class LightSourceRegistry {
    readonly capacity: number;
    readonly positions: Float32Array;
    readonly ranges: Float32Array;
    readonly colors: Float32Array;
    readonly intensities: Float32Array;
    readonly shares: Float32Array;
    readonly shapes: Uint8Array;
    readonly flags: Uint8Array;
    /** Spot: direction xyz + cosOuter. Capsule: end offset xyz + 0. */
    readonly aux: Float32Array;
    /** Flicker speed, amplitude, phase, and the spot's inverse cos delta. */
    readonly flickers: Float32Array;
    readonly priorityBiases: Float32Array;
    /** Dense list of alive slot indices, iteration order = allocation order. */
    readonly aliveIndices: Uint32Array;
    aliveCount: number;
    /**
     * Bumped on any mutation that can change selection or packed data; the
     * clustering pass compares it to decide whether any work exists at all.
     */
    revision: number;
    private readonly generations;
    private readonly isAlive;
    private readonly isEnabled;
    private readonly alivePositionOf;
    private readonly freeIndices;
    private freeCount;
    constructor(capacity: number);
    add(descriptor: LocalLightDescriptor, x: number, y: number, z: number): LightHandle;
    remove(handle: LightHandle): boolean;
    /** Slot index for a live handle, or `-1` for stale/invalid ones. */
    resolve(handle: LightHandle): number;
    /**
     * Current generation of a slot, for state keyed to a light's lifetime
     * rather than its slot (selection hysteresis must not survive slot reuse).
     */
    generationAt(index: number): number;
    /** The handle a live slot answers to (meaningless for a free slot). */
    handleAt(index: number): LightHandle;
    isEnabledAt(index: number): boolean;
    setPosition(handle: LightHandle, x: number, y: number, z: number): boolean;
    setDirection(handle: LightHandle, x: number, y: number, z: number): boolean;
    setIntensity(handle: LightHandle, intensity: number): boolean;
    setColor(handle: LightHandle, color: [number, number, number]): boolean;
    setRange(handle: LightHandle, range: number): boolean;
    setEnabled(handle: LightHandle, isOn: boolean): boolean;
}
//# sourceMappingURL=registry.d.ts.map