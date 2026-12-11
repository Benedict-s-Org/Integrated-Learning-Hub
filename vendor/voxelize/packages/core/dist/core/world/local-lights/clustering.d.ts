import { Vector3, Vector4 } from "three/webgpu";
import { LightSourceRegistry } from "./registry";
import type { ShadowTexelRecord } from "./shadow-scheduler";
import { LocalLightSample, LocalLightsOptions, LocalLightStats } from "./types";
/**
 * Compile-time slot count of the shader loop. Quality tiers cap how many
 * slots the CPU fills, never this constant, so no tier change recompiles.
 */
export declare const MAX_LIGHTS_PER_CELL = 8;
/** Grid cells per texture row; with 8 slots each, rows are 256 texels wide. */
export declare const GRID_CELLS_PER_ROW = 32;
/** Hard ceiling of the packed set: a grid slot holds `row + 1` in a byte. */
export declare const MAX_CLUSTERED_LIGHTS = 255;
/**
 * A grid slot (R32UI): the light's packed data row + 1 in the low byte (0 is
 * an empty slot and ends the cell's list) and the slot's fade weight 0..255
 * in the high byte. Mirrored by `localLightSlot` in shader.ts.
 */
export declare const SLOT_ROW_MASK = 255;
export declare const SLOT_WEIGHT_SHIFT = 8;
/**
 * Overflow slots per cell: the lights that reach a cell past its slots, lit
 * by the shader the way a slot is (one function) minus the shadow map. Laid
 * out like the grid's slots (row + 1, share byte), so a tier's slot cap
 * never decides whether a lamp lights a cell — only whether it casts a
 * shadow there. Mirrored by `localLightOverflowSlot` in shader.ts.
 */
export declare const OVERFLOW_SLOTS_PER_CELL = 16;
/** Shader-facing flag bits packed into texel 1's `w` (mirrored in shader.ts). */
export declare const PACKED_FLAG_MASKED = 1;
export declare const PACKED_FLAG_FLICKER = 2;
export declare const PACKED_FLAG_SHADOWED = 4;
type LightClusterGridOptions = Pick<LocalLightsOptions, "gridCellSize" | "gridDims" | "maxClusteredLights" | "maxLightsPerCell" | "analyticRadius" | "selectionHysteresis" | "maskKnee" | "fluidSpecularStrength"> & Partial<Pick<LocalLightsOptions, "slotFadeMs" | "fadingRowReserve" | "windowFadeBlocks" | "highResolutionPixels" | "highResolutionLightsPerCell" | "highResolutionHysteresis">>;
/**
 * The world-space clustered light layer: selects the highest-importance
 * registered lights around the camera (deterministically, with hysteresis),
 * bins them into a camera-centered world-aligned cell grid, and packs both
 * into two small data textures every chunk material samples.
 *
 * A cell keeps the lights that light *it* best — ranked by their falloff at
 * the cell, not by distance to the camera — so walking around never changes
 * which lights a corner is lit by. Whatever does change a cell's lights (a
 * light entering or leaving the selection, a rival winning its slot, the
 * resolution gate) fades per slot over `slotFadeMs` instead of popping. Cells
 * live in toroidal storage (world cell mod dims), so a cell keeps its slots
 * and their fades while the window scrolls around it.
 *
 * All per-frame work runs on preallocated scratch; a frame in which neither
 * the registry nor the camera cell changed and nothing is fading does
 * nothing at all.
 */
