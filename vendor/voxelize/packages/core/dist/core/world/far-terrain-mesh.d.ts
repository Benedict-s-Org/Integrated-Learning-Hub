/**
 * The geometry a far-terrain tile becomes, as plain typed arrays so a worker
 * can build it: stepped columns one cell per sample, the way distant blocks
 * look, with the generator's tree crowns standing where its trees stand,
 * skirts down from every tile edge so a coarser neighbour never shows a
 * crack, and seams along the lines a loaded chunk can end on so the layer
 * is never open where the chunks stop.
 * What paints each face (which block, which tint) is decided per fragment
 * from the attributes written here; see far-terrain.ts.
 */
/** What a face is, for the shader to pick its texture. */
export declare const FAR_FACE_KIND: {
    /** The ground's upward face: the material's top, flat covers dithered in. */
    readonly top: 0;
    /** A riser or cliff: the ground block's side, then the strata below it. */
    readonly wall: 1;
    /** A tree crown's face: its species' leaves. */
    readonly crown: 2;
    /** The underside of floating land. */
    readonly bottom: 3;
    /** A crown's trunk: its species' bark. */
    readonly trunk: 4;
    /**
     * A seam through the ground on a line a loaded chunk can end on, painted
     * as a wall. The layer's columns are a shell, and where the chunks stop
     * beside a column standing higher than their real ground the view ran
     * in under its top and out to the sky. A seam is drawn only where the
     * chunks cover one side of it and not the other (far-terrain shading), so
     * it closes exactly that edge and nothing else.
     */
    readonly seam: 5;
    /** The same through a crown the line cuts, painted as its leaves. */
    readonly crownSeam: 6;
    /**
     * What floats on water (a pond's lily pads): its class's top lying on the
     * water over a cell, see-through between its leaves.
     */
    readonly afloat: 7;
};
/**
 * The water level a face carries when no fresh water stands over it (its
 * `column`'s second value; see {@link FarMeshData}).
 */
export declare const FAR_NO_WATER = -32768;
/**
 * Blocks a seam reaches down from the lower of its two columns: past any
 * step the real ground takes within a cell of the line, a cliff included.
 * Under the tops it costs nothing to look at.
 */
export declare const farSeamDepth: (step: number) => number;
export type FarMeshInput = {
    /** World x and z of sample (0, 0). */
    originX: number;
    originZ: number;
    step: number;
    size: number;
    heights: ArrayLike<number>;
    classes: ArrayLike<number>;
    /** RGB per sample (128 = unchanged), or null. */
    tints: ArrayLike<number> | null;
    /** `(top, bottom)` per sample of floating land, or null. */
    sky: ArrayLike<number> | null;
    /**
     * The tree crowns over each cell as `(top, bottom, cover, kind)`, the
     * tile's own (`FarTileData.canopy`), or null for none.
     */
    canopy: ArrayLike<number> | null;
    /** Ground classes the materials name; a sample's class is clamped under it. */
    classCount: number;
    /**
     * Per ground class, 1 where the class is drawn as a surface through its
     * samples instead of stepped columns (`FarTerrainMaterial.smooth`), or
     * null for none.
     */
    smooth?: ArrayLike<number> | null;
    /** The class of the first tree species; a crown wears its species' class. */
    treeClass: number;
    /** The class floating land wears. */
    skyClass: number;
    /** The far water plane's y: nothing under it is built. Null builds all. */
    waterSurface: number | null;
    /**
     * The top of the fresh water standing over each sample (`FarTileData.water`),
     * or null: the faces of a bed under it carry that level, for the shading
     * to draw them through it.
     */
    waterTops?: ArrayLike<number> | null;
    /** What floats on that water per sample (`FarTileData.afloat`), or null. */
    afloat?: ArrayLike<number> | null;
    /**
     * Blocks under the far water plane the land is still built, for a tile
     * the loaded chunks can stand beside. From above the plane hides that
     * floor, but a view down through the chunks' own water near their edge
     * runs out past it, under the plane, and with nothing built there fell
     * onto the seabed far below: a band of deep dark water along the loaded
     * edge over any shoal. Null or 0 builds nothing under the plane.
     */
    submergedDepth?: number | null;
    /**
     * Blocks between the lines a loaded chunk can end on (the chunk size), in
     * world x and z: the tile carries a seam along each one that falls on its
     * cell edges ({@link FAR_FACE_KIND.seam}). Null or 0 builds none, for a
     * tile no chunk will ever stand beside.
     */
    seamEvery?: number | null;
};
/**
 * Vertices a quad is drawn with: its own two triangles, corners
 * `FAR_QUAD_CORNERS`, with no index buffer. The far batch changes whenever a
 * tile lands, and ANGLE's Metal backend (every browser on a Mac) answers a
 * draw from a changed index buffer by waiting for the GPU and scanning the
 * whole buffer for primitive-restart markers on the CPU.
 */
