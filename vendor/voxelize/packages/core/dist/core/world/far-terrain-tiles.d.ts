/**
 * The pure half of the far-terrain layer: what a tile is on the wire and
 * the chunk-coverage mask that hides the layer under loaded chunks. Which
 * tiles a viewer draws is far-terrain-lod.ts, the geometry a tile becomes
 * far-terrain-mesh.ts. No three.js objects here so every rule is a plain
 * unit test.
 */
/** What the server tells every client about its far terrain (INIT options). */
export type FarTerrainDescriptor = {
    /** Blocks between samples at the finest level; each level doubles it. */
    baseStep: number;
    /** Samples per tile side including the shared edge row (33 -> 32 cells). */
    tileSamples: number;
    /** Detail levels the server serves, 1..4. */
    levels: number;
    /** The y of the far water plane. */
    waterSurface: number;
    /**
     * What each material class is made of, indexed by a sample's class.
     * Absent leaves the colours to the client's palette.
     */
    materials?: FarTerrainMaterial[];
    /** The class floating land is painted with. */
    skyMaterial?: number;
    /** The class of the sea floor, which shallow far water shows through. */
    seabedMaterial?: number;
    /**
     * The water block: turned far water takes the brightness of its texture,
     * as the chunks' water does. Absent leaves that to the first material
     * whose top is a fluid, then to the host's water colour.
     */
    waterBlock?: number;
    /** The tree species tiles' canopy samples name, by index. */
    trees?: FarTerrainTree[];
    /**
     * What one client may ask for: the server refuses the rest of a request
     * past it, and a refused tile is asked again only after the retry window.
     */
    budget?: FarTerrainBudget;
};
/** One client's request budget: a token bucket refilled by wall time. */
export type FarTerrainBudget = {
    tilesPerSecond: number;
    burst: number;
    maxTilesPerRequest: number;
};
/**
 * A tree species: the block its crown is made of and the log it stands on,
 * and the stage its crown's leaves mostly hold (absent: 0), which picks the
 * look they wear where the block has stage faces.
 */
export type FarTerrainTree = {
    leaves: number;
    log: number;
    leavesStage?: number;
};
/** The blocks one material class is made of (registry block ids). */
export type FarTerrainMaterial = {
    /** The block whose upward face is the class's ground. */
    top: number;
    /**
     * The block under it: a wall shows `top`'s side face on its highest
     * block, this block's below for `sideDepth` blocks, and `deep` under that.
     */
    side: number;
    /** The block below the side block (rock under soil); `side` when absent. */
    deep?: number;
    /** Blocks of `side` under the top block before `deep`; 3 when absent. */
    sideDepth?: number;
    /**
     * Blocks lying flat over part of the ground (snow, an outcrop), with the
     * share of it each hides.
     */
    covers?: {
        block: number;
        share: number;
    }[];
    /**
     * Drawn as a surface through the samples instead of stepped columns: for
     * ground the chunks draw as slopes (sand, soft ground laid as leaning
     * faces), so the horizon does not turn to steps where the loaded chunks
     * end. A sample of a class that is not smooth keeps its column and its
     * walls. Absent is stepped.
     */
    smooth?: boolean;
};
/**
 * What one block face looks like from far away: the mean of its texels in
 * linear RGB, whether it takes a sample's regional tint (the face's
 * `stageTintMask`), and the texels themselves (RGBA8 sRGB, `size` square,
 * top row first) when the face has a texture.
 */
export type FarFaceLook = {
    color: readonly [number, number, number];
    isTinted: boolean;
    /** Whether the face is a fluid's surface: drawn as water, not as its texture. */
    isFluid?: boolean;
    pixels?: ArrayLike<number>;
    size?: number;
};
export type FarFaceSide = "top" | "side";
export type FarTileKey = {
    level: number;
    tx: number;
    tz: number;
};
export declare const farTileId: ({ level, tx, tz }: FarTileKey) => string;
/** One decoded tile. Samples are row-major by z then x. */
export type FarTileData = {
    key: FarTileKey;
    /** Blocks between samples. */
    step: number;
    /** Samples per side. */
    size: number;
    /** Top face y per sample. */
    heights: Uint16Array;
    /** Material class per sample. */
    colors: Uint8Array;
    /** `(top, bottom)` per sample of floating land, 0 where none; or null. */
    sky: Uint16Array | null;
    /**
     * RGB tint per sample for the faces that take one, 128 meaning
     * unchanged (a chunk's `biomeTints` encoding); or null for none.
     */
    tints: Uint8Array | null;
    /**
     * The tree crowns over each sample's cell as `(top, bottom, cover, kind)`:
     * top and underside in blocks above the surface, the share of the cell
     * covered (255 all), and the species index with bit 7 on the cell its
     * trunk stands in; or null for none.
     */
    canopy: Uint8Array | null;
    /**
     * The regional look of the water over each sample as premultiplied RGBA
     * (a chunk's `waterTints` encoding: the colour the water takes, times how
     * far it has turned, and that amount); or null where all of it is the
     * world's plain water.
     */
    waters: Uint8Array | null;
    /**
     * The top of the water standing over each sample (the y of its top
     * block's top face), 0 where it is dry or under the sea: such a sample's
     * height and class are its bed's. Or null for none.
     */
    water: Uint16Array | null;
    /**
     * What floats on that water over each sample, as a material class plus
     * one whose top lies on the water (a pond's lily pads), 0 for nothing;
     * or null.
     */
    afloat: Uint8Array | null;
    /** Bytes of the reply payload, for the wire budget. */
    bytes: number;
};
/**
 * A reply payload (already parsed from JSON, or the JSON string) to a tile,
 * or null when it is not one: every array must hold exactly `size * size`
 * samples.
 */