export declare class LightClusterGrid {
    readonly uniforms: {
        lightGrid: import("three/webgpu").TextureNode<"vec4">;
        lightData: import("three/webgpu").TextureNode<"vec4">;
        /**
         * Per light record row, this frame's flicker: [intensity scale, origin
         * offset xyz] (`updateFlicker`). One texel wide.
         */
        flickerNow: import("three/webgpu").TextureNode<"vec4">;
        /** Per cell, the lights past its slots (`writeCellOverflow`). */
        lightOverflow: import("three/webgpu").TextureNode<"vec4">;
        gridOrigin: import("..").ValueUniform<Vector3>;
        gridCellSize: import("..").ValueUniform<8>;
        gridDims: import("..").ValueUniform<Vector3>;
        /** The window origin's cell mod the dims: its storage cell, per axis. */
        gridStorageOffset: import("..").ValueUniform<Vector3>;
        /**
         * The point the window is centred on (xyz), written every frame, and
         * the rim fade width in blocks (w). The rim fade is continuous in it, so
         * a world point's analytic light never steps when the window scrolls.
         */
        gridCenter: import("..").ValueUniform<Vector4>;
        /** Half extent the window covers around its centre on every frame. */
        gridHalf: import("..").ValueUniform<Vector3>;
        clusteredCount: import("..").ValueUniform<0>;
        maskKnee: import("..").ValueUniform<number>;
        specularStrength: import("..").ValueUniform<1>;
        /** 0..1: how strongly analytic claims suppress the baked flood term. */
        ownership: import("..").ValueUniform<1>;
        debugMode: import("..").ValueUniform<0>;
        emissiveLevels: import("..").ValueUniform<Vector4>;
    };
    /** Selected registry slot per rank; `selectedCount` entries are live. */
    readonly selectedIndices: Uint32Array;
    selectedCount: number;
    /**
     * Registry slot per packed data row: the selection in rank order, then
     * the lights that left it but are still fading out of their cells.
     */
    readonly packedIndices: Uint32Array;
    packedCount: number;
    /**
     * Shadow-slot data source, wired by the facade once the shadow scheduler
     * exists. Null keeps every record unshadowed (Engine PR A behavior).
     */
    shadowProvider: ((index: number) => ShadowTexelRecord | null) | null;
    private readonly registry;
    private readonly gridDims;
    private readonly cellCount;
    private readonly gridTexture;
    private readonly dataTexture;
    private readonly overflowTexture;
    private readonly overflowData;
    private readonly gridData;
    private readonly lightData;
    private readonly flickerData;
    private readonly flickerTexture;
    /** Whether the last `updateFlicker` wrote a flame (see there). */
    private hasFlickerRows;
    private readonly heapScores;
    private readonly heapIndices;
    private readonly sortedScores;
    /**
     * Generation of the light selected in the previous pass, per slot; `0` is
     * never a live generation. Keying hysteresis to the generation (not the
     * slot) keeps a freshly added light from inheriting the boost of a removed
     * one that happened to reuse its slot.
     */
    private readonly selectedGenerations;
    /** Pass stamp per registry slot: the light joined the selection then. */
    private readonly entryStamps;
    /**
     * When each light joined the selection, while it still fades in: its
     * share of a cell's overflow ramps up with the same curve its
     * slots do, so a light entering the selection never pops in where it
     * overflows. `enteringLights` lists the ones still ramping.
     */
    private readonly entryTimes;
    private readonly isEntering;
    private readonly enteringLights;
    private enteringCount;
    /** sampleFlicker's [scale, dx, dy, dz], reused per sample. */
    private readonly flickerScratch;
    private nowMs;
    /** Cells the last pass offered lights to (`touchedCells[0..n)`). */
    private lastTouchedCount;
    /** Packed row per registry slot for the current pass; -1 unpacked. */
    private readonly rowOf;
    /** Where each light stood when last packed, to tell motion from rivalry. */
    private readonly packedPositions;
    private readonly slotHandles;
    private readonly slotWeights;
    /** 1: the slot is (fading into) steady; 0: it is fading out. */
    private readonly slotTargets;
    private readonly cellSlotCounts;
    /** World cell each storage cell last held, to spot a scroll's new cells. */
    private readonly cellTags;
    private readonly isCellTagged;
    private readonly desiredLights;
    private readonly desiredImportances;
    private readonly desiredCounts;
    /**
     * Per cell, the most important light reaching it that is not static (a
     * held torch, a lantern on a creature): -1 when none does. It keeps a slot
     * past the cap, see `reserveDynamicSlots`.
     */
    private readonly reservedLights;
    private readonly reservedImportances;
    private readonly cellStamps;
    private readonly cellVisits;
    private readonly touchedCells;
    private readonly visitedCells;
    private readonly occupiedCells;
    private occupiedCount;
    /**
     * Every light offered to each cell this pass, slot or not: a linked list
     * per cell (`offerHead`, valid while the cell's stamp is this pass's),
     * so the overflow can be merged after the slots are settled.
     */
    private readonly offerHead;
    private offerLight;
    private offerNext;
    private offerImportance;
    private offerCount;
    /** Cells whose overflow slots hold anything right now. */
    private readonly overflowCells;
    private readonly hasOverflow;
    private overflowCount;
    private isOverflowDirty;
    private overflowRows;
    private overflowShares;
    private overflowRanks;
    private readonly activeCells;
    private readonly isCellActive;
    private activeCount;
    private readonly mergeHandles;
    private readonly mergeWeights;
    private readonly mergeTargets;
    private readonly isPreviousMatched;
    private maxClusteredLights;
    private maxLightsPerCell;
    private analyticRadius;
    private readonly selectionHysteresis;
    private readonly slotFadeMs;
    private readonly fadingRowReserve;
    private readonly windowFadeBlocks;
    private readonly highResolutionPixels;
    private readonly highResolutionLightsPerCell;
    private readonly highResolutionHysteresis;
    private isHighResolution;
    /** The next pack starts every cell fresh: its lights at full weight. */
    private isResetPending;
    private passStamp;
    private lastFadeAt;
    private lastRegistryRevision;
    private lastCameraCellX;
    private lastCameraCellY;
    private lastCameraCellZ;
    private isForceDirty;
    constructor(registry: LightSourceRegistry, options: LightClusterGridOptions);
    setTierCaps(caps: {
        maxClusteredLights: number;
        maxLightsPerCell: number;
        analyticRadius: number;
        fluidSpecularStrength: number;
        blockLightOwnership: number;
    }): void;
    /**
     * A camera jump larger than the analytic radius means the previous
     * selection belongs to somewhere else entirely; hysteresis must not drag
     * it across the map, and nothing there should fade in from black.
     */
    resetHysteresis(): void;
    /**
     * The drawing buffer's pixel count, fed every frame. Crossing the
     * high-resolution gate (with hysteresis) changes how many steady lights a
     * cell keeps; the cells that lose or gain one fade like any other change.
     */
    setRenderPixels(pixels: number): void;
    get isHighResolutionGate(): boolean;
    dispose(): void;
    /**
     * Selection + binning + packing when the registry or the camera's grid
     * cell moved since the last pass, then this frame's slot fades.
     */
    update(cameraX: number, cameraY: number, cameraZ: number, stats: LocalLightStats, nowMs?: number): void;
    /**
     * Writes this frame's flicker of every packed light for the shaders
     * (`uniforms.flickerNow`): `sampleFlicker` at `timeMs`, the clock the
     * frame's other shader motion reads, once a light instead of once a
     * fragment. Call it every drawn frame, after {@link update}. A frame
     * with no flickering light packed uploads nothing.
     */
    updateFlicker(timeMs: number): void;
    /**
     * CPU mirror of the shader's light response, for entities and particles:
     * accumulates the falloff-weighted color of every light the point's cell
     * holds, scaled by each slot's fade, with the same spot/capsule shaping,
     * shader-matched flicker, and — when the caller supplies its local flood
     * level — the same occlusion mask the world surfaces use, so an entity
     * behind a wall stops tinting from the light the wall blocks. Mirrors the
     * chunk shader's per-fragment structure exactly: only lights present in
     * the point's grid cell contribute — color and claim alike — so a point
     * outside the window or in an overflowed cell keeps its flood look on
     * entities just as it does on blocks, and both the color and `out.claim`
     * (the unoccluded luminance claim that drives the flood remainder) carry
     * the same window fade the shader applies, keeping the combined block
     * light continuous across the rim. Zero allocation; the caller owns `out`
     * and may reuse one `options` scratch object across calls (`floodMask` is
     * the knee-mapped local flood level, 1 = fully open; `timeMs` drives the
     * same flicker curve the shader evaluates).
     */
    sampleIrradiance(point: [number, number, number], out: LocalLightSample, options?: {
        floodMask?: number;
        timeMs?: number;
    }): number;
    /**
     * Rewrite only the shadow-facing data (flags bit 2 + texels 4–5) of every
     * packed record. Runs when shadow slots change on a frame where the main
     * pack did not — a ≤ 32 KB re-upload, counted in stats.
     */
    refreshShadowTexels(stats: LocalLightStats): void;
    /** Mirrors `localLightWindowFade` in shader.ts. */
    private windowFadeAt;
    /** Toroidal storage cell of a world cell, mirroring `localLightCell`. */
    private storageIndex;
    private gridBaseOf;
    /** Steady lights a cell may keep this frame. */
    private slotCap;
    private clearCellState;
    private encodeWeight;
    private writeShadowTexels;
    private select;
    private siftDown;
    private pack;
    /**
     * Gives each touched cell's most important non-static light a slot past
     * the cap when the cap's ranking left it out. A static light that loses
     * its slot still shows through its flood; a dynamic one (the torch in the
     * player's hand) has no flood, so losing the slot blacked its light out
     * across the whole 8-block cell, a hard line on the cell border. Nothing
     * is evicted to make room: an evicted static would fall back to its flood,
     * which the dynamic light's claim then dims. The shader and the CPU sample
     * read up to `MAX_LIGHTS_PER_CELL` and stop at the first empty slot, so a
     * cap-plus-one list needs nothing else. Returns how many lights it placed.
     */
    private reserveDynamicSlots;
    /**
     * Offer a light to a cell's desired list (importance descending, ties to
     * the lower registry slot, so the order never depends on the camera).
     * Returns 1 when a light fell off a full list.
     */
    private offerToCell;
    /**
     * One cell's new slot list: its desired lights (keeping the weight of any
     * it already held), then the lights it held that are still alive and
     * still reach it but lost their place, fading out from where they were.
     */
    private reconcileCell;
    /** Starting weight of a light new to a cell. */
    private entryWeight;
    private reachesCell;
    private writeCellSlots;
    /** Advance every fading slot by one frame, dropping finished fade-outs. */
    private stepFades;
    private recordOffer;
    /** How far light `i` has faded in since it joined the selection, eased. */
    private presenceOf;
    /**
     * While lights are still fading into the selection, their share of each
     * cell's overflow grows every frame: rebuild the overflow of the cells the
     * last pass offered lights to, then retire the lights whose fade is done.
     */
    private stepEntries;
    /** The eased weight a cell's slot list gives light `i`, 0 when absent. */
    private slotWeightOf;
    /**
     * The cell's overflow list: every light offered to it this pass, each by
     * the share its slot leaves (all of it without a slot, `1 - w` while a
     * slot fades, ramping in with a light new to the selection), strongest
     * first when more than `OVERFLOW_SLOTS_PER_CELL` want in. The shader
     * lights these exactly like slots, minus the shadow map, so a lamp a full
     * cell cannot slot still lights it the way it lights the next cell: no
     * line along the cell edge.
     */
    private writeCellOverflow;
    /** Empties every cell's overflow (the next pass rebuilds them). */
    private clearOverflow;
    private overflowBaseOf;
    /** Masked by the flood (`PACKED_FLAG_MASKED`), as `writeShadowTexels` packs it. */
    private isMaskedLight;
}
export {};
//# sourceMappingURL=clustering.d.ts.map