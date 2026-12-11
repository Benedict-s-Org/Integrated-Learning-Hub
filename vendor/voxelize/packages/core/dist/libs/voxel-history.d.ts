/**
 * What voxels held before they last changed, for a bounded number of voxels.
 *
 * Every voxel write records here, so a blast that opens a crater records
 * tens of thousands of times a second. Recording is one map read, and one
 * map write for a voxel not held yet. When the store is full the voxel that
 * was first recorded longest ago makes room: its slot in a ring is taken
 * over, with no walk over the map to find it. (A map kept in
 * least-recently-used order by deleting and re-inserting on every touch
 * evicts through its key iterator, which steps over every entry deleted
 * since the map last rebuilt its table: thousands of steps a write once a
 * mass edit has churned it.)
 */
export declare class VoxelHistory {
    readonly capacity: number;
    readonly depth: number;
    private readonly byVoxel;
    private readonly ring;
    private next;
    /**
     * @param capacity Voxels held before the oldest makes room. Below one,
     * nothing is kept.
     * @param depth Values kept for one voxel, oldest dropped first. Below one,
     * nothing is kept.
     */
    constructor(capacity: number, depth: number);
    get size(): number;
    /** Remember `value` as what the voxel named `key` held until now. */
    record(key: string, value: number): void;
    /**
     * What the voxel held `count` changes ago (1 is just before its latest
     * change), or 0 when that is not held.
     */
    previous(key: string, count?: number): number;
    clear(): void;
}
//# sourceMappingURL=voxel-history.d.ts.map