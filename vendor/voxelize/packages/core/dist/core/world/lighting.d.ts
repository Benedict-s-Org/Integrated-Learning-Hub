import { Coords2, Coords3 } from "../../types";
import { LightColor } from "../../utils";
import { Block, BlockRotation } from "./block";
import { Chunk } from "./chunk";
export { packLightSeeds, unpackLightSeeds } from "./light-seeds";
export type LightNode = {
    voxel: Coords3;
    level: number;
};
export type BoundingBox = {
    min: Coords3;
    shape: Coords3;
};
export type LightJob = {
    jobId: string;
    color: LightColor;
    lightOps: {
        removals: Coords3[];
        floods: LightNode[];
        /**
         * Removal-BFS nodes left over from a prior job that hit the worker's
         * node budget (see `light-worker.ts`'s `removeLightsBatch`). Unlike
         * `removals`, these already had their own light zeroed and must not be
         * re-read/re-zeroed — only their neighbours still need visiting.
         */
        pendingRemovals?: LightNode[];
    };
    boundingBox: BoundingBox;
    retryCount: number;
    batchId: number;
};
export type LightBatchResult = {
    color: LightColor;
    modifiedChunks: LightWorkerModifiedChunk[];
    borderNeighbors: LightWorkerBorderNeighbor[];
    boundingBox: BoundingBox;
};
export type LightBatch = {
    batchId: number;
    totalJobs: number;
    completedJobs: number;
    results: LightBatchResult[];
    jobs: LightJob[];
    /**
     * Jobs of this batch that have not been handed to a worker yet, grouped by
     * the chunk snapshot they share. Dispatch copies every chunk a group's
     * light can reach, so groups wait here as cheap descriptors instead of as
     * multi-megabyte copies.
     */
    pendingDispatch: LightJobGroup[];
};
/**
 * The jobs of one batch that read the same chunks, sent to one worker over
 * one snapshot.
 *
 * A batch builds a job per colour, and an edit's four colours cover almost
 * the same box: sent apart, each carried its own copy of every chunk in it,
 * so a fire spreading through a forest copied the same sixty chunks four
 * times a batch. The worker runs a group's jobs one after another on the one
 * copy; a chunk's light word holds all four channels and each job's result
 * is merged through its own colour mask, so they do not disturb each other.
 */
export type LightJobGroup = {
    jobs: LightJob[];
    /** The chunk rectangle the snapshot is laid out on, inclusive. */
    minChunk: Coords2;
    maxChunk: Coords2;
    /**
     * For each cell of the rectangle (x major, z minor, the order the
     * snapshot is sent in), whether any seed's light can reach that chunk.
     * Light travels at most `maxLightLevel` columns sideways from where it
     * starts — the same bound a job's box is built from — so a chunk further
     * than that from every seed is sent as absent, and the worker's floods
     * stop at it. A box grown around seeds along a diagonal or a ring is
     * mostly such chunks.
     */
    reachable: boolean[];
    reachableCount: number;
};
export type LightOperations = {
    removals: {
        sunlight: Coords3[];
        red: Coords3[];
        green: Coords3[];
        blue: Coords3[];
    };
    floods: {
        sunlight: LightNode[];
        red: LightNode[];
        green: LightNode[];
        blue: LightNode[];
    };
    hasOperations: boolean;
};
export type ProcessedUpdate = {
    voxel: Coords3;
    oldId: number;
    newId: number;
    oldBlock: Block;
    newBlock: Block;
    oldRotation: BlockRotation;
    newRotation: BlockRotation;
    oldStage: number;
    stage: number;
};
export type LightWorkerResult = {
    jobId: string;
    modifiedChunks: LightWorkerModifiedChunk[];
    /**
     * Chunks the job did not write light into but whose meshes read a voxel
     * it did: a light set in a chunk's border column shades the faces of the
     * chunk next door (and the diagonal one at a corner). They carry no
     * lights to merge — only the y-range to remesh.
     */
    borderNeighbors: LightWorkerBorderNeighbor[];
    /**
     * Set when the worker hit its node budget mid-flood (e.g. a long open
     * sunlight shaft under a floating island) and deferred the rest of the
     * BFS rather than dropping it. The caller resubmits these as a follow-up
     * job on the same bounding box so the region ends up fully lit instead of
     * permanently partial.
     */
    pendingFloods?: LightNode[];
    pendingRemovals?: LightNode[];
};
export type LightWorkerBorderNeighbor = {
    coords: Coords2;
    minY: number;
    maxY: number;
};
export type LightWorkerModifiedChunk = {
    coords: Coords2;
    lights: Uint32Array;
    minY: number;
    maxY: number;
};
export declare const VOXEL_NEIGHBORS: number[][];
export type VoxelLightVolumeOptions = {
    chunkSize: number;
    maxHeight: number;
    maxLightLevel: number;
    minChunk: [number, number];
    maxChunk: [number, number];
};
/**
 * The narrow slice of the world that the client-side lighting algorithms
 * sense and mutate: voxel/block lookups plus light reads and writes. The
 * {@link World} satisfies this structurally, and tests can substitute a
 * plain in-memory implementation.
 */
export interface VoxelLightVolume {
    options: VoxelLightVolumeOptions;
    getBlockAt(px: number, py: number, pz: number): Block | null;
    getVoxelAt(px: number, py: number, pz: number): number;
    getVoxelRotationAt(px: number, py: number, pz: number): BlockRotation;
    getVoxelStageAt(px: number, py: number, pz: number): number;
    getSunlightAt(px: number, py: number, pz: number): number;
    setSunlightAt(px: number, py: number, pz: number, level: number): void;
    getTorchLightAt(px: number, py: number, pz: number, color: LightColor): number;
    setTorchLightAt(px: number, py: number, pz: number, level: number, color: LightColor): void;
}
export declare function floodLight(world: VoxelLightVolume, queue: LightNode[], color: LightColor, min?: Coords3, max?: Coords3): void;
export declare function removeLight(world: VoxelLightVolume, voxel: Coords3, color: LightColor): void;
/**
 * Batch remove light from multiple voxels that previously emitted the same light color.
 * This drastically improves performance when many contiguous light sources are removed at once.
 */
export declare function removeLightsBatch(world: VoxelLightVolume, voxels: Coords3[], color: LightColor): void;
export declare function analyzeLightOperations(world: VoxelLightVolume, processedUpdates: ProcessedUpdate[]): LightOperations;
/** Every removal and flood seed across all colors — the work a batch buys. */
export declare function countLightSeeds(ops: LightOperations): number;
/**
 * Put built jobs back into an operation set — the inverse of
 * {@link buildLightJobs}.
 *
 * A memory-pressure shed drops a job's serialized chunk copies, which is the
 * allocation that matters, but it must not drop the seeds the job carried:
 * they describe voxel changes that are already applied and already meshed
 * with their old light, and nothing else ever comes back for them. A pit cut
 * into stone under pressure used to stay black until a reload, because the
 * shed nulled the pending ops and the log counted them as zero. Boxes and
 * clusters are recomputed when the seeds are built into jobs again, so only
 * the seeds need to survive.
 */
export declare function foldLightJobsBack(accumulated: LightOperations | null, jobs: Pick<LightJob, "color" | "lightOps">[]): LightOperations | null;
export declare function mergeLightOperations(existing: LightOperations, newOps: LightOperations): LightOperations;
export declare function buildLightJobs(lightOps: LightOperations, batchId: number, options: VoxelLightVolumeOptions, allocateJobId: (color: LightColor) => string): LightJob[];
/**
 * Sort a batch's jobs into the groups that share a chunk snapshot: jobs
 * whose chunk rectangles touch go to one worker together, and jobs with no
 * chunk in common stay apart so they still run side by side.
 */
export declare function groupLightJobs(jobs: LightJob[], options: Pick<VoxelLightVolumeOptions, "chunkSize" | "maxLightLevel">): LightJobGroup[];
/**
 * Write one colour of a worker's light for `chunk` over the chunk's own,
 * inside the job's box and between rows `minY` and `maxY` (both included):
 * the rows the job wrote into, as the worker reports them. The rest of the
 * worker's copy is the chunk as it stood when the copy was made.
 */
export declare function mergeSingleColorResult(chunk: Chunk, lights: Uint32Array, color: LightColor, boundingBox: BoundingBox, minY?: number, maxY?: number): void;
export declare function getLightColorMask(color: LightColor): number;
//# sourceMappingURL=lighting.d.ts.map