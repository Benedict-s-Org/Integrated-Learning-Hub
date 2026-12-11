import type { Coords3 } from "../../types";
type SeedNode = {
    voxel: Coords3;
    level: number;
};
/** What one light job starts from. */
export type LightSeeds = {
    removals: Coords3[];
    floods: SeedNode[];
    pendingRemovals?: SeedNode[];
};
/**
 * A job's seeds as one list of integers, for the trip to a light worker: how
 * many removals, floods and pending removals, then each removal's voxel and
 * each node's voxel and level. A relight after a crater carries tens of
 * thousands of seeds, and posting them as objects made the page clone every
 * one on its main thread (tens of ms in a single frame); the list's buffer
 * is handed over instead, and the worker rebuilds the nodes on its own time.
 */
export declare function packLightSeeds(lightOps: LightSeeds): Int32Array;
/** The seeds {@link packLightSeeds} packed, as a job holds them. */
export declare function unpackLightSeeds(packed: Int32Array): LightSeeds;
export {};
//# sourceMappingURL=light-seeds.d.ts.map