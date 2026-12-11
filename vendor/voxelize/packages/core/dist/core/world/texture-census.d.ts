/**
 * What every rendered surface is wearing, and the ledger behind the answer.
 *
 * Every block surface starts life on the magenta-and-black unknown checker
 * and is painted later: atlas slots by their texture group, own-texture
 * faces by their group or a direct texture call, a voxel's isolated face by
 * its block entity. A surface still on the checker once play begins is a
 * defect — a missing texture, a lost paint — and the checker is loud so
 * nobody misses it. The census makes the same fact available as data, so a
 * harness can assert "nothing unpainted" instead of a human squinting at a
 * screenshot, and the fallback fill can make a stage presentable while the
 * real texture is on its way, without hiding that it was needed.
 */
import type { Coords3 } from "../../types";
export type SurfaceKind = "atlas-slot" | "own-face" | "isolated-face";
/**
 * - `unknown`: the checker.
 * - `default`: an isolated face wearing its face's default art while it
 *   waits for the voxel's own paint (blank paper, an empty frame).
 * - `fallback`: painted by {@link World.fillUnpaintedSurfaces}, not by its
 *   own texture.
 * - `painted`: its own art.
 */
export type SurfaceState = "unknown" | "default" | "fallback" | "painted";
export type UnpaintedSurface = {
    kind: SurfaceKind;
    state: Exclude<SurfaceState, "painted">;
    blockId: number;
    blockName: string;
    faceName: string;
    textureGroup: string | null;
    /** Isolated faces only: the voxel whose face this is. */
    voxel?: Coords3;
    /** Isolated faces only: how long the material has existed. */
    ageMs?: number;
};
export type SurfaceTally = {
    total: number;
    painted: number;
    default: number;
    fallback: number;
    unknown: number;
};
export type TextureCensus = {
    atlasSlots: SurfaceTally;
    ownFaces: SurfaceTally;
    isolatedFaces: SurfaceTally;
    /** Every surface not wearing its own art, worst first. */
    unpainted: UnpaintedSurface[];
};
export type TextureFillResult = {
    color: string;
    filled: {
        atlasSlots: number;
        ownFaces: number;
        isolatedFaces: number;
    };
};
export declare function emptyTally(): SurfaceTally;
export declare function tallyState(tally: SurfaceTally, state: SurfaceState): void;
export declare function sortUnpainted(surfaces: UnpaintedSurface[]): UnpaintedSurface[];
export type IsolatedFaceEntry<TMaterial> = {
    blockId: number;
    faceName: string;
    voxel: Coords3;
    material: TMaterial;
    state: SurfaceState;
    createdAt: number;
};
/**
 * Every per-voxel isolated-face material the world has made, with what it
 * is wearing. The world consults it to answer the census, to hand a face
 * its default the moment that default is painted (a chunk can mesh before
 * the registry's textures land), and to fill what is still unknown.
 */
export declare class IsolatedFaceLedger<TMaterial> {
    private byKey;
    private keysByFace;
    private static faceKey;
    get size(): number;
    get(key: string): IsolatedFaceEntry<TMaterial>;
    /**
     * Record a material's current dress. A material seen for the first time
     * is registered; one already known only changes state, so a paint after
     * a seed reads `painted` and a seed after a paint never demotes it.
     */
    note(key: string, entry: Omit<IsolatedFaceEntry<TMaterial>, "state" | "createdAt">, state: SurfaceState, now: number): IsolatedFaceEntry<TMaterial>;
    remove(key: string): boolean;
    /** The entries for one block face in a given state. */
    entriesForFace(blockId: number, faceName: string, state?: SurfaceState): Array<{
        key: string;
        entry: IsolatedFaceEntry<TMaterial>;
    }>;
    entries(): Array<{
        key: string;
        entry: IsolatedFaceEntry<TMaterial>;
    }>;
    clear(): void;
}
//# sourceMappingURL=texture-census.d.ts.map