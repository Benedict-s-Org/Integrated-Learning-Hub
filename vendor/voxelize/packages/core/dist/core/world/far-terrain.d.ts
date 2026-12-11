import { MessageProtocol } from "@voxelize/protocol";
import { Color, Group, Vector3 } from "three/webgpu";
import { type Block } from "./block";
import { FarBatch, type FarBatchSlot } from "./far-terrain-batch";
import { FarLodOptions } from "./far-terrain-lod";
import { FarMeshCounts, FarMeshData, FarMeshInput } from "./far-terrain-mesh";
import { type FarShadowInput } from "./far-terrain-shadow";
import { FarFaceLook, FarFaceSide, FarTerrainDescriptor, type FarTerrainMaterial } from "./far-terrain-tiles";
import { type FarTerrainSharedUniforms } from "./shading/far-terrain";
/** The method a client calls for far-terrain tiles, and its reply's name. */
export declare const FAR_TERRAIN_METHOD = "vox-builtin:far-terrain";
export type { FarTerrainSharedUniforms };
export { CHUNK_DAYLIGHT, CHUNK_WATER_FRESNEL, CHUNK_WATER_TINT, } from "./shading/far-terrain";
/** A tile's meshes, built off the main thread. */
export type FarBuiltTile = {
    land: FarMeshData | null;
    sky: FarMeshData | null;
    buildMs: number;
};
export type FarTerrainOptions = {
    /**
     * How far past the viewer the layer reaches, in blocks; 0 turns it off.
     */
    distance: number;
    /**
     * Linear RGB per class, flattened, for a server whose descriptor names no
     * `materials`. A class past the end takes the last entry; an empty
     * palette draws grey.
     */
    palette: ArrayLike<number>;
    /**
     * What a block face looks like from afar, texels included (the world
     * reads them off the atlas), or null while its texture is not painted
     * yet. Used to paint the descriptor's `materials`.
     */
    faceLook: ((block: number, side: FarFaceSide, stage: number) => FarFaceLook | null) | null;
    /**
     * How long a face may stay unreadable before the layer paints it grey and
     * says so, rather than never drawing.
     */
    faceLookTimeoutMs: number;
    /** The far water plane's colour. */
    waterColor: Color | string | number;
    /**
     * Colour of floating land's top and of its underside and walls, when the
     * descriptor names no `skyMaterial`.
     */
    skyTopColor: Color | string | number;
    skySideColor: Color | string | number;
    /**
     * The outer share of the reach across which the layer thins into the
     * haze, reaching it at the reach, so its edge never cuts against the sky.
     */
    edgeBand: number;
    /** How the layer chooses each tile's level of detail. */
    lod: FarLodOptions;
    /** How long a tile takes to dissolve in or out when the detail changes. */
    fadeMs: number;
    /** Tiles kept resident at most; the least recently drawn leave first. */
    maxResidentTiles: number;
    /**
     * A tile no plan has drawn for this long leaves even under the cap: long
     * enough that a trip away and back (a teleport home) finds the tiles it
     * left still resident.
     */
    evictAfterMs: number;
    /**
     * Chunk columns nearer the viewer's than this, in chunks, show sky and
     * fog while still on their way, whatever tile could stand in: right by
     * the viewer, a coarse tile shows through the walls of a canyon. Further
     * out any drawn tile stands in. 0 lets one stand in everywhere. The
     * default 1 guards only the viewer's own column: a wider guard opened
     * holes of fog right ahead of anyone flying faster than chunks load.
     */
    pendingGuardRadius: number;
    /** Tile builds in flight at once. */
    maxBuildsInFlight: number;
    /**
     * Builds a tile's meshes; the default hands it to a worker. A test, or a
     * host without workers, passes its own.
     */
    buildMesh: ((input: FarMeshInput) => Promise<FarBuiltTile | null>) | null;
    /**
     * Casts the sun shadow lines (far-terrain-shadow), as half floats; the
     * default hands it to the mesh workers. A host that builds its own meshes
     * gets no shadows unless it passes this too.
     */
    castShadow: ((input: FarShadowInput) => Promise<{
        lines: Uint16Array;
        buildMs: number;
    } | null>) | null;
    /** Tiles one request may name; the server caps it too. */
    maxTilesPerRequest: number;
    /** Least time between two requests. */
    requestIntervalMs: number;
    /** A requested tile that has not arrived in this long is asked again. */
    retryAfterMs: number;
    /**
     * Tiles of the server's budget (`descriptor.budget`) never spent, so a
     * request that arrives sooner after the last than it was sent is not
     * refused for the difference.
     */
    budgetHeadroom: number;
    /** Main-thread time one update may spend reading faces. */
    buildBudgetMs: number;
    /**
     * Blocks of the loaded area's outer edge that hand over to the far layer
     * across a dithered band, up to half a chunk; 0 (the default) keeps the
     * edge hard (see `WorldOptions.farTerrainSeamBand`).
     */
    seamBand: number;
};
/**
 * Whether a face takes the regional tint from far away: whenever the chunks
 * tint it by region up close, by either of the two ways a face opts in. A
 * staged face names the stages that take it (`stageTintMask`, a plant's
 * green); a plain face takes it whole (`regionalTint`, ground whose colour
 * is the region's). Reading only the first left the second untinted past
 * the chunks, and the land changed colour where they end.
 */