export declare const FAR_QUAD_VERTICES = 6;
/** The quad corner (0-3, counter-clockwise) each of its six vertices is. */
export declare const FAR_QUAD_CORNERS: readonly [0, 1, 2, 0, 2, 3];
/**
 * Components of a position: x, y, z and a zero. Metal reads vertex data at
 * strides of four bytes, and ANGLE answers a 6-byte one by converting the
 * whole buffer into an aligned copy, again after every upload into it.
 */
export declare const FAR_POSITION_SIZE = 4;
/**
 * One mesh's vertex data, `FAR_QUAD_VERTICES` vertices a quad. Positions
 * (`FAR_POSITION_SIZE` a vertex) are relative to the tile's origin
 * (`originX`, 0, `originZ`). `column` is per vertex the ground top of the
 * column the face belongs to and, for a crown or a trunk, the canopy over
 * it (which its leaves are shaded below), for any other face the top of
 * the fresh water standing over it ({@link FAR_NO_WATER} for none); `material` is class, kind,
 * occlusion (255 open) and an unused byte; `tint` is RGB plus the tile's
 * cell size in blocks, which the shader scales its texels to.
 */
export type FarMeshData = {
    position: Int16Array;
    column: Int16Array;
    material: Uint8Array;
    tint: Uint8Array;
    quads: number;
    /** Quads by what they are, for the budget. */
    counts: FarMeshCounts;
    minY: number;
    maxY: number;
};
export type FarMeshCounts = {
    tops: number;
    risers: number;
    skirts: number;
    crowns: number;
    seams: number;
};
/**
 * A 32-bit integer hash of a lattice point and a salt, in [0, 1). The
 * coordinates are mixed in one after the other, so no sign or swap of them
 * maps to the same value and no pattern mirrors across an axis.
 */
export declare function farHash(x: number, z: number, salt: number): number;
/**
 * A tile's land: per cell a column at its sample's height (whole blocks), a
 * wall along every edge whose two columns differ (facing the lower,
 * belonging to the higher), skirts down from the tile's four edges, a seam
 * along every line a loaded chunk can end on (`seamEvery`), and a crown
 * over the cells a forest covers. Nothing under `waterSurface` is
 * built: the far water plane hides it (but see `submergedDepth`). Cell `(i, j)` spans
 * `[i, i + 1) x [j, j + 1)` steps; the last sample row is the next tile's
 * first cell, so this tile walls that shared edge and the next leaves its
 * low edge alone. Open tops of one height, class and tint merge into runs.
 * Crowns are the tile's canopy samples: per cell a box from the crown's
 * underside to its top, with a side wherever one stands out past its
 * neighbour, over shaded ground, standing on a trunk at the finest cells.
 * A class the input marks `smooth` is instead a surface through its
 * samples, with no wall between two of its cells.
 */
export declare function buildFarLandMesh(input: FarMeshInput): FarMeshData | null;
/**
 * Floating land of a tile as boxy slabs, as buildFarSkyArrays lays them out:
 * a top and an underside per cell that carries sky land, a full wall where
 * the land ends, and steps where two land cells' tops or bottoms differ. All
 * faces wear `skyClass`.
 */
export declare function buildFarSkyMesh(input: FarMeshInput): FarMeshData | null;
//# sourceMappingURL=far-terrain-mesh.d.ts.map