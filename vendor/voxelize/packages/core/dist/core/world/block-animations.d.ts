import { Mesh } from "three/webgpu";
import { Coords3 } from "../../types";
import { Block, BlockRotation } from "./block";
/**
 * Block animations: a block whose voxel state changed moves from the pose it
 * showed into the pose it shows now, instead of cutting between them.
 *
 * The voxel word stays the only authority — a door is open because its
 * `stage` says so, on the server and on every client — and its geometry per
 * state is still whatever the mesher builds from the block's dynamic
 * patterns. What this adds is purely cosmetic and derived from the
 * replicated state: an `is_animated` block is meshed one geometry per voxel
 * (`Block.isAnimated`), each such mesh is tagged with its voxel, and when a
 * remesh lands showing a different state than the mesh before it, the new
 * geometry is placed at the old pose and eased into its own. Lighting needs
 * no special handling: the moving mesh is the chunk's own geometry, so it
 * wears the chunk material with the vertex light the mesher baked for that
 * voxel.
 *
 * A {@link BlockAnimation} describes the motion in the block's own unrotated
 * frame; the voxel's rotation is applied here, so one declaration serves
 * every facing the block can be placed in. To animate a block: give it
 * `.is_animated(true)` in the server registry, then
 * `world.blockAnimations.register(names, animation)` on the client.
 */
/** The voxel state a rest pose is asked for. */
export type BlockAnimationState = {
    /** The packed voxel word, for anything the two fields below leave out. */
    raw: number;
    stage: number;
    rotation: BlockRotation;
};
/**
 * Where a state's geometry rests, relative to the stage-0 geometry: turned
 * `angle` radians about the hinge, and displaced by `offset` (block-local,
 * before the block's rotation).
 */
export type BlockRestPose = {
    angle: number;
    offset?: Coords3;
};
export type BlockAnimationEasing = (t: number) => number;
export type BlockAnimation = {
    /** The hinge point, in the block's unrotated 0..1 frame. */
    pivot: Coords3;
    /** The hinge axis, in the same frame; it turns with the block. */
    axis: Coords3;
    /** The rest pose of a voxel in the given state. */
    restPose: (state: BlockAnimationState) => BlockRestPose;
    /** How long a move between two rest poses takes. */
    durationMs: number;
    /** Progress curve over 0..1; defaults to {@link easeOutCubic}. */
    easing?: BlockAnimationEasing;
};
export declare const easeOutCubic: BlockAnimationEasing;
/** The state {@link BlockAnimations.snapshot} reports. */
export type BlockAnimationsSnapshot = {
    /** Lower-cased block names with a declared motion. */
    registered: string[];
    trackedCount: number;
    activeCount: number;
    voxels: {
        voxel: Coords3;
        block: string;
        stage: number;
        angle: number;
        restAngle: number;
        progress: number;
        isMoving: boolean;
    }[];
};
/** What the animations read from the world. */
export interface BlockAnimationHost {
    getBlockByIdSafe(id: number): Block | undefined;
    getRawVoxelAt(vx: number, vy: number, vz: number): number;
}
export declare class BlockAnimations {
    private host;
    private animations;
    /** Every animated voxel with a mesh, by the section that owns the mesh. */
    private sections;
    private byVoxel;
    private active;
    constructor(host: BlockAnimationHost);
    /**
     * Declare how the named blocks move between their states. Names are
     * matched case-insensitively, as the registry keys them. Returns a
     * disposer that forgets the declaration again.
     */
    register(names: string | string[], animation: BlockAnimation): () => void;
    get(block: Block): BlockAnimation | undefined;
    /** Voxels currently moving; a diagnostic for tests and the agent. */
    get activeCount(): number;
    /** Voxels with a tracked mesh, moving or at rest. */
    get trackedCount(): number;
    /**
     * What the animations know right now, for the agent harness: the block
     * names with a declared motion, and every tracked voxel with the pose it
     * is showing. `angle` is radians about the hinge from the stage-0 pose;
     * `progress` is 1 at rest.
     */
    snapshot(nowMs: number): BlockAnimationsSnapshot;
    /**
     * The meshes of one chunk section just landed. Every animated voxel among
     * them is compared with the mesh it replaces: same state and the pose
     * carries over (a neighbour's edit remeshed the section mid-swing); a new
     * state and the leaf starts moving from where it visibly was.
     */
    handleSectionMeshed(cx: number, cz: number, level: number, meshes: Mesh[], nowMs: number): void;
    /** The section's meshes are gone (chunk unloaded): forget its voxels. */
    handleSectionUnloaded(cx: number, cz: number, level: number): void;
    /**
     * Knock a tracked voxel `angle` radians off the pose it shows, about its
     * hinge, and let it ease back over `durationMs` with no change of state:
     * a leaf rattled by a blow from the other side. Its coupled parts (the
     * other leaf of a two-voxel unit) are knocked with it, so the pair moves
     * as one. Purely cosmetic, like every motion here. Returns whether a
     * voxel is tracked there.
     */
    nudge(voxel: Coords3, angle: number, durationMs: number, nowMs: number): boolean;
    /** Advance every moving voxel to `nowMs`. Called once per frame. */
    update(nowMs: number): void;
    clear(): void;
    private makeEntry;
    /**
     * Decide how `entry`, which replaces `prev` for the same voxel, starts.
     */
    private continueFrom;
    /**
     * A multi-voxel unit (a door's two leaves) is one object to the eye. Its
     * parts change state in one batch but may land in different sections on
     * different frames; a part that starts late adopts the swing its partner
     * already began so the two finish as one.
     */
    private syncWithPartners;
    /** The pose the voxel visibly has at `nowMs`; `progress` is 1 at rest. */
    private poseAt;
    /**
     * Write the voxel's current pose into its mesh. Returns whether the motion
     * has run its course.
     */
    private applyPoseAt;
}
//# sourceMappingURL=block-animations.d.ts.map