export declare function farFaceTakesTint(face: {
    stageTintMask?: number;
    regionalTint?: boolean;
}): boolean;
/**
 * What a block's upward (`top`) or sideways (`side`) face looks like from
 * far away, for `FarTerrainOptions.faceLook`: the texels the chunks paint
 * it with (read off the atlas its chunk material samples), their mean in
 * linear RGB, and whether it takes the regional tint. Null while its
 * texture is not painted yet. A block the registry lacks, or a face whose
 * material is not an atlas, answers grey and says so: the far layer still
 * draws. A game's world and the world viewer both read faces through it.
 */
export declare function readFarFaceLook(block: Block | undefined, blockId: number, side: FarFaceSide, stage: number, materialOf: (block: Block, faceName: string) => {
    map?: unknown;
} | undefined): FarFaceLook | null;
/** Counters a harness can read to prove the budget. */
export type FarTerrainStats = {
    isActive: boolean;
    distance: number;
    /** Detail levels drawn this frame. */
    rings: number;
    tilesRequested: number;
    tilesReceived: number;
    tilesRejected: number;
    bytesReceived: number;
    tilesBuilt: number;
    tilesResident: number;
    /** Tiles drawn this frame, and those the detail rules want. */
    tilesDrawn: number;
    tilesWanted: number;
    /** Tiles drawn this frame at each level, finest first. */
    levelCounts: number[];
    /** Tile meshes (land + sky) shown. */
    meshes: number;
    /** Pages of the batch the tile meshes are drawn from, one draw call each. */
    batchPages: number;
    /** Main-thread ms the last update spent (planning, requests, mask). */
    lastUpdateMs: number;
    /** Highest `lastUpdateMs` since the counters were last read. */
    peakUpdateMs: number;
    /** Main-thread ms spent across every update, and how many there were. */
    totalUpdateMs: number;
    updates: number;
    /** Mask rebuilds. */
    maskRebuilds: number;
    /** Chunk columns inside the render radius the last mask covered because
     * they were still on their way (not loaded yet), inside the guard radius
     * or under no drawn tile: 0 once everything inside has landed. */
    pendingCovered: number;
    /** Loaded chunks hidden while the far layer stands in for their unfinished meshes. */
    chunksHeld: number;
    /**
     * Chunk columns still on their way the last mask left to the far layer,
     * under drawn tiles: the strip a flight brings inside the render radius,
     * or the ground around a teleport's end, keeps the terrain it showed.
     */
    pendingStoodIn: number;
    /** Triangles across every built tile mesh in the scene. */
    triangles: number;
    /** Worker ms the last tile build took, and the highest since the peaks were reset. */
    lastBuildMs: number;
    peakBuildMs: number;
    /** Builds handed to the worker and not back yet. */
    buildsInFlight: number;
    /** Main-thread ms the last built tile took to become a mesh, and the highest. */
    lastUploadMs: number;
    peakUploadMs: number;
    /** Worker ms the last cast of the far sun shadows took. */
    lastShadowMs: number;
    /** Bytes of vertex and index data across resident meshes. */
    meshBytes: number;
    /** Quads of the drawn land by what they are. */
    quads: FarMeshCounts;
    /**
     * Block faces read for the descriptor's materials, those still waiting
     * for their texture, those painted grey because they never became
     * readable, and the main-thread ms the reads took.
     */
    facesResolved: number;
    facesPending: number;
    facesMissing: number;
    faceLookMs: number;
};
/**
 * Coarse terrain past the loaded chunks: a quadtree of stepped-column tiles
 * the server samples from its generator, finer near the viewer and on tall
 * relief, painted from the textures of the blocks each surface is made of
 * and lit and fogged as the chunks are, hidden wherever a chunk draws real
 * terrain, with a flat water plane at sea level. Tiles are meshed off the
 * main thread and dissolve in and out as the detail changes. The `World`
 * owns one, feeds it the server's descriptor from the INIT options, drives
 * `update` once a frame, hands it method replies and sends the requests it
 * queues.
 */
