import { Box3, Group, Object3D, Scene, Renderer } from "three/webgpu";
import { LightSourceRegistry } from "./registry";
import { LocalShadowAtlas } from "./shadow-atlas";
import { ShadowFrameLedger } from "./shadow-ledger";
import { LocalLightStats } from "./types";
/**
 * The near plane of a fixture-shadowed light (`fixtureShadow`, while the
 * world's `renderEffects.fixtureShadows` is on; experimental): a fixture's
 * cap and bars past it could occlude the light they hold. Not effective on
 * a lamp whose caps sit flush on its core (0.14 block from its centre):
 * clipped here, and a point light's shadow of them would be far too wide
 * (the glass and light docs page). The shading takes a near plane under
 * `SHADOW_NEAR` as a fixture's and adds eight taps.
 */
export declare const FIXTURE_SHADOW_NEAR = 0.2;
export type ShadowInvalidationCause = "blockEdit" | "chunkMeshed" | "eviction" | "tierChange" | "manualRegion" | "lightMoved" | "lightRotated" | "incompleteDraw";
export interface ShadowInvalidationEntry {
    frame: number;
    slot: number;
    cause: ShadowInvalidationCause;
}
/** Packed per-record shadow data destined for texels 4–5 of the light row. */
export interface ShadowTexelRecord {
    slot: number;
    staticMask: number;
    dynamicMask: number;
    near: number;
    far: number;
    tanHalf: number;
    /** 0..1: how much of the shadow shows while it fades in or out. */
    weight: number;
}
/**
 * The L3 tier: decides which clustered lights earn a shadow slot (with
 * eviction hysteresis so orbiting the camera does not thrash the atlas),
 * owns the cached-static / dynamic-overlay face state machine per slot, and
 * renders the faces the {@link ShadowFrameLedger} grants each frame.
 *
 * A frame with zero shadow slots costs one integer compare in `update` and
 * an early return in `render`.
 */