export declare function decodeFarTerrainReply(payload: unknown): FarTileData | null;
/**
 * The mean colour of sRGB RGBA8 pixels in linear RGB, weighted by alpha so
 * a cutout's holes do not darken it; null when every pixel is transparent.
 * Averaged in linear light, as the GPU's filtering of an sRGB texture does.
 */
export declare function meanLinearRgb(pixels: ArrayLike<number>): [number, number, number] | null;
/** World blocks one tile of `level` spans along x and z. */
export declare function farTileSpan(descriptor: FarTerrainDescriptor, level: number): number;
/**
 * How long after loading a chunk column may still count as pending while it
 * owes its mesh. Past this the far layer may show through it again: a
 * section a missing neighbour keeps failing to mesh (the loaded disc's
 * perimeter has no outer halo) must not pin sky over the far layer for the
 * rest of the session, and a chunk that is simply slow gets the old
 * behaviour back, the far layer standing in until its terrain lands.
 */
export declare const CHUNK_PENDING_GRACE_MS = 6000;
/** What the world knows of one chunk column, for `isChunkColumnPending`. */
export type ChunkColumnState = {
    /** The chunk pipeline's stage for the column; null when nothing is known of it. */
    stage: "requested" | "processing" | "loaded" | null;
    /** A loaded chunk whose data and light are in place. */
    isReady: boolean;
    /** A loaded chunk with a mesh job queued or running at some level. */
    isMeshOwed: boolean;
    /** Milliseconds since the chunk loaded; meaningless until it has. */
    loadedForMs: number;
};
/**
 * Whether a chunk column still owes the viewer its terrain: not loaded at
 * all (not even asked for, asked for, or in flight), or loaded within the
 * grace and not ready or with a mesh still being built. A loaded, ready
 * column with no mesh owed is settled: what it draws, which may be
 * nothing, is final until it changes, so the far layer may show where it
 * is genuinely empty. So is one that has owed its mesh past the grace.
 */
export declare function isChunkColumnPending(column: ChunkColumnState, graceMs?: number): boolean;
/**
 * The chunk columns inside the render radius that still owe their terrain
 * (`isChunkColumnPending`): not loaded yet, or loaded with the mesh still
 * being built. Right after arriving
 * somewhere these are the holes the far layer would show through, and from
 * inside a canyon that reads as seeing through the walls for a second; the
 * coverage mask counts them as covered, so sky and fog show there instead
 * until the chunk's own terrain lands, unless the far layer already draws
 * that column away from the viewer. The disc is the one the chunk
 * requests walk; `isPending` answers for one column (a column outside the
 * world, or one loaded and meshed with nothing to draw, is not pending).
 */
export declare function pendingChunksWithin(centerCx: number, centerCz: number, renderRadius: number, isPending: (cx: number, cz: number) => boolean): [number, number][];
/**
 * The chunk-coverage mask: `size x size` texels of chunk columns from
 * `(originCx, originCz)`, 255 where a chunk draws real terrain (or is still
 * on its way, `pendingChunksWithin`) and 0 where the far layer may show.
 * Chunks outside the window are ignored.
 */
export declare function buildCoverageMask(meshedChunks: Iterable<readonly [number, number]>, originCx: number, originCz: number, size: number, into?: Uint8Array): Uint8Array;
/** Whether the mask hides the far layer at world `(x, z)`. */
export declare function isCoveredAt(mask: Uint8Array, originCx: number, originCz: number, size: number, chunkSize: number, x: number, z: number): boolean;
//# sourceMappingURL=far-terrain-tiles.d.ts.map