/**
 * The material classes drawn as a surface through their samples
 * (`FarTerrainMaterial.smooth`), one byte per class, or null when none is.
 */
export declare function farSmoothClasses(materials: readonly FarTerrainMaterial[]): Uint8Array | null;
export declare class FarTerrain extends Group {
    options: FarTerrainOptions;
    descriptor: FarTerrainDescriptor | null;
    stats: FarTerrainStats;
    private resident;
    /**
     * Every tile's relief once seen, kept past its mesh: a tile split for its
     * relief is never drawn, so it leaves, and without its relief the plan
     * would stop splitting and fetch it again.
     */
    private reliefs;
    private pending;
    private queuedRequests;
    private lastRequestAt;
    /**
     * The server's budget for this client mirrored as its token bucket: the
     * tiles still to ask for, and when it last refilled. Null until the first
     * request under a descriptor that names a budget.
     */
    private budgetTokens;
    private budgetRefilledAt;
    private lastUpdateAt;
    /**
     * The detail plan, kept while nothing it reads has changed: the viewer
     * within PLAN_MOVE_BLOCKS of where it was made, no tile arrived, built or
     * dropped (`planVersion`), and no older than PLAN_MAX_AGE_MS. Planning
     * walks every tile in reach, which every frame cost more than drawing.
     */
    private plan;
    private planVersion;
    private plannedVersion;
    private plannedAt;
    private plannedTime;
    private palette;
    /** The materials as GPU data, once every face they need has been read. */
    private materialTable;
    /** Faces read so far, by `block:side`. */
    private faceLooks;
    /** When each still unreadable face was first asked for. */
    private faceWaitingSince;
    private layersTexture;
    private materialsTexture;
    /** The layer's own uniforms: its textures, windows, ring and colours. */
    private uniforms;
    private landMaterial;
    private waterMaterial;
    private water;
    private seabedMaterial;
    private seabed;
    private waterSpan;
    private coverage;
    private coverageTexture;
    private coverageGeneration;
    private coverageCenter;
    private coverageRadius;
    private coverageBuiltAt;
    /**
     * Tiles drawn and fully dissolved in, at whatever detail, and those still
     * dissolving out under their replacement: the ones that stand in for a
     * chunk column still on its way outside the guard radius
     * (`pendingGuardRadius`).
     */
    private standIns;
    /** The set the next frame's stand-ins are gathered in, swapped on change. */
    private nextStandIns;
    /** The plan `drawnIds` and `keepIds` were taken from (`takePlanIds`). */
    private idsPlan;
    private readonly drawnIds;
    private readonly keepIds;
    /** Resident tiles hidden and faded out, gathered each frame. */
    private readonly idleTiles;
    /** Bumped whenever `standIns` changes, so the mask follows it. */
    private standInGeneration;
    private coverageStandIns;
    /** Loaded chunks the far layer still stands in for (`isHeld`), and those that have settled once. */
    private heldColumns;
    private settledColumns;
    /**
     * The chunks the world hid this frame (`hidesChunk`), which the mask
     * then holds; null on a frame the world asked about none, when the mask
     * holds none either. Whether one changed hands since the mask was built.
     */
    private hiddenChunks;
    private readonly hiddenChunksScratch;
    private isHoldChanged;
    /** Sea depth per texel (0 dry, 255 at DEPTH_RANGE or deeper), around the viewer. */
    private depth;
    /** The level of the tile each depth texel came from (255 none), so a coarser one never overwrites a finer. */
    private depthLevel;
    private depthTexture;
    /**
     * The water's regional look per texel of the depth map's window, as the
     * tiles carry it (premultiplied RGBA); all zero where it is plain.
     */
    private look;
    private lookTexture;
    /**
     * The highest surface per depth-map texel, ground or canopy, from the
     * finest tile over it (the tallest sample of that tile): what casts the
     * far layer's sun shadows. `heightLevel` keeps finer over coarser.
     */
    private heights;
    private heightLevel;
    private heightsVersion;
    /** Shadow lines per texel as half floats, from the worker. */
    private shadowTexture;
    /** `(originX, originZ, blocks per texel, texels)` the shadow lines cover; w 0 while there are none. */
    private get shadowWindow();
    /** The heights and sun the last shadow job ran on, and whether one is out. */
    private shadowedVersion;
    private shadowedSun;
    private shadowedAt;
    private isShadowing;
    /** `(originX, originZ, blocks per texel, texels)` of the depth map. */
    private get depthWindow();
    private depthCenter;
    private get seabedColor();
    private get waterColor();
    private skyTop;
    private skySide;
    private chunkSize;
    /** Horizontal centre the reach is measured from, shared by every material. */
    private get ringCenter();
    /** `(start, end)` of the band across which the layer thins into haze. */
    private get farEdge();
    /** `(start, end)` of the far water's depth ramp past the loaded edge. */
    /** The fade of the mesh about to draw, written per draw. */
    /** Every tile's land and floating-land meshes, drawn as one. */
    readonly batch: FarBatch;
    /** Bumped by configure and clearTiles, so a build in flight that was asked for an older layer is dropped. */
    private epoch;
    private shared;
    constructor(shared: FarTerrainSharedUniforms, options?: Partial<FarTerrainOptions>);
    /** The server's description of its far terrain, or null for none. */
    configure(descriptor: FarTerrainDescriptor | null): void;
    /**
     * Replaces the colour of every class (linear RGB, flattened) for a server
     * whose descriptor names no materials; tiles built from here on use it. A
     * source whose classes are discovered as tiles arrive (block ids, say)
     * grows its palette before handing each tile in.
     */
    setPalette(palette: ArrayLike<number>): void;
    /**
     * Read every face the descriptor's materials name now, a slice at a time,
     * for a load phase to await once the block textures are painted: each
     * atlas read waits on the GPU, a stall that belongs behind a loading
     * screen, not in the frame a player switches the layer on. Settles once
     * the materials are ready (a face that never becomes readable is greyed
     * after `faceLookTimeoutMs`), at once for a world without materials.
     */
    warmLooks(): Promise<void>;
    /** The reach in blocks; 0 switches the layer off and frees its tiles. */
    get distance(): number;
    set distance(distance: number);
    /** The far reach when the layer is drawing, else 0 (for the fog range). */
    get reach(): number;
    get isActive(): boolean;
    /**
     * One frame: plan which tiles to draw, ask for the missing ones, ease the
     * detail changes, drop what is no longer wanted, refresh the chunk-coverage
     * mask when chunks changed, and hand new tiles to the mesher.
     *
     * `isChunkPending` says whether a chunk column inside the render radius
     * still owes its terrain (not loaded, or loaded with its mesh still being
     * built at some level; a loaded, meshed chunk with nothing to draw is not
     * pending): the mask covers those within `pendingGuardRadius` of the
     * viewer, so a coarse tile never shows through the walls around it.
     * Further out, a drawn tile over such a column keeps drawing until the
     * chunk lands instead of opening a hole of sky. A chunk that has landed
     * there is held for exactly as long as the world hides it, which it
     * asks `hidesChunk` before this runs each frame.
     */
    update(position: Vector3, world: {
        renderRadius: number;
        chunkSize: number;
        loadedGeneration: number;
        forEachMeshedChunk: (callback: (cx: number, cz: number) => void) => void;
        isChunkPending: (cx: number, cz: number) => boolean;
    }): void;
    /** The batch slots the resident tiles hold, land and floating land. */
    tileSlots(): FarBatchSlot[];
    /** A method reply to hand over; ignored unless it is a far-terrain tile. */
    onMethodReply(name: string, payload: unknown): void;
    /** Requests queued since the last call, for the world to send. */
    takePackets(): MessageProtocol[];
    /** Reset the peak and the running mean so a measurement window starts clean. */
    resetPeaks(): void;
    /** Drop every tile and forget what was asked for. */
    clearTiles(): void;
    dispose(): void;
    /** Asks for the plan's missing tiles, its fallbacks first. */
    private requestTiles;
    /**
     * How many tiles a request may name now under the server's budget,
     * refilled by wall time as the server refills its own and kept
     * `budgetHeadroom` short of it; unlimited when the descriptor names none.
     */
    private budgetAllowance;
    /**
     * Ease every resident tile toward drawn or hidden, and drop the ones no
     * plan wants that have faded out: least recently drawn first once there
     * are more than `maxResidentTiles`, and any no plan has wanted for a few
     * seconds. Pending asks no plan wants any more are forgotten too.
     */
    private applyDrawn;
    /**
     * The ids `plan` draws, and those it keeps resident: what it draws or
     * wants, its fallbacks, and every coarser tile over what it draws or
     * wants (the stand-in it falls back to when the viewer outruns the finer
     * tiles; without it the layer opens a hole until a refetch lands).
     */
    private takePlanIds;
    /**
     * Whether the materials are on the GPU, reading the faces the
     * descriptor's materials name off the atlas, as many a frame as the build
     * budget allows (at least one). Tiles wait for it: a tile built before
     * would wear placeholder colours. A face still unreadable after
     * `faceLookTimeoutMs` is painted grey, and the layer says which.
     */
    private resolveMaterials;
    private skyClass;
    /** Per ground class, 1 where it is drawn as a surface; null for none. */
    private smoothClasses;
    private installMaterials;
    /** Hand unbuilt tiles to the mesher, nearest drawn-or-wanted first. */
    private dispatchBuilds;
    private tileDistance;
    private installTile;
    private slotFor;
    private updateCoverage;
    /**
     * Whether a loaded chunk is still being held back for the far layer:
     * landed where the far layer draws and not every section meshed yet, as
     * of the last `update`.
     */
    isHeld(cx: number, cz: number): boolean;
    /**
     * Whether the world hides a loaded chunk this frame, asked once per chunk
     * ahead of `update`, which then holds exactly the chunks hidden here: a
     * chunk still owing meshes (`isPending`, asked only when it matters)
     * that landed where the layer draws its column hides until it has
     * meshed whole. Deciding both in one place is what keeps a column from
     * being drawn twice: a chunk shown the frame it landed, before the next
     * update held it, flashed through the stand-in, and one that finished
     * without a mesh landing (its grace out, a stranded job swept) drew over
     * the stand-in until the mask's next recheck.
     */
    hidesChunk(cx: number, cz: number, isPending: () => boolean): boolean;
    /**
     * Whether the layer draws the whole of a chunk column, as it does over a
     * column still on its way outside the guard radius. A chunk landing
     * there replaces terrain already on screen, so a host can land it as
     * itself rather than reveal it out of the fog, which would flash over
     * that terrain.
     */
    drawsColumn(cx: number, cz: number): boolean;
    /** Whether a coarser or finer tile over the same ground is on screen. */
    private isGroundShown;
    /** Whether a column lies within `pendingGuardRadius` of the viewer's. */
    private isGuarded;
    /**
     * Whether tiles in `standIns` draw the whole of a chunk column: asked at
     * both edges of the column and at every finest tile between, since the
     * drawn tiles cover each square once but need not line up with chunks.
     */
    private isStoodIn;
    /**
     * Lay the sea-depth map out around the viewer again once it has drifted
     * far enough from its centre, from every resident tile, coarse first so
     * the finer ones land on top.
     */
    private updateDepth;
    /**
     * Cast the far sun shadows again in a worker once the sun has turned a
     * little or the heights have changed, one job at a time; the lines go
     * up with the window they were cast over, so a relayout in between
     * never puts them in the wrong place.
     */
    private updateShadow;
    /** A tile's sea depths and heights into the maps, over each sample's own cell. */
    private writeDepth;
    /**
     * A tile's highest surface per texel, its canopy over the ground where
     * crowns cover most of a sample; a finer tile replaces a coarser one's.
     */
    private writeHeights;
    private updateWater;
    private disposeTile;
}
//# sourceMappingURL=far-terrain.d.ts.map