export declare class LocalShadowScheduler {
    readonly atlas: LocalShadowAtlas;
    /** Ring buffer of the most recent invalidations, for the debug HUD. */
    readonly invalidationLog: ShadowInvalidationEntry[];
    private readonly registry;
    private readonly slots;
    private maxSlots;
    private faceCostUnits;
    private evictionRatio;
    private evictionFrames;
    /** getIsOpaqueAt hook, wired by the world; null skips mount awareness. */
    getIsOpaqueAt: ((vx: number, vy: number, vz: number) => boolean) | null;
    /** Called whenever packed shadow texels must be rewritten. */
    onShadowDataChanged: (() => void) | null;
    private frame;
    private challengerIndex;
    private challengerGeneration;
    private challengerFrames;
    private readonly depthMaterial;
    private readonly faceCamera;
    private readonly casterBatch;
    /** Clears one atlas cell: a WebGPU clear would wipe the whole atlas. */
    private readonly cellClear;
    private readonly borrowedCasters;
    /**
     * Each entity's world bounds, read at most once per shadow frame (and only
     * for an entity right beside a light), for {@link bodyHoldsLight}.
     */
    private readonly bodyBounds;
    private bodyFrame;
    private readonly hiddenObjects;
    private readonly poolMaterialSwaps;
    private readonly viewportScratch;
    /** Overlay-owned casters hidden for the duration of a world-cell render. */
    private readonly worldPassHidden;
    /**
     * Static world geometry near one light, borrowed for its world-cell depth
     * renders so a 13-block torch never pays a traversal of the whole scene
     * graph.
     */
    private readonly worldCellCasters;
    private readonly worldCellRoots;
    /** What a load warmup compiles the casters' depth draws through. */
    private readonly warmupCasters;
    /** Per-slot pool subset scratch; rebuilt for each slot that renders. */
    private readonly slotPoolsScratch;
    /**
     * Static caster collection hook, wired by the world: append every world
     * root (chunk group, region arena page) whose geometry can occlude a
     * light at `(x, y, z)`
     * with range `radius` to `out`. Null falls back to rendering the whole
     * scene per face, which stays correct but pays full-graph traversal.
     */
    getStaticCasterRoots: ((x: number, y: number, z: number, radius: number, out: Object3D[]) => void) | null;
    /** Scratch for per-frame candidate scoring; no per-frame allocation. */
    private readonly candidateScores;
    private readonly candidateIndices;
    private readonly candidateOrder;
    private statsEvictions;
    private statsInvalidations;
    private cachedSlotFrames;
    private activeSlotFrames;
    private readonly shadowFadeMs;
    private readonly now;
    private lastUpdateAt;
    /** Reused by recordForIndex: callers read it at once and keep nothing. */
    private readonly recordScratch;
    constructor(registry: LightSourceRegistry, options: {
        maxShadowedLights: number;
        shadowAtlasSize: number;
        shadowSlotSize: number;
        shadowEvictionHysteresis: {
            ratio: number;
            frames: number;
        };
        shadowFadeMs?: number;
        /** Clock for the shadow fades; tests inject one. */
        now?: () => number;
    });
    get activeSlotCount(): number;
    get slotCapacity(): number;
    /**
     * Quality-tier change: new caps and atlas geometry. Every cached map is
     * dropped (the atlas may have been reallocated at a new size).
     */
    setTierCaps(maxShadowedLights: number, atlasSize: number, slotSize: number): void;
    /** Whether fixture-shadowed lights draw their own fixture (`fixtureShadows`). */
    private isFixtureShadowOn;
    private nearOf;
    /**
     * Turns fixture shadows on or off (`renderEffects.fixtureShadows`): a
     * fixture-shadowed light's faces then start just outside its core and
     * are drawn again; every other light is untouched.
     */
    setFixtureShadows(isOn: boolean): void;
    invalidateAll(cause: ShadowInvalidationCause): void;
    /**
     * A voxel changed. Cached static maps of every slot whose range sphere
     * intersects the edited voxel re-render through the FIFO; edits outside
     * every range cost one AABB test per active slot.
     */
    notifyBlockEdit(vx: number, vy: number, vz: number): void;
    /** Public API: invalidate every cached map intersecting a world region. */
    invalidateRegion(region: {
        min: [number, number, number];
        max: [number, number, number];
    }): void;
    /**
     * A chunk's mesh (re-)built. Cached maps that reach into the chunk baked
     * whatever geometry existed at render time; streaming in late meshes must
     * refresh them or lights shine through terrain that "wasn't there yet".
     */
    notifyChunkMeshed(area: {
        minX: number;
        minZ: number;
        maxX: number;
        maxZ: number;
        maxHeight: number;
    }): void;
    private invalidateBox;
    /**
     * Reconcile shadow slots against the clustered selection. Runs every
     * frame; the scoring loop is O(clustered ≤ 255) and the whole pass is a
     * no-op micro-loop when nothing shadow-requesting is selected.
     */
    update(selectedIndices: Uint32Array, selectedCount: number, cameraX: number, cameraY: number, cameraZ: number, stats: LocalLightStats, 
    /**
     * Lights still rendered while they fade out of the clustered set: a
     * holder among them keeps its slot (and its shadow) until it is gone,
     * but they never take or challenge for one.
     */
    retainedIndices?: Uint32Array, retainedCount?: number): void;
    /** Restart the cache-hit measurement window (benchmark harnesses). */
    resetCacheCounters(): void;
    /**
     * Fill empty slots in score order; evict only through sustained-challenger
     * hysteresis so selection jitter never thrashes cached maps.
     */
    private reconcileSelection;
    /**
     * One frame of shadow fades: a holder whose faces all exist fades its
     * shadow in; a retiring holder fades out and then hands its slot to the
     * challenger that won it (if that light still wants one).
     */
    private advanceShadowFades;
    private holderSlotOf;
    /** Track anchor movement and spot-direction-derived parameters. */
    private refreshSlotGeometry;
    private assignSlot;
    private releaseSlot;
    /**
     * Mount-aware face skipping: a face whose first half-block is buried in an
     * opaque neighbor (the wall a torch hangs on, the ceiling a lantern hangs
     * from) never renders and never samples. Spots always use exactly face 0.
     */
    private computeAllowedMask;
    /**
     * Texel provider for the clustered packer. The record is scratch reused
     * by the next call (the packer runs every frame a shadow fades).
     */
    recordForIndex(index: number): ShadowTexelRecord | null;
    /**
     * Estimated dynamic face units this frame wants, for the ledger
     * reservation taken before CSM renders its cascades. Mirrors exactly what
     * `render` will draw through the dynamic tier — a moving light's pending
     * world refreshes plus every slot's entity overlay faces — so an idle
     * held light with no casters nearby reserves nothing and never squeezes
     * the CSM far cascades or the static FIFO.
     */
    estimateDynamicDemand(entities?: Object3D[]): number;
    /**
     * Builds the pipelines the shadow frame draws with before the first
     * shadowed light needs them: the cell clear, and the depth draws of the
     * static casters within `reach` blocks of `around` (the chunk groups, the
     * region arena pages and GPU terrain buckets there) and of `entities`, each
     * with the override material and into a target of the atlas's formats,
     * as a face render draws them. Built the first time a torch shadowed
     * them, they were skipped for the frames their pipelines took, and the
     * torch's shadows had no terrain in them. Resolves once they are built.
     */
    compilePrograms(renderer: Renderer, casters?: {
        around?: {
            x: number;
            y: number;
            z: number;
        };
        reach?: number;
        entities?: Object3D[];
        /** Casters drawn wherever a light is, hidden or not (GPU buckets). */
        always?: Object3D[];
        /** Instanced pools, drawn with their own depth materials. */
        pools?: Object3D[];
    }): Promise<void>;
    /**
     * Render the faces the ledger grants. Order inside the local tier:
     * moving-light refreshes and entity overlays (dynamic units, reserved)
     * first, then the invalidated-static FIFO (free units only).
     */
    render(renderer: Renderer, scene: Scene, ledger: ShadowFrameLedger, entities: Object3D[] | undefined, instancePools: Group[] | undefined, skipShadowObjects: readonly Object3D[], stats: LocalLightStats, poolBounds?: readonly (Box3 | null)[]): void;
    dispose(): void;
    private renderFace;
    /**
     * Swap every pool mesh onto its depth material for the duration of one
     * shadow frame. Per-face swapping traversed every pool once per rendered
     * face — up to slots x faces full-roster traversals a frame for the same
     * result this single pass produces.
     */
    private applyPoolDepthSwaps;
    private restorePoolDepthSwaps;
    /**
     * Whether an entity draws into this light's overlay: a caster, in reach,
     * and not wrapped around the light itself. The fingerprint and the draw
     * share this, so a face holding only such a body renders nothing.
     */
    private castsInSlot;
    /** The light sits inside the entity's bounds (plus the margin). */
    private bodyHoldsLight;
    private isEntityNearSlot;
    /**
     * Caster fingerprint of one face: every entity intersecting the face's
     * frustum folds its quantized rendered position (and the light anchor)
     * into a hash; `0` means no caster intersects. A spot slot's single face
     * renders along its *cone*, not the cube-face basis, so the axis comes
     * from the slot's aim and the lateral bound is the exact distance from
     * that axis (visible spot response is circular; casters outside it cannot
     * darken anything the light shows).
     *
     * Positions and root rotations are the smoothed, rendered `Object3D`
     * transforms, so a walking or turning creature changes the fingerprint
     * every frame (live shadow) while an idle one holds it steady and serves
     * from the existing overlay cell. Pose-only motion — limb animation, idle
     * sway — deliberately does not refresh: reading it would mean traversing
     * every caster subtree per face per frame, which is the cost this
     * fingerprint exists to remove, and an unmoving caster's frozen shadow
     * silhouette is imperceptible next to re-rendering the whole overlay
     * budget every frame.
     */
    private overlayFaceFingerprint;
    private logInvalidation;
}
//# sourceMappingURL=shadow-scheduler.d.ts.map