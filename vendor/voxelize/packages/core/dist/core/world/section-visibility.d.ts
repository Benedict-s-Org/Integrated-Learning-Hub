import { Frustum, Vector3 } from "three/webgpu";
/**
 * All fifteen unordered face pairs connected — the encoding for a section the
 * eye passes straight through (all air, or not yet meshed).
 */
export declare const CONNECTIVITY_FULL = 32767;
/**
 * Distance from the eye to the farthest corner of a perspective camera's
 * near plane: how far into the scene the eye itself can clip.
 */
export declare const nearPlaneReach: (fovDegrees: number, aspect: number, near: number) => number;
/**
 * Whether any voxel within `reach` of the eye (per axis) is opaque: the eight
 * corners of that cube. Below one voxel of width the cube spans at most two
 * voxels per axis, so its corners visit every voxel it touches. This is the
 * test for "the near plane is in rock", where unmeshed interior faces let
 * the camera see through what connectivity calls sealed.
 */
export declare const isEyeInOpaqueVoxel: (position: {
    x: number;
    y: number;
    z: number;
}, reach: number, isOpaqueAt: (vx: number, vy: number, vz: number) => boolean) => boolean;
export type SectionVisibilityGraphOptions = {
    subChunks: number;
    chunkSize: number;
    maxHeight: number;
};
/**
 * Sodium-style section traversal graph. Each meshed section reports which of
 * its face pairs see each other through non-opaque voxels; a BFS from the
 * camera's section walks the graph, only continuing through a section when
 * the face it entered connects to the face it wants to leave by, and never
 * doubling back toward the camera. Sections the walk cannot reach are
 * occluded — enclosed interiors stop paying for the terrain around them.
 *
 * What the walk reaches depends on the section it starts in and on the
 * graph, and on nothing else about the camera, so it is kept until one of
 * those changes: a camera turning or moving inside its section, which is
 * most frames, only retests the reached sections against its frustum and
 * fog.
 */
export declare class SectionVisibilityGraph {
    private options;
    /**
     * Sections by chunk column, `cx` then `cz`, one slot per level. Numbers all
     * the way down: the cull pass asks about every section of every loaded chunk
     * every frame, and a string key per question was a steady stream of garbage.
     */
    private columns;
    private nodeCount;
    /**
     * The walk's work list. Never truncated between walks: setting an array's
     * length to zero gives V8 leave to drop its storage, and the next walk then
     * regrew it push by push, every frame.
     */
    private queue;
    private queueHighWater;
    /**
     * Every section the kept walk reached, once each (the work list repeats a
     * section whose paths merged). Never truncated, as the work list is not.
     */
    private reached;
    private reachedLength;
    private reachedHighWater;
    /** Stamps a section the kept walk reached. */
    private reachedGeneration;
    /** Stamps a section the last `walk` call found in the frustum and fog. */
    private visibleGeneration;
    /** Counts every change to the graph: a section added or removed, a
     * connectivity that changed. */
    private topologyVersion;
    /** The section and graph the kept walk was made from. */
    private walkedFrom;
    private walkedVersion;
    private walkCount;
    private isLastWalkComplete;
    private lastReachedCount;
    private lastVisibleCount;
    private sealedConnectivityCount;
    private frustum;
    private corner;
    constructor(options: SectionVisibilityGraphOptions);
    private nodeAt;
    private heightPerSubChunk;
    addChunk(cx: number, cz: number): void;
    removeChunk(cx: number, cz: number): void;
    setConnectivity(cx: number, cz: number, level: number, connectivity: number): void;
    clear(): void;
    get sectionCount(): number;
    get stats(): {
        sections: number;
        constrained: number;
        reached: number;
        visible: number;
        isComplete: boolean;
        walks: number;
    };
    /**
     * Whether the last {@link walk} started from a loaded section. When the
     * camera stands outside the graph the walk cannot claim anything is hidden,
     * and callers must fall back to frustum-only culling.
     */
    get isComplete(): boolean;
    isSectionVisible(cx: number, cz: number, level: number): boolean;
    isSectionReached(cx: number, cz: number, level: number): boolean;
    /**
     * A whole column's answers at once, one bit a level: the levels the last
     * walk left visible, or with `isReached` the ones it reached. The same
     * answers as {@link isSectionVisible} and {@link isSectionReached} level
     * by level, for a caller that asks about every level of every chunk.
     */
    columnMask(cx: number, cz: number, isReached: boolean): number;
    /**
     * Runs the traversal for the current camera. The walk itself follows only
     * connectivity — frustum and fog decide which reached sections count as
     * visible, never where the walk may go, so the reached set stays a pure
     * "an air path exists" answer that shadow-safe chunks can trust. `fogFar`
     * (in blocks, horizontal) is the fully-fogged distance; `Infinity` disables
     * fog culling.
     *
     * `isSuspended` is the caller saying the air-path proof does not hold for
     * this view: a noclip camera inside rock sees through the unmeshed faces
     * between solid voxels, so connectivity is no evidence that anything is
     * hidden. The walk then reports incomplete and callers fall back to
     * frustum-only culling. A noclip camera in open air is not suspended; it
     * sees exactly what a walking player at the same eye would.
     */
    walk(cameraPosition: Vector3, projectionScreenMatrix: Parameters<Frustum["setFromProjectionMatrix"]>[0], fogFar: number, isSuspended?: boolean): void;
    /**
     * The traversal itself: every section an air path from `start` reaches,
     * stamped and listed. Connectivity alone decides where it goes.
     */
    private traverse;
    private isSectionInRange;
    private ensureNode;
}
//# sourceMappingURL=section-visibility.d.ts.map