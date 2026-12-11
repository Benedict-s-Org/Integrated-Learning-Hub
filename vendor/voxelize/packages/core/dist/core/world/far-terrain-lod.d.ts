/**
 * Which far-terrain tiles a viewer draws: a quadtree over the server's
 * levels. A tile splits into its four children while the viewer is within
 * `splitFactor` of its spans, so every level's cells subtend about the same
 * angle, and a tile tall with relief splits further so a mountain keeps its
 * shape at range. A tile whose children are not all built yet keeps
 * drawing itself, so the layer refines without ever opening a hole. Pure:
 * no three.js here.
 */
import type { FarTerrainDescriptor, FarTileKey } from "./far-terrain-tiles";
export type FarLodOptions = {
    /** A tile splits while the viewer is nearer than this many of its spans. */
    splitFactor: number;
    /**
     * A tile also splits while its relief (highest surface minus lowest)
     * exceeds this share of its span, down to `reliefMinLevel`.
     */
    reliefSplit: number;
    reliefMinLevel: number;
};
export declare const DEFAULT_FAR_LOD: FarLodOptions;
export type FarLodPlan = {
    /** Tiles to draw now, each covering its square once. */
    drawn: FarTileKey[];
    /** Tiles the detail rules want, nearest first. */
    wanted: FarTileKey[];
    /**
     * Coarser tiles worth fetching to stand in while their wanted
     * descendants load, coarsest first.
     */
    fallback: FarTileKey[];
};
/** Distance from `(x, z)` to the nearest point of a tile's square. */
export declare function farTileDistance(descriptor: FarTerrainDescriptor, key: FarTileKey, x: number, z: number): number;
export declare function farTileChildren(key: FarTileKey): FarTileKey[];
/**
 * Plan a viewer's tiles out to `distance`. `isBuilt` says whether a tile's
 * mesh is ready to draw; `reliefOf` gives a resident tile's relief in
 * blocks, or null while it is unknown (an unknown relief never splits).
 */
export declare function planFarLod(descriptor: FarTerrainDescriptor, x: number, z: number, distance: number, options: FarLodOptions, isBuilt: (key: FarTileKey) => boolean, reliefOf: (key: FarTileKey) => number | null): FarLodPlan;
//# sourceMappingURL=far-terrain-lod.d.ts.map