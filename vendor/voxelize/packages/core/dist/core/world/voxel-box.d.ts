import type { GeometryProtocol } from "@voxelize/protocol";
import { type Group, Matrix4, type Object3D } from "three/webgpu";
import type { BudgetedWorkOutcome } from "../../libs/instancing/frame-budget";
import type { Coords3 } from "../../types";
/** A box of voxels to mesh on its own, away from the chunks. */
export type VoxelBoxInput = {
    /** The box's lowest corner in the world, where it stands: lights and
     * regional tints are read from the world there. */
    origin: Coords3;
    /** Voxels along x, y and z. */
    size: Coords3;
    /** Raw voxel words, x outermost, then y, then z (a chunk's layout); 0 is
     * air. */
    voxels: Uint32Array;
    /** Rows meshed per worker job, at most a section's height. */
    bandHeight?: number;
    /** Mesh ahead of the chunk queue. */
    isUrgent?: boolean;
    /** Its light is rewritten as it moves (`relightLoneCube`): every piece
     * keeps a mesh of its own rather than riding the shared opaque batch. */
    isRelit?: boolean;
};
export type VoxelBoxMesh = {
    /** The box on its own forks of the chunk materials, its lowest corner at
     * the group's origin. Not added to anything: the caller places and moves
     * it, and its textures ride it wherever it goes (`VoxelBoxTexelFrame`). */
    group: Group;
    triangles: number;
    /** Jobs the box was meshed in, one per band of rows. */
    bands: number;
    /** From the call to every band back from the workers, and the main
     * thread's share of that: filling the bands and building the meshes. */
    totalMs: number;
    mainThreadMs: number;
    /** The most main-thread time any one frame spent building voxel boxes
     * while this one was built (the budget is shared by every box at once). */
    maxSliceMs: number;
    dispose: () => void;
};
/** One band of a box laid out as a single chunk the mesher reads: a cell of
 * air round the box on every side, and one row of the box above and below
 * the band so its faces cull against the rows they meet. */
export type VoxelBoxBand = {
    /** The band's first row of the box. */
    firstRow: number;
    /** Rows of the box the band meshes. */
    rows: number;
    /** The chunk's width and depth (the wider of the box's two, plus the air). */
    side: number;
    /** The chunk's height: the band's rows plus one above and one below. */
    height: number;
    voxels: Uint32Array;
    lights: Uint32Array;
};
export type VoxelBoxBandOptions = {
    size: Coords3;
    voxels: Uint32Array;
    firstRow: number;
    rows: number;
    /** The raw light word at a cell of the box (which may lie past its
     * edges), in the box's own coordinates. */
    lightAt: (x: number, y: number, z: number) => number;
};
/** Lays out one band of a box for the mesher. */
export declare function voxelBoxBand(options: VoxelBoxBandOptions): VoxelBoxBand;
/** One band's chunk, empty: `fillVoxelBoxBand` lays it out a few columns at
 * a time, so a big box never fills in one go. */
export declare function createVoxelBoxBand({ size, firstRow, rows, }: {
    size: Coords3;
    firstRow: number;
    rows: number;
}): VoxelBoxBand;
/** Lays out the band's chunk columns `fromColumn` up to `toColumn` (along
 * x, the chunk's outermost axis). */
export declare function fillVoxelBoxBand({ band, size, voxels, lightAt, fromColumn, toColumn, }: Omit<VoxelBoxBandOptions, "firstRow" | "rows"> & {
    band: VoxelBoxBand;
    fromColumn: number;
    toColumn: number;
}): void;
/**
 * `geometry` cut into pieces of at most `maxTriangles` triangles, each with
 * only the vertices its own triangles use, so building any one piece on the
 * main thread is a bounded unit of work. Pieces start on even triangles, so
 * a quad the mesher wrote as two triangles stays in one piece.
 */
export declare function splitVoxelBoxGeometry({ geometry, maxTriangles, }: {
    geometry: GeometryProtocol;
    maxTriangles: number;
}): GeometryProtocol[];
/** What a run of voxel-box work cost the main thread. */
export type VoxelBoxWorkCost = {
    mainThreadMs: number;
    /** The most any one slice ran while this work was queued, including other
     * boxes' work sharing it. */
    maxSliceMs: number;
};
/**
 * Work every voxel box being built shares, in order, a slice per frame: the
 * frame-paced drain (`createBudgetedDrain`, made by `createDrain`) runs units
 * until the slice has spent its budget, so however many boxes bake at once
 * (a felled tree bakes several) the frame pays one budget for all of them. A
 * unit that throws fails its own run, loudly, never the drain.
 */
export declare class VoxelBoxWork {
    private readonly options;
    private readonly units;
    private readonly drain;
    private sliceMs;
    private lastUnitEndMs;
    private readonly openRuns;
    constructor(options: {
        createDrain: (work: () => BudgetedWorkOutcome) => {
            schedule(): void;
        };
        now: () => number;
        /** A pause between units longer than this starts a new slice. */
        sliceGapMs: number;
    });
    /** Queues `units`, resolving once they have all run. */
    run(units: (() => void)[]): Promise<VoxelBoxWorkCost>;
    private runUnit;
}
/** The bands a box of `rows` rows meshes in, `bandHeight` rows each. */
export declare function voxelBoxBandRows({ rows, bandHeight, }: {
    rows: number;
    bandHeight: number;
}): {
    firstRow: number;
    rows: number;
}[];
/**
 * Where a voxel box's greedy faces take their texels from: the matrix that
 * takes a world position of the box, drawn under `groupWorld`, back to where
 * its voxel was meshed (its origin plus the box-local point). The chunk
 * shader rebuilds a greedy quad's texels from the position and normal it
 * shades (`greedyFaceUv`), so a box that moves or turns, a felled tree coming
 * down, would otherwise slide its textures across itself and flip them as a
 * face turns past 45 degrees. Read through this frame they ride the box at
 * the density they had standing. Identity while the box stands where it was
 * meshed.
 */
export declare function voxelBoxTexelFrame(origin: Coords3, groupWorld: Matrix4, out: Matrix4): Matrix4;
/**
 * One box's `uGreedyFrame`, shared by its forks of the chunk materials. Its
 * value is worked out from the group's world matrix whenever it is read,
 * which the renderer does as it uploads the draw, so it always matches the
 * matrices that draw the box that frame.
 */
export declare class VoxelBoxTexelFrame {
    private readonly origin;
    private readonly group;
    private readonly frame;
    constructor(origin: Coords3, group: Object3D);
    get value(): Matrix4;
}
/** The widest box the world's vertex quantization can hold, in blocks. */
export declare function maxVoxelBoxSide({ positionUnits, positionBias, }: {
    positionUnits: number;
    positionBias: number;
}): number;
//# sourceMappingURL=voxel-box.d.ts.map