/**
 * Finished re-meshes waiting to be swapped in until the chunks around them
 * are on screen.
 *
 * A chunk meshed while a neighbour was missing draws a wall along that
 * border (the worker reads a missing neighbour as air). When the neighbour's
 * data lands, the chunk is re-meshed without the wall. Swapped in before the
 * neighbour's own mesh, that re-mesh left the border open for as long as the
 * neighbour took to mesh, and the terrain behind showed through the gap:
 * chunks seemed to blink out and back in along the loading edge. A re-mesh
 * of a section already on screen therefore waits here, its old mesh still
 * drawn, until no ready neighbour is missing its geometry.
 */
export type HeldMeshResult<G> = {
    cx: number;
    cz: number;
    level: number;
    geometries: G;
    connectivity: number;
    generation: number;
    heldAt: number;
};
export declare class BorderSwapHold<G> {
    private held;
    private static keyOf;
    /** Holds `result`; a newer result for the same section replaces it. */
    hold(result: HeldMeshResult<G>): void;
    /** Takes every held result of the eight chunks around (cx, cz). */
    takeAround(cx: number, cz: number): HeldMeshResult<G>[];
    /** Takes results held for at least `maxAgeMs`. */
    takeOlderThan(nowMs: number, maxAgeMs: number): HeldMeshResult<G>[];
    /** Forgets the results of an unloaded chunk. */
    dropChunk(cx: number, cz: number): void;
    get size(): number;
    clear(): void;
}
//# sourceMappingURL=border-swap-hold.d.ts.map