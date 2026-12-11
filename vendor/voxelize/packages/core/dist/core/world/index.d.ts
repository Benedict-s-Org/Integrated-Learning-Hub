import { AABB } from "@voxelize/aabb";
import { Engine as PhysicsEngine } from "@voxelize/physics-engine";
import { EntityOperation, MessageProtocol } from "@voxelize/protocol";
import { Camera, Color, Group, Material, Mesh, Object3D, Scene, Texture, Vector4, Vector3, type Renderer, type RenderTarget } from "three/webgpu";
import { type TransparentMedium } from "../../common";
import { NetIntercept } from "../../core/network";
import { MeshTransferBenchmarkOptions } from "../../libs/mesh-transfer-benchmark";
import { MeshTransferBenchmarkResult, WorkerTransferMode } from "../../libs/worker-transfer";
import { Coords2, Coords3 } from "../../types";
import { LightColor } from "../../utils";
import { Block, BlockDynamicPattern, BlockRotation, BlockUpdate } from "./block";
import { BlockAnimations } from "./block-animations";
import { Chunk } from "./chunk";
import { type BlockOverride } from "./block-overrides";
import { ChunkMaterial } from "./chunk-materials";
import { ChunkRenderer } from "./chunk-renderer";
import { Clouds } from "./clouds";
import { CSMRenderer } from "./csm-renderer";
import { FarTerrain } from "./far-terrain";
import { type WorldFogRange } from "./fog-range";
import { ItemRegistry } from "./items";
import { LightCones } from "./light-cones";
import { LightNode } from "./lighting";
import { Loader } from "./loader";
import { LocalLights } from "./local-lights";
import { MemoryPressureStatus } from "./memory-pressure";
import { OrderIndependentTransparency } from "./order-independent-transparency";
import { type GlassOptics } from "./shading/glass";
import { type WorldRenderEffects } from "./render-effects";
import { ChunkPipeline, MeshPipeline } from "./pipelines";
import { Registry } from "./registry";
import { ShaderClock } from "./shader-clock";
import { type ChunkMaterialOptions, type ChunkShadingInputs } from "./shading/chunk-material";
import { type ArrayUniform } from "./shading/chunk-uniforms";
import { type SkyFogInputs } from "./shading/sky-fog";
import { Sky } from "./sky";
import { type TextureCensus, type TextureFillResult } from "./texture-census";
import { UV } from "./uv";
import { VolumetricClouds, type VolumetricCloudsOptions } from "./volumetric-clouds";
import { type VoxelBoxInput, type VoxelBoxMesh } from "./voxel-box";
import { WaterOptics, type WaterLook, type WaterColumnSample } from "./water-optics";
import { WorldOptions } from "./world-options";
export * from "./biome-tint";
export * from "./block";
export * from "./block-animations";
export * from "./block-overrides";
export * from "./branch";
export * from "./chunk";
export * from "./chunk-materials";
export * from "./chunk-stand-in";
export * from "./chunk-normals";
export * from "./chunk-region-arenas";
export * from "./chunk-renderer";
export * from "./chunk-requests";
export * from "./clouds";
export * from "./volumetric-clouds";
export * from "./coupled-blocks";
export * from "./crusted-fluid-shader";
export * from "./csm-renderer";
export * from "./entity-light";
export * from "./far-terrain";
export * from "./far-terrain-tiles";
export * from "./entity-shadow-uniforms";
export * from "./vertex-layout";
export * from "./items";
export * from "./light-cones";
export * from "./lighting";
export * from "./local-lights";
export * from "./loader";
export * from "./memory-pressure";
export * from "./order-independent-transparency";
export * from "./pipelines";
export * from "./render-effects";
export * from "./lone-cube-light";
export * from "./quad-light";
export * from "./registry";
export * from "./section-visibility";
export * from "./see-through-texels";
export * from "./shader-clock";
export * from "./shaders";
export * from "./sky";
export * from "./shading";
export * from "./surface-weather";
export * from "./texture-census";
export * from "./textures";
export * from "./uv";
export * from "./vertex-quantization";
export * from "./voxel-box";
export * from "./voxel-native-shading";
export * from "./water-optics";
export * from "./fluid-waves";
export * from "./block-light-transfer";
export * from "./world-clock";
export * from "./world-options";
/** Region arenas' regions, pages and sections, in all and per bucket. */
export type RegionArenaStats = {
    regions: number;
    pages: number;
    sections: number;
    buckets: Record<string, {
        regions: number;
        pages: number;
        sections: number;
    }>;
};
export type TextureInfo = {
    blockId: number;
    blockName: string;
    faceName: string;
    type: "shared" | "independent" | "isolated";
    canvas: HTMLCanvasElement | null;
    range: UV | null;
    materialKey: string;
};
export type ChunkMeshEventData = {
    chunk: Chunk;
    coords: Coords2;
    level: number;
    meshes: Mesh[];
};
export type ChunkEventData = {
    chunk: Chunk;
    coords: Coords2;
    allMeshes: Map<number, Mesh[]>;
};
export type ChunkUpdateReason = "voxel" | "light";
export type ChunkMeshUpdateEventData = ChunkMeshEventData & {
    reason: ChunkUpdateReason;
};
export type ChunkUpdateEventData = ChunkEventData & {
    reason: ChunkUpdateReason;
};
export type ChunkDataEventData = {
    chunk: Chunk;
    coords: Coords2;
};
export type WorldChunkEvents = {
    "world-definition-changed": (data: {
        previous: string;
        next: string;
    }) => void;
    "chunk-data-loaded": (data: ChunkDataEventData) => void;
    "chunk-mesh-loaded": (data: ChunkMeshEventData) => void;
    "chunk-mesh-unloaded": (data: ChunkMeshEventData) => void;
    "chunk-mesh-updated": (data: ChunkMeshUpdateEventData) => void;
    "chunk-loaded": (data: ChunkEventData) => void;
    "chunk-unloaded": (data: ChunkEventData) => void;
    "chunk-updated": (data: ChunkUpdateEventData) => void;
};
export type { WorldFogRange };
export type BlockUpdateListener = (args: {
    oldValue: number;
    newValue: number;
    voxel: Coords3;
    source: "client" | "server";
}) => void;
export type BlockEntityUpdateData<T> = {
    id: string;
    voxel: Coords3;
    etype: string;
    operation: EntityOperation;
    oldValue: T | null;
    newValue: T | null;
};
export type BlockEntityUpdateListener<T> = (args: BlockEntityUpdateData<T>) => void;
/**
 * A snapshot of every queue and in-flight set in the voxel update ->
 * relight -> remesh pipeline. See {@link World.getMemoryCounters}.
 */
export type WorldMemoryCounters = {
    blockUpdatesQueue: number;
    blockUpdatesToEmit: number;
    lightJobQueue: number;
    activeLightBatchPendingJobs: number;
    activeLightBatchUndispatchedJobs: number;
    voxelHistoryVoxels: number;
    memoryPressure: MemoryPressureStatus;
    meshQueue: number;
    meshWorking: number;
    meshQueuedBytes: number;
    urgentMeshQueue: number;
    urgentMeshWorking: number;
    urgentMeshQueuedBytes: number;
    lightQueue: number;
    lightWorking: number;
    lightQueuedBytes: number;
    meshDirtyKeys: number;
    meshInFlightJobs: number;
    loadedChunks: number;
    lightJobHighWaterChunks: number;
    /**
     * Cumulative since world init, so a caller can difference two reads to
     * charge a burst of activity (a water spread, a bulk fill) with exactly
     * the voxel writes and light work it caused.
     */
    blockUpdatesApplied: number;
    /** Removal + flood seeds handed to the light engine, all colors. */
    lightSeedsAnalyzed: number;
    lightJobsScheduled: number;
};
/**
 * Cumulative cost of turning finished mesh results into live scene geometry
 * (`buildChunkMesh`), the main-thread half of every remesh. `bytes` counts the
 * geometry attribute payload applied, which is what the GPU upload scales
 * with. Cumulative since world init so a caller can difference two reads.
 */
export type MeshApplyStats = {
    count: number;
    totalMs: number;
    maxMs: number;
    bytes: number;
};
/**
 * A Voxelize world handles the chunk loading and rendering, as well as any 3D objects.
 * **This class extends the [ThreeJS `Scene` class](https://threejs.org/docs/#api/en/scenes/Scene).**
 * This means that you can add any ThreeJS objects to the world, and they will be rendered. The world
 * also implements {@link NetIntercept}, which means it intercepts chunk-related packets from the server
 * and constructs chunk meshes from them.
 *
 * There are a couple components that are by default created by the world that holds data:
 * - {@link World.registry}: A block registry that handles block textures and block instances.
 * - {@link World.chunks}: A chunk manager that stores all the chunks in the world.
 * - {@link World.physics}: A physics engine that handles voxel AABB physics simulation of client-side physics.
 * - {@link World.loader}: An asset loader that handles loading textures and other assets.
 * - {@link World.sky}: A sky that can render the sky and the sun.
 * - {@link World.clouds}: A clouds that renders the cubical clouds.
 *
 * One thing to keep in mind that there are no specific setters like `setVoxelByVoxel` or `setVoxelRotationByVoxel`.
 * This is because, instead, you should use `updateVoxel` and `updateVoxels` to update voxels.
 *
 * # Example
 * ```ts
 * const world = new VOXELIZE.World();
 *
 * // Update the voxel at `(0, 0, 0)` to a voxel type `12` in the world across the network.
 * world.updateVoxel(0, 0, 0, 12)
 *
 * // Register the interceptor with the network.
 * network.register(world);
 *
 * // Register an image to block sides.
 * world.applyBlockTexture("Test", VOXELIZE.ALL_FACES, "https://example.com/test.png");
 *
 * // Update the world every frame.
 * world.update(controls.position);
 * ```
 *
 * ![World](/img/docs/world.png)
 *
 * @category Core
 * @noInheritDoc
 */
export declare class World<T = any> extends Scene implements NetIntercept {
    /**
     * The options to create the world.
     */
    options: WorldOptions;
    /**
     * The block registry that holds all block data, such as texture and block properties.
     */
    registry: Registry;
    /**
     * The item registry that holds all item definitions and provides utility methods for item operations.
     */
    items: ItemRegistry;
    /**
     * An asset loader to load in things like textures, images, GIFs and audio buffers.
     */
    loader: Loader;
    /**
     * Pipeline for chunk lifecycle state machine (request -> processing -> loaded).
     */
    chunkPipeline: ChunkPipeline;
    /**
     * Pipeline for mesh generation with ordering guarantees.
     */
    meshPipeline: MeshPipeline;
    /**
     * Configure and inspect mesh worker buffer transfer (transfer vs SharedArrayBuffer).
     */
    readonly meshTransfer: {
        configure: (config: {
            mode?: WorkerTransferMode;
        }) => void;
        getMode: () => WorkerTransferMode;
        getStrategy: () => import("../..").WorkerTransferStrategy;
        setStrategy: (strategy: "transfer" | "shared") => void;
        isSharedArrayBufferAvailable: () => boolean;
        getStatus: () => {
            mode: WorkerTransferMode;
            strategy: import("../..").WorkerTransferStrategy;
            isSharedArrayBufferAvailable: boolean;
            isCrossOriginIsolated: boolean;
            pool: import("../..").ChunkSharedPoolStats;
            stats: import("../..").MeshWorkerTransferStats | Record<import("../..").WorkerTransferStrategy, import("../..").MeshWorkerTransferStats>;
        };
        getStats: () => import("../..").MeshWorkerTransferStats | Record<import("../..").WorkerTransferStrategy, import("../..").MeshWorkerTransferStats>;
        resetStats: () => void;
        benchmark: (options: MeshTransferBenchmarkOptions) => Promise<MeshTransferBenchmarkResult>;
    };
    /**
     * Live sizes of every queue and in-flight set in the voxel update ->
     * relight -> remesh pipeline, plus the bytes of serialized chunk payloads
     * parked in worker queues. This is the memory-pressure dashboard for
     * debugging update-flood OOMs (mass terrain edits): sample it while
     * carving and watch which stage balloons.
     */
    getMemoryCounters(): WorldMemoryCounters;
    /**
     * Chunk rendering state (materials, uniforms).
     */
    chunkRenderer: ChunkRenderer;
    /**
     * Running cost of applying mesh results on the main thread; see
     * {@link MeshApplyStats}.
     */
    meshApplyStats: MeshApplyStats;
    /**
     * Region buffer arenas, one set per bucket in `ARENA_BUCKETS`, each a
     * `BatchedMesh` per region; a set exists once its first section lands,
     * and none do when {@link WorldClientOptions.regionArenas} disables
     * batching.
     */
    /** Every GPU bucket's cull, one dispatch a view (`GpuTerrainCulls`). */
    private readonly gpuTerrainCulls;
    /** Set once the host compiles the torch-shadow programs (see
     *  `compileLocalShadowPrograms`). */
    private localShadowProgramRenderer;
    /** Set by {@link prepareSharedGpuTerrain}: buckets made after it compile ahead. */
    private gpuTerrainRenderer;
    private readonly arenaSets;
    /** Whether tufts draw at all ({@link setTuftsShown}). */
    private tuftsShown;
    /**
     * The region arenas' live regions, their pages (one draw each) and the
     * sections slotted into them, in all and per batched bucket.
     */
    get regionArenaStats(): RegionArenaStats;
    /**
     * Triangles of terrain the GPU-driven buckets draw for `camera`, counted
     * on the CPU. The renderer's own tallies (`info.render.triangles`) miss
     * them: those draws are indirect, their counts made on the GPU. A stats
     * call: it tests every section's bounds, so keep it off the frame loop.
     */
    countGpuTerrainTriangles(camera: Camera): number;
    /**
     * Whether every chunk within `radius` chunks of (`cx`, `cz`) is loaded
     * and every one of its sections has had a mesh applied (an empty one
     * counts once its empty mesh landed). What a game waits on before it
     * shows the world, so the land around the camera does not build itself
     * in view: chunk data arrives well before the meshes made from it.
     */
    isAreaMeshed(cx: number, cz: number, radius: number): boolean;
    /** The materials the region arenas draw with, one per batched bucket. */
    get regionArenaMaterials(): ChunkMaterial[];
    /**
     * Completed regular mesh results waiting to apply under
     * {@link WorldClientOptions.meshApplyBudgetMs}. Urgent results and results
     * arriving before the first {@link update} tick bypass this queue.
     */
    private pendingMeshResults;
    /**
     * The same, for sections with nothing on screen yet. They apply ahead of
     * rebuilds (`FRESH_APPLIES_PER_REBUILD`): one apply uploads a whole
     * section, a frame's budget fits one or two, and while a stream of
     * changes kept rebuilding the sections it touched (a forest burning),
     * ground the player had just come to waited its turn behind every one of
     * them: 21 s to draw what took under a second with nothing burning.
     */
    private pendingFreshMeshResults;
    private freshAppliesInARow;
    /** The render loop has driven at least one {@link update} tick. */
    private isTicking;
    /** The nearest dirty sections, picked for this dispatch window. */
    private meshCandidates;
    private meshCandidatesAt;
    /** When this dispatch window began and how many sections it started. */
    private meshDispatchWindowAt;
    private meshDispatchesInWindow;
    /** How long the last frame took, from one {@link update} to the next. */
    private lastFrameMs;
    /**
     * The voxel physics engine using `@voxelize/physics-engine`.
     */
    physics: PhysicsEngine;
    /**
     * The sky that renders the sky and the sun.
     */
    sky: Sky;
    /**
     * The clouds that renders the cubical clouds.
     */
    clouds: Clouds;
    /**
     * The volumetric cloud deck, when the host asked for one
     * ({@link World.setVolumetricClouds}).
     */
    volumetricClouds: VolumetricClouds | null;
    /** Whether the host wants the meshed deck drawn at all. */
    private isClassicCloudsEnabled;
    /**
     * Coarse terrain past the loaded chunks, drawn from server-sampled tiles
     * when the world serves them (`farTerrain` in the INIT options) and
     * `farTerrainDistance` is above 0. See {@link FarTerrain}.
     */
    farTerrain: FarTerrain;
    /** Bumped when a chunk's meshes land or leave, for the far layer's mask. */
    private meshGeneration;
    /**
     * The camera-driven underwater optics state, updated via
     * {@link World.updateWaterOptics}.
     */
    waterOptics: WaterOptics;
    /**
     * Which fluid blocks count as water for the camera's underwater optics.
     * `null` (the default) treats every fluid as water. A game with other
     * fluids (lava) returns false for them, so a camera inside one does not
     * get water fog, sky fade and the backside water surface.
     */
    waterOpticsFluidFilter: ((block: Block) => boolean) | null;
    /** See {@link World.getChunkByCoords}. */
    private loadedChunkMemo;
    private fluidMaterialsRenderBackSide;
    /**
     * The last open surface found over a roofed camera column (see
     * {@link World.measureCameraWaterColumn}), kept while the camera stays
     * in that column and for a second at most, so an edit to the water is
     * picked up without walking it every frame.
     */
    private waterBodySurfaceMemo;
    /**
     * Whether the cloud layer is hidden because the camera is under water:
     * the sky dome then shows the sky refracted into the Snell window, where
     * unrefracted clouds would hang at the wrong place.
     */
    private cloudsHiddenUnderwater;
    /**
     * Shared dynamic spot-cone lighting (flashlights, vehicle headlights).
     * The game rebuilds the cone list every frame; chunk materials bind these
     * uniforms at creation.
     */
    lightCones: LightCones;
    private shadingInputsCache;
    private static nextShadingId;
    /**
     * What every chunk material of this world reads alike: its uniforms, the
     * sun's cascades, the cones, the clustered lights and the sway table, as
     * TSL nodes. Made once, after the renderers they come from.
     */
    get shadingInputs(): ChunkShadingInputs;
    /**
     * Every drawn mesh in the world whose material neither takes the light
     * cones nor is exempt from them: what a flashlight would leave dark.
     * Empty when every lighting path is covered; the in-world gate for it.
     */
    auditLightCones: () => import("./light-cones").LightConeAuditEntry[];
    /**
     * Local light emitters: block-anchored sources scanned out of chunks plus
     * game-registered dynamic sources, clustered into the chunk shaders. The
     * game declares semantic block profiles and dynamic lights; the engine
     * owns scanning, selection, culling, and GPU representation.
     */
    localLights: LocalLights;
    /**
     * How animated blocks (`Block.isAnimated`: doors, and whatever else moves
     * between its states) swing from one state's geometry into the next. The
     * game registers a {@link BlockAnimation} per block name; the engine
     * tracks each such voxel's mesh across remeshes and drives the motion.
     */
    blockAnimations: BlockAnimations;
    /**
     * The CSM (Cascaded Shadow Map) renderer for shader-based lighting.
     */
    csmRenderer: CSMRenderer | null;
    private aabbOverrides;
    /**
     * For override cells that belong to a bigger block (a wall panel's upper
     * row), the voxel of the block that owns them. The raycast keeps hitting
     * the cell; interaction targets resolve to the owner.
     */
    private aabbOverrideOwners;
    private waterRefractionFrame;
    /** The copy the water refracts when the frame drawn before it is copied. */
    private refractionCapture;
    /** The format of the target {@link refractionCapture} was copied from. */
    private refractionSourceKey;
    private waterDepth;
    private sceneDepthCopy;
    /**
     * The blended layers' accumulation, when
     * {@link WorldClientOptions.orderIndependentTransparency} is set; `null`
     * draws the sorted pipeline.
     */
    orderIndependent: OrderIndependentTransparency | null;
    private seeThroughTexels;
    /** Every see-through mesh split by its texels, re-planned on repaint. */
    private readonly seeThroughMeshes;
    /** The material each of those meshes was built with. */
    private readonly seeThroughBases;
    private seeThroughPlanGeneration;
    private readonly bucketTexelClasses;
    /** The blocks drawn by each chunk material bucket; rebuilt on demand. */
    private bucketBlocks;
    /** Blocks declared glass, by name or id (`setBlockGlass`). */
    private readonly glassDeclarations;
    /**
     * This world's changes to the server's blocks ({@link setBlockOverrides}):
     * declared by a host that preloads the registry, or taken from the INIT.
     */
    private blockOverrides;
    /** The overrides the loaded registry carries, by content; null before load. */
    private appliedBlockOverridesKey;
    /**
     * Changes the client draws over the server's blocks, applied after the
     * world's own ({@link setDisplayBlockOverrides}).
     */
    private displayBlockOverrides;
    /** What the loaded registry's display overrides changed; null with none. */
    private displayBlocks;
    /** By chunk name: the voxels holding a block a display override changed. */
    private readonly displayVoxelsByChunk;
    /** The optional effects on now (`setRenderEffects`). */
    private renderEffectsState;
    /** Each see-through material's translucent-caster fork, made on first cast. */
    private readonly transmittanceForks;
    /** Each see-through material's lattice caster (`latticeForkOf`). */
    private readonly latticeForks;
    /** Each glass material's fork for the camera's glass layer. */
    private readonly glassLayerForks;
    /** Each volume glass material's thickness fork (`volumeThicknessOf`). */
    private readonly glassVolumeThicknessForks;
    /**
     * See-through blocks declared glass that dim the light through them
     * (`lightAttenuation` above 0, not standalone): they keep their own
     * material (`hasCustomBlockMaterial`), not the shared cutouts, so their
     * glass draws.
     */
    private readonly glassOwnMaterialIds;
    private readonly translucentCasters;
    private orderIndependentSort;
    private animatedAtlasTextures;
    setAABBOverride: (voxel: Coords3, aabbs: AABB[], owner?: Coords3) => void;
    removeAABBOverride: (voxel: Coords3) => void;
    getAABBOverride: (voxel: Coords3) => AABB[] | undefined;
    /** The block voxel an override cell answers for, when it has one. */
    getAABBOverrideOwner: (voxel: Coords3) => Coords3 | undefined;
    /**
     * The frame's depth for the water's depth haze and the tank windows
     * (`SceneDepthCopy`). Call with the scene's target bound, before the water
     * draws.
     */
    /**
     * The copy of the scene's depth made as the blended layers opened, for
     * the cloud deck's march: the same depth it would copy again for itself.
     */
    private lendSceneDepthToClouds;
    private captureSceneDepth;
    /**
     * The frame drawn so far, for the water to refract (and, from below, its
     * Snell window): copied mid-pass the first time a fluid draws in a frame.
     * Skipped with refraction off, and past the pixel budget, where the
     * mid-pass copy's store and reload alone break the frame.
     */
    private captureWaterRefraction;
    private configureTransparentChunkMesh;
    /**
     * A see-through chunk mesh when blended layers accumulate: no sort and no
     * water side. A fluid refracts the scene target itself (the accumulation
     * hands it over as it opens), copying the frame only on a render that
     * could not accumulate; anything else draws its solid texels with depth
     * and its translucent ones blended, by what its textures hold.
     */
    private configureOrderIndependentMesh;
    /** Points a see-through mesh at the draws its textures call for. */
    private planSeeThroughTexels;
    /**
     * What the textures a see-through material draws hold: an atlas bucket's
     * slots for every block in it (shared buckets hold many), or a face's or
     * voxel's own texture. Cached per bucket until a texture is written.
     */
    private seeThroughTexelClassesOf;
    private blocksInBucket;
    /**
     * Builds the local-light shadow frame's pipelines during a load warmup:
     * the atlas cell clear, and the depth draws of the world's static casters
     * around `casters.around` and of `casters.entities`, so the first torch to
     * cast a shadow builds nothing in its frame. Once asked, the world also
     * compiles the torch draw of each GPU terrain bucket made afterwards (a
     * rare block's, met later) before that bucket shows.
     */
    compileLocalShadowPrograms(renderer: Renderer, casters?: Parameters<LocalLights["compileShadowPrograms"]>[1]): Promise<void>;
    /**
     * Makes the shared GPU terrain buckets (the opaque blocks, the cutouts,
     * the plants and the tufts) and compiles their cull kernels, for a load
     * warmup that then compiles their draws with the scene. Each is sized for
     * a whole world's sections; made when its first section lands, the
     * buffers were allocated and uploaded in one frame, often after the
     * world showed (a world whose first window holds no leaves). A block's
     * own bucket is left to its first section: there are many, most rare,
     * and each starts small.
     */
    prepareSharedGpuTerrain(renderer: Renderer): Promise<unknown>;
    /**
     * Makes, for the load warmup to compile with the scene, one block bucket
     * of every draw state no bucket draws yet. A see-through block's own
     * bucket draws a fork of its material, and the first bucket of a state
     * (its program and render state) built that state's pipelines in the
     * frame it first drew: a first stained glass or a first glowing plant
     * met in play. Later buckets of the state reuse them. There are a few
     * such states among a world's hundreds of blocks; each stand-in is the
     * real bucket of its block, made small, laid out as its sections will
     * be: quantized like the shared opaque bucket's, or with the float
     * positions of the blocks the sorter rewrites (fluids, glass that writes
     * no depth), as the material says (`userData.isQuantized`).
     */
    private prepareGpuTerrainStates;
    /**
     * Links the water depth pass's programs for every fluid chunk material,
     * so a fluid whose water first loads in play does not link them in a
     * frame (see `WaterDepthPass.compileFor`). Call it in the load, once the
     * chunk materials are made.
     */
    compileWaterDepthPrograms(renderer: Renderer, camera: Camera): Promise<void>;
    /**
     * Draws this world from `camera` into `target` (null: the canvas), once a
     * frame. Drawing order-independently, it first draws the depth of the
     * water in view (the surface the blended layers are split at, see
     * `OrderIndependentSeparator`), re-plans the see-through meshes when a
     * block texture was written since (a texture can gain or lose its
     * translucent texels), then draws the scene in the accumulation's passes
     * (`OrderIndependentTransparency.render`); `target` must then hold a
     * float depth texture. Sorted, it draws the depth of the water near the
     * panes in view (`WaterDepthPass`) and then the scene.
     */
    renderFrame(renderer: Renderer, camera: Camera, target: RenderTarget | null): void;
    /**
     * The passes this world's frame draws in for a scene drawn into `target`
     * (`renderFrame`): the scene pass, the blended accumulation (null when
     * the world draws its layers sorted) and a shadow cascade, each as the
     * target bound and the outputs laid over it (a cascade also with the
     * camera and scenes it draws in). A pipeline is built for the pass it
     * draws in, so a warmup compiles each material for each of these.
     */
    compilePasses(target: RenderTarget | null): {
        main: {
            target: RenderTarget<Texture<unknown, import("three").TextureEventMap>, import("three").RenderTargetEventMap>;
            mrt: any;
        };
        blended: {
            target: RenderTarget<Texture<unknown, import("three").TextureEventMap>, import("three").RenderTargetEventMap>;
            mrt: import("three/webgpu").MRTNode;
        };
        shadow: {
            target: RenderTarget<Texture<unknown, import("three").TextureEventMap>, import("three").RenderTargetEventMap>;
            mrt: any;
            view: {
                camera: import("three").OrthographicCamera;
                casterScene: Scene;
            };
        };
        isBlended: (material: Material) => boolean;
    };
    /**
     * Adopts every material in `materials` that can accumulate, and makes the
     * texel forks of the see-through chunk materials among them, so a warmup
     * compiles the programs play draws with (a material adopted after it
     * compiled compiles again). Returns the forks: no scene holds them until
     * a mesh's textures call for one, so a warmup has to draw them itself.
     */
    adoptOrderIndependentMaterials(materials: Iterable<Material>): Material[];
    /** See {@link TransparentMediumSource.orderIndependentBandOf}. */
    orderIndependentBandOf(object: Object3D, material: Material | undefined): number;
    /**
     * Declares this world's block overrides ({@link BlockOverride}) before the
     * registry loads. The server sends a world's overrides in its INIT and a
     * world that loads its registry from the INIT takes them from there, so
     * only a host that preloads the registry ({@link preloadRegistry}) for a
     * world with overrides declares them, the same list the server's world
     * declares: a preloaded registry whose overrides differ from the INIT's
     * cannot be used (the world emits `world-definition-changed` and throws,
     * as for another registry).
     *
     * @example
     * ```ts
     * world.setBlockOverrides([
     *   { name: "Ice", isSeeThrough: true, isOpaque: false, isTransparent: [true, true, true, true, true, true] },
     * ]);
     * await world.preloadRegistry(blocks, digest);
     * ```
     */
    setBlockOverrides(overrides: readonly BlockOverride[]): void;
    /** The block overrides the loaded registry carries. */
    get appliedBlockOverrides(): readonly BlockOverride[];
    /**
     * Declares changes the client draws over the server's blocks, before the
     * registry loads: a look (ice you can see into, stained glass that colours
     * the torchlight through it) that must not change what the server stores
     * or lights for gameplay. Unlike {@link setBlockOverrides}, the server never
     * applies them. The client's registry takes them after the world's own, so
     * its materials and its mesh and light workers draw and light the changed
     * blocks; a chunk arrives lit the server's way, so its changed blocks (and
     * those of the loaded chunks round it, within the light's reach) are relit
     * on arrival as if each had just turned from the server's block into the
     * drawn one, and from then on the client's relight of every edit, its own
     * and the server's alike, keeps that light. Needs the client to mesh every
     * chunk (`clientOnlyMeshing`): a world drawn from the server's meshes draws
     * the server's blocks.
     *
     * @example
     * ```ts
     * world.setDisplayBlockOverrides([
     *   { name: "Ice", isSeeThrough: true, isOpaque: false, lightAttenuation: 2 },
     * ]);
     * ```
     */
    setDisplayBlockOverrides(overrides: readonly BlockOverride[]): void;
    /** The display overrides the loaded registry carries. */
    get appliedDisplayBlockOverrides(): readonly BlockOverride[];
    /**
     * Draws a see-through block as glass: while the blended layers accumulate
     * ({@link WorldClientOptions.orderIndependentTransparency}), each face seen
     * from the front refracts the scene behind it as a slab of the glass would,
     * mirrors the sky by Fresnel, catches the sun, and filters what lies
     * behind it by the hue of its coloured texels (`glassPane`). Its clear
     * texels draw as panes too, where they were holes. `optics` scales the
     * defaults (`DEFAULT_GLASS_OPTICS`); `null` turns the block back into an
     * ordinary see-through block. Declared by name before the registry
     * loads, it resolves as the block materials are made, so the warmup
     * compiles the glass program; declared later, the block's materials are
     * rebuilt then. Without the accumulation (the sorted pipeline) nothing
     * changes. A block that is not see-through is left alone, and said so.
     * The panes draw while `renderEffects.glass` is on ({@link setRenderEffects});
     * that flag is experimental and in no quality preset.
     *
     * @example
     * ```ts
     * const world = new VOXELIZE.World({
     *   orderIndependentTransparency: VOXELIZE.defaultOrderIndependentTransparencyOptions,
     *   renderEffects: { glass: true }, // experimental: in no preset
     * });
     * world.setBlockGlass("Glass", {});
     * world.setBlockGlass("Stained Pane", { tint: 1, refraction: 0.8 });
     * ```
     */
    setBlockGlass(block: string | number, optics: Partial<GlassOptics> | null): void;
    /**
     * The bright light in the sky as a camera lens sees it (a lens flare's
     * input): the disc the sky draws (the sun by day, the moon by night, as
     * `celestialDirection`), its colour, and how much of it reaches the eye as
     * a beam: the direct share the weather lets through, squared daylight (so
     * the moon barely flares), faded out as the disc sinks below the horizon.
     * Writes into `into` and returns it.
     *
     * @example
     * ```ts
     * const lensFlare = new LensFlareEffect(camera); // @voxelize/postprocessing
     * // Each frame, before the composer renders:
     * world.getCelestialLight(lensFlare.light);
     * ```
     */
    getCelestialLight<T extends {
        direction: Vector3;
        color: Color;
        intensity: number;
    }>(into: T): T;
    /** The optional rendering effects on now (see {@link setRenderEffects}). */
    get renderEffects(): Readonly<WorldRenderEffects>;
    /**
     * Switches the world's optional rendering effects (`WorldRenderEffects`;
     * `WORLD_QUALITY_PRESETS` groups them by quality). Takes effect from the
     * next frame. Each is a uniform the chunk shading branches on, so no
     * chunk program is rebuilt; what a switch can build is what then draws in
     * a new way, once: the glass blocks' blended pane layer when `glass` turns
     * on, and the see-through materials' caster forks (and the layer's maps,
     * made or freed here) when `translucentShadows` first does. Apply a new
     * quality at a pause, such as a settings screen, not mid-play.
     *
     * @example
     * ```ts
     * world.setRenderEffects(VOXELIZE.WORLD_QUALITY_PRESETS.high);
     * world.setRenderEffects({ translucentShadows: false });
     * ```
     */
    setRenderEffects(effects: Partial<WorldRenderEffects>): void;
    /**
     * What a see-through chunk material casts into the sun's translucent
     * layer with: a fork of it that writes the light its texels let through
     * (`ChunkMaterialOptions.transmittance`). Null for everything else.
     */
    private transmittanceForkOf;
    /**
     * What a see-through chunk material writes into the sun's layer's lattice
     * half with (`ChunkMaterialOptions.castsLattice`): its face's plane, atlas
     * cell and mean, opaque writes on the layer's depth, so the face nearest
     * the sun holds each texel. Null for everything else.
     */
    private latticeForkOf;
    /**
     * A volume glass material's thickness fork (`GlassOptics.volume`): each
     * face's signed view depth added into the glass layer's alpha, for the
     * order-independent transparency's volume pass. Null for anything else,
     * and while glass is off.
     */
    private glassVolumeThicknessForkOf;
    /**
     * What a pane draws into the accumulation's glass layer with (the camera's
     * counterpart of {@link transmittanceForkOf}): a fork of a glass block's
     * blended material that multiplies what its texels let through into the
     * pixel, on the scene's depth. Null for anything but glass drawn as panes.
     */
    private glassLayerForkOf;
    /** The texture generation the smooth surfaces' mean texels were read at. */
    private meanTexelGeneration;
    /**
     * Writes the mean texel (`ChunkMaterial.meanTexel`) of every surface that
     * draws one: a smooth glass pane (`GlassOptics.smooth`, while `glass` is
     * on) and the water (while `smoothWater` is on), read from their atlas
     * slots once per texture write. Nothing is read while neither is on.
     */
    private refreshMeanTexels;
    /** The optics a block draws with, when it was declared glass. */
    glassOpticsOf(block: Block): GlassOptics | null;
    /**
     * Points every see-through block material at its glass declaration (or
     * away from one). A material whose program changes rebuilds on its next
     * draw; before the warmup, that is its first.
     */
    private applyGlassDeclarations;
    /**
     * As the accumulation opens: the water refracts the scene target's colour
     * directly, so nothing is copied. It reads the target while the blended
     * layers draw into the accumulation, never while it is bound.
     */
    private pointWaterRefractionAt;
    /**
     * Whether the camera is under water, by the same smoothed submersion the
     * water shaders read: which side of the water a see-through layer in the
     * camera's medium draws on (`TRANSPARENT_SORT`).
     */
    isCameraSubmerged(): boolean;
    /** The medium at a world position, for `TRANSPARENT_SORT`. */
    transparentMediumAt(x: number, y: number, z: number): TransparentMedium;
    /**
     * Whether or not this world is connected to the server and initialized with data from the server.
     */
    isInitialized: boolean;
    /**
     * Whether the block registry, its chunk materials and the worker
     * registries are in place: from {@link initialize}, or earlier from
     * {@link preloadRegistry}. Texture and material work (the `apply*` and
     * `customize*` calls) needs only this, not the server's INIT.
     */
    isRegistryLoaded: boolean;
    /** What {@link preloadRegistry} loaded ahead of the INIT: the digest the
     * server names the registry by, the blocks object itself, and the section
     * extent the chunk materials were quantized for. */
    private preloadedRegistry;
    private definitionSignature;
    /**
     * The network packets to be sent to the server.
     * @hidden
     */
    packets: MessageProtocol[];
    /**
     * Internal event emitter for chunk lifecycle events.
     * @hidden
     */
    private chunkEvents;
    /**
     * The voxel cache that stores previous values.
     */
    private oldBlocks;
    /**
     * Cache for block meshes created by makeBlockMesh with cached option. Each
     * entry copies the face materials' maps as they stood when it was built, so
     * {@link noteBlockTextureWritten} drops the lot whenever a block texture is
     * written rather than letting a stale snapshot keep being served.
     */
    private blockMeshCache;
    /**
     * How many times a block texture has been written, bumped by every texture
     * API. Every atlas slot starts life as the magenta-and-black unknown
     * checker, and painting is spread over the load (image loads resolve
     * whenever they resolve), so anything that samples the atlas into its own
     * table has to be able to tell that its table predates the paint. Compare
     * this against the value read when the table was built; unequal means
     * rebuild.
     */
    blockTextureGeneration: number;
    /**
     * The internal clock.
     */
    private timer;
    /**
     * When the world clock last took the server's time, in `performance.now()`
     * seconds, so the next frame advances it only by what came after
     * (`clockStepSince`). `-Infinity` once a frame has used it.
     */
    private clockSyncedAt;
    /**
     * A map of initialize listeners on chunks.
     */
    private chunkInitializeListeners;
    /**
     * The client's only copy of the world's block entities; see
     * {@link BlockEntityLedger} for why it is never pruned and why an update
     * for a chunk without data waits rather than expiring.
     */
    private blockEntities;
    private blockEntityUpdateListeners;
    /**
     * Every per-voxel isolated-face material and what it wears, behind
     * {@link textureCensus} and {@link fillUnpaintedSurfaces}.
     */
    private isolatedFaces;
    /** Own-texture face defaults painted by a fallback fill, not their art. */
    private fallbackOwnFaceKeys;
    private blockUpdateListeners;
    /**
     * The JSON data received from the world. Call `initialize` to initialize.
     */
    private initialData;
    private initialEntities;
    private chunkRefreshQueue;
    /** When overdue chunk requests were last looked for; see `reportOverdueChunkRequests`. */
    private overdueRequestsCheckedAt;
    private chunkIdReplacements;
    extraInitData: Record<string, unknown>;
    /**
     * The internal time in seconds.
     */
    private _time;
    /**
     * Days the world clock has completed, from the server's stats. Absent
     * from servers that predate it, which count as day zero.
     */
    private _day;
    /**
     * The internal render radius in chunks.
     */
    private _renderRadius;
    /**
     * The internal delete radius in chunks.
     */
    private _deleteRadius;
    /**
     * The chunk the player was in as of the last update, used to decide which
     * chunks are far enough away to skip their below-cutoff levels.
     */
    private centerChunk;
    /**
     * The altitude the player was at as of the last update. Culling depends on
     * it because the cut is only hidden while the deck lies between the eye and
     * it, which stops being true from underneath.
     */
    private centerY;
    /**
     * Whether the cull is currently in effect. Held as state rather than derived
     * per call so it can lag the altitude that drives it; see
     * {@link updateDistantCullState}.
     */
    private distantCullHidden;
    /**
     * World Y each loaded chunk's meshes currently start at. A chunk first seen
     * from a distance sits at the cull altitude until the player comes close
     * enough to refine it down to `0`. Tracked here rather than read back off
     * `Chunk.meshes` because a level that meshes to nothing leaves no entry
     * there, and re-queueing those forever would be an invisible treadmill.
     */
    private chunkDetailFloor;
    /**
     * The subset of {@link chunkDetailFloor} still holding terrain back, with the
     * coordinates needed to find it again. Kept apart so the refinement pass can
     * walk the chunks that actually owe geometry instead of sweeping the whole
     * loaded disc every frame looking for them.
     */
    private culledChunks;
    /** Scratch state for the per-chunk frustum cull; see {@link updateChunkVisibility}. */
    private chunkCullFrustum;
    private chunkCullMatrix;
    private chunkCullBox;
    private chunkCullCameraPosition;
    /**
     * Section traversal graph behind
     * {@link WorldClientOptions.isCullingChunksByOcclusion}; see
     * {@link SectionVisibilityGraph}.
     */
    private sectionVisibility;
    /**
     * Fixed-point position scale for quantized chunk geometry, derived from
     * the server's section extent once options merge. Every consumer — mesh
     * placement, arena instance matrices, material defines — must agree with
     * the mesh workers, which derive the same value from the options object
     * each mesh request carries.
     */
    private chunkPositionUnits;
    /**
     * Blocks whose materials were rewritten through
     * {@link customizeMaterial}. A customized block cannot share a bucket
     * material (its shading is its own), so the bucket resolution in
     * {@link makeChunkMaterialKey} sends it back to its per-id material.
     */
    private customMaterialBlockIds;
    /**
     * The vec4-pair table the shared cutout buckets sway by (params: speed,
     * amplitude, scale, yScale; flags: rooted, cross shading, root height in
     * the cell), indexed by
     * each vertex's sway profile (its quantized position's fourth lane,
     * vertex-layout.ts). Slot 0 stays zeroed as the "no
     * sway" profile.
     */
    readonly swayProfileTable: ArrayUniform<Vector4, "vec4">;
    private swayProfileCount;
    private swayProfileIndexBySignature;
    private swayProfileIndexByVoxel;
    /** `swaysAsOne` of each block asked so far, by voxel id. */
    private swaysAsOneByVoxel;
    private meshWorkerPool;
    private urgentMeshWorkerPool;
    private lightWorkerPool;
    private textureLoaderLastMap;
    private isTrackingChunks;
    /** Whether the update being written is one this client made itself. */
    private isActiveBlockUpdateOwnEdit;
    private blockUpdatesQueue;
    /**
     * Where the queue's unapplied updates begin. A slice moves this on instead
     * of cutting the applied ones off the array's front, which shifted the
     * whole backlog (hundreds of thousands of entries under a mass edit) twice
     * every frame; the applied front is dropped once it is most of the array.
     */
    private blockUpdatesQueueHead;
    private get queuedBlockUpdates();
    private blockUpdatesToEmit;
    /** Replayed through the normal ingest path when each chunk's data lands. */
    private heldServerUpdates;
    private borderSwapHold;
    /** Most chunks any one light snapshot has copied this session. */
    private lightJobHighWaterChunks;
    /** Bytes of chunk copies the light workers hold right now. */
    private lightSnapshotBytesInFlight;
    private stopStatsSync;
    private isDisposed;
    /** Callbacks that end with this world; see {@link onDispose}. */
    private disposeCallbacks;
    private lightJobQueue;
    private lightJobIdCounter;
    private lightBatchIdCounter;
    /**
     * Cap on how many times one light job's leftover nodes (see
     * `LightWorkerResult.pendingFloods` / `pendingRemovals`) get resubmitted
     * as a follow-up job on the same bounding box. A healthy region converges
     * in one or two follow-ups; this only guards against a genuinely
     * pathological one looping forever.
     */
    private static readonly LIGHT_JOB_MAX_CONTINUATIONS;
    private blockUpdatesApplied;
    private lightSeedsAnalyzed;
    private static readonly warmColor;
    private static readonly coolColor;
    private static readonly nightColor;
    private static readonly dayAmbient;
    private static readonly nightAmbient;
    private lightJobsCompleteResolvers;
    private activeLightBatch;
    private memoryPressureMonitor;
    private accumulatedLightOps;
    /**
     * The clock chunk shaders animate on (waves, sway, flicker, animated
     * atlas frames): the shared clock, slewed and wrapped for the GPU, so
     * every player sees the same wave at the same moment.
     */
    readonly shaderClock: ShaderClock;
    /**
     * Create a new Voxelize world.
     *
     * @param options The options to create the world.
     */
    constructor(options?: Partial<WorldOptions>);
    /**
     * Whether {@link dispose} has run. A disposed world is a corpse: its
     * workers are gone and its chunks released, and anything still holding it
     * is holding the whole scene graph in memory for nothing.
     */
    get disposed(): boolean;
    /**
     * Tie a resource to this world's lifetime: `callback` runs once when the
     * world is disposed (at once, if it already has been). For timers, DOM
     * listeners and other things that close over the world from outside the
     * scene graph -- a texture repainted on an interval, a subscription -- and
     * would otherwise outlive it. A page that mounts a second world (a
     * hot-reload remount) keeps every such closure of the first alive, and the
     * world behind it, until the tab is reloaded.
     *
     * @returns A function that unregisters the callback.
     */
    onDispose: (callback: () => void) => (() => void);
    dispose: () => void;
    /**
     * The renderer's heap is shared with every web worker, and a worker that
     * runs out of V8 heap takes the whole tab down with it. When the watchdog
     * says the heap is close to its limit, drop every piece of pipeline state
     * that can be rebuilt or is pure cache: queued worker payloads (the largest
     * single allocations in the client) and the voxel history cache. Mesh work
     * comes back on its own through dirty chunks.
     *
     * Light work is deferred, never dropped. Every pending light job describes
     * voxel changes that are already applied and already meshed with their old
     * light — a pit cut into stone is black until its flood lands — and nothing
     * else ever comes back for them: a shed used to null the accumulated ops
     * and the pending jobs, and the pit stayed black until a reload while the
     * log counted zero dropped. The seeds are coordinate lists and cost nothing
     * to keep; the serialized chunk copies are what the shed is for, so those
     * are dropped and the seeds folded back for the next flush to rebuild.
     */
    private onMemoryPressureVerdict;
    private settleLightJobWaitersIfIdle;
    private dispatchMeshWorker;
    private dispatchMeshWorkerMeasured;
    private estimateGeometryProtocolBytes;
    benchmarkMeshTransfer(options: MeshTransferBenchmarkOptions): Promise<MeshTransferBenchmarkResult>;
    /**
     * Meshes a box of voxels on its own, through the mesh workers and onto the
     * chunk materials, as it would mesh standing in the world: the same
     * geometry, light, regional tint and shader programs. Past the box's edges
     * everything reads as air, so cut ends show their end grain. Lights and
     * tints come from the world where the box stands (`origin`); a cell with no
     * loaded chunk reads as open sky.
     *
     * The meshes stay out of the sun's shadow passes: those are cached, and
     * would keep a moving box's shadow where they last drew it.
     */
    private voxelBoxWorkQueue;
    /** The voxel-box work every box shares, a budgeted slice per frame. */
    private get voxelBoxWork();
    meshVoxelBox(box: VoxelBoxInput): Promise<VoxelBoxMesh>;
    /** Where a box's geometry sits in its group: quantized positions carry
     * their scale and bias. */
    private voxelBoxMatrix;
    /** One run of a bucket's built pieces, merged into a mesh of the box. */
    private addVoxelBoxMesh;
    /** A box's geometry, like a chunk's, tinted by where the box stands. */
    private makeVoxelBoxGeometry;
    private applyMeshResult;
    meshChunkLocally(cx: number, cz: number, level: number, generation?: number, isPriority?: boolean): Promise<void>;
    /**
     * Apply a texture to a face or faces of a block. This will automatically load the image from the source
     * and draw it onto the block's texture atlas.
     *
     * An isolated face, whose pixels belong to a voxel, takes this as its
     * default — what the face looks like where there is no voxel to ask, which
     * is every display mesh: a held block, a drop, an inventory thumbnail.
     * {@link applyBlockTextureAt} still overrides it per voxel.
     *
     * @deprecated When applying the same texture to multiple faces, use texture groups instead
     * for better atlas efficiency. Define texture_group on the server-side block faces and use
     * {@link applyTextureGroup} or {@link applyTextureGroups} on the client.
     *
     * @param idOrName The ID or name of the block.
     * @param faceNames The face names to apply the texture to.
     * @param source The source of the texture.
     */
    applyBlockTexture(idOrName: number | string, faceNames: string | string[], source: string | Color | HTMLImageElement | Texture): void;
    /**
     * A texture of a surface's own that shows `source`'s picture. A source
     * texture is never handed over as-is: whoever paints over the result
     * disposes what it replaces, and that must never reach a texture that
     * another material — a face default, the shared unknown — still wears.
     */
    private mintFaceTextureFrom;
    /**
     * The face's default just landed: every voxel of this face still on the
     * unknown checker (its chunk meshed before the registry's textures did)
     * puts the default on now, instead of waiting for a paint that may be a
     * long way off or never coming.
     */
    private dressUnknownIsolatedFaces;
    getIsolatedBlockMaterialAt(voxel: Coords3, faceName: string, defaultDimension?: number): ChunkMaterial;
    /**
     * The material a voxel's isolated face wears before its own content is
     * painted onto it — the moment between the chunk meshing and the block
     * entity's paint, or for good if that paint never comes.
     *
     * It starts as the face's default (the block's own art: a panel's blank
     * paper, a screen's dark glass), so an unpainted face reads as an empty
     * one. Only when the default itself has not been painted yet — chunk
     * meshing can run while the registry is still setting up — does it fall
     * back to the magenta-and-black unknown checker.
     */
    private getOrCreateIsolatedBlockMaterial;
    applyBlockTextureAt(idOrName: number | string, faceName: string, source: string | Color | HTMLImageElement | Texture, voxel: Coords3): ChunkMaterial;
    /**
     * The one place a voxel's isolated-face material is made or repainted,
     * so the ledger behind the texture census always knows what it wears.
     */
    private paintIsolatedFace;
    /**
     * What every block surface is wearing right now: atlas slots, own-texture
     * face defaults, and every voxel's isolated face, with the ones not yet
     * in their own art listed worst first. The harness asserts on this after
     * a load; a human would otherwise be hunting the scene for magenta.
     */
    textureCensus(): TextureCensus;
    /**
     * Dress every surface still on the unknown checker: an isolated face in
     * its default if that has landed, everything else in
     * `options.unpaintedFallbackColor`. The census keeps reporting them as
     * `fallback`, so a stage made presentable this way does not pass for a
     * finished one.
     */
    fillUnpaintedSurfaces(options?: {
        color?: string;
    }): TextureFillResult;
    /**
     * Apply multiple block textures at once. See {@link applyBlockTexture} for more information.
     *
     * @deprecated When applying the same texture to multiple faces, use texture groups instead
     * for better atlas efficiency. Define texture_group on the server-side block faces and use
     * {@link applyTextureGroup} or {@link applyTextureGroups} on the client.
     *
     * @param data The data to apply the block textures.
     * @returns A promise that resolves when all the textures are applied.
     */
    applyBlockTextures(data: {
        idOrName: number | string;
        faceNames: string | string[];
        source: string | Color;
    }[]): Promise<void[]>;
    applyTextureGroup(groupName: string, source: string | Color | HTMLImageElement | Texture): any;
    applyTextureGroups(data: {
        groupName: string;
        source: string | Color | HTMLImageElement | Texture;
    }[]): Promise<any[]>;
    /**
     * Apply a set of keyframes to a block. This will load the keyframes from the sources and start the animation
     * to play the keyframes on the block's texture atlas.
     *
     * @param idOrName The ID or name of the block.
     * @param faceNames The face name or names to apply the texture to.
     * @param keyframes The keyframes to apply to the texture.
     * @param fadeFrames The number of frames to fade between each keyframe.
     */
    applyBlockFrames(idOrName: number | string, faceNames: string | string[], keyframes: [number, string | Color | HTMLImageElement][], fadeFrames?: number): Promise<void>;
    /**
     * Apply a GIF animation to a block. This will load the GIF from the source and start the animation
     * using {@link applyBlockFrames} internally.
     *
     * @param idOrName The ID or name of the block.
     * @param faceNames The face name or names to apply the texture to.
     * @param source The source of the GIF. Note that this must be a GIF file ending with `.gif`.
     * @param interval The interval between each frame of the GIF in milliseconds. Defaults to `66.666667ms`.
     */
    applyBlockGif(idOrName: string, faceNames: string[] | string, source: string, interval?: number): Promise<void>;
    /**
     * Apply a resolution to a block. This will set the resolution of the block's texture atlas.
     * Keep in mind that this face or faces must be independent.
     *
     * @param idOrName The ID or name of the block.
     * @param faceNames The face name or names to apply the resolution to.
     * @param resolution The resolution to apply to the block, in pixels.
     */
    setResolutionOf(idOrName: number | string, faceNames: string | string[], resolution: number | {
        x: number;
        y: number;
    }): Promise<void>;
    getBlockFacesByFaceNames(id: number, faceNames: string | string[] | RegExp, warnUnknown?: boolean): {
        corners: {
            pos: [number, number, number];
            uv: number[];
        }[];
        dir: [number, number, number];
        independent: boolean;
        isolated: boolean;
        textureGroup: string | null;
        range: UV;
        name: string;
        emissive?: number;
        stageTintMask?: number;
        pigmentMask?: number;
        regionalTint?: boolean;
    }[];
    private getAllBlockFaces;
    /**
     * Get a chunk by its name.
     *
     * @param name The name of the chunk to get.
     * @returns The chunk with the given name, or undefined if it does not exist.
     */
    getChunkByName(name: string): Chunk;
    /**
     * Get a chunk by its 2D coordinates.
     *
     * @param cx The x coordinate of the chunk.
     * @param cz The z coordinate of the chunk.
     * @returns The chunk at the given coordinates, or undefined if it does not exist.
     */
    getChunkByCoords(cx: number, cz: number): Chunk;
    /**
     * Get a chunk that contains a given position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     * @returns The chunk that contains the position at the given position, or undefined if it does not exist.
     */
    getChunkByPosition(px: number, py: number, pz: number): Chunk;
    /**
     * Get a voxel by a 3D world position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     * @returns The voxel at the given position, or 0 if it does not exist.
     */
    getVoxelAt(px: number, py: number, pz: number): number;
    /**
     * The whole packed voxel word at a 3D world position — id, rotation,
     * stage and waterlogging together — or 0 where no chunk is loaded. For
     * callers that compare voxel states as a unit; `getVoxelAt` and its
     * siblings unpack one field each.
     */
    getRawVoxelAt(px: number, py: number, pz: number): number;
    setVoxelAt(px: number, py: number, pz: number, voxel: number): void;
    /**
     * Get a voxel rotation by a 3D world position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     * @returns The voxel rotation at the given position, or the default rotation if it does not exist.
     */
    getVoxelRotationAt(px: number, py: number, pz: number): BlockRotation;
    /** The rotation a voxel of `block` in `chunk` collides at: the identity
     * when the block's rotation bits are state. */
    private voxelRotationOf;
    /**
     * Set a voxel rotation at a 3D world position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     * @param rotation The rotation to set.
     */
    setVoxelRotationAt(px: number, py: number, pz: number, rotation: BlockRotation): void;
    /**
     * Get a voxel stage by a 3D world position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     * @returns The voxel stage at the given position, or 0 if it does not exist.
     */
    getVoxelStageAt(px: number, py: number, pz: number): number;
    setVoxelStageAt(px: number, py: number, pz: number, stage: number): void;
    /**
     * Whether the voxel at a 3D world position holds the world's waterlogging
     * fluid alongside its block.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     */
    getVoxelWaterloggedAt(px: number, py: number, pz: number): boolean;
    setVoxelWaterloggedAt(px: number, py: number, pz: number, isWaterlogged: boolean): void;
    /**
     * The level of waterlogging fluid held by the voxel at a 3D world position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     */
    getVoxelWaterlogLevelAt(px: number, py: number, pz: number): number;
    setVoxelWaterlogLevelAt(px: number, py: number, pz: number, level: number): void;
    /**
     * Get a voxel sunlight by a 3D world position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     * @returns The voxel sunlight at the given position, or 0 if it does not exist.
     */
    getSunlightAt(px: number, py: number, pz: number): number;
    setSunlightAt(px: number, py: number, pz: number, level: number): void;
    /**
     * Get a voxel torch light by a 3D world position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     * @param color The color of the torch light.
     * @returns The voxel torchlight at the given position, or 0 if it does not exist.
     */
    getTorchLightAt(px: number, py: number, pz: number, color: LightColor): number;
    setTorchLightAt(px: number, py: number, pz: number, level: number, color: LightColor): void;
    getLightValuesAt(vx: number, vy: number, vz: number): {
        sunlight: number;
        red: number;
        green: number;
        blue: number;
    };
    /**
     * Get a color instance that represents what an object would be like
     * if it were rendered at the given 3D voxel coordinate. This is useful
     * to dynamically shade objects based on their position in the world. Also
     * used in {@link LightShined}.
     *
     * @param vx The voxel's X position.
     * @param vy The voxel's Y position.
     * @param vz The voxel's Z position.
     * @returns The voxel's light color at the given coordinate.
     */
    getLightColorAt(vx: number, vy: number, vz: number): Color;
    /**
     * Get the block type data by a 3D world position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     * @returns The block at the given position, or null if it does not exist.
     */
    getBlockAt(px: number, py: number, pz: number): Block;
    /**
     * Get the highest block at a x/z position. Highest block means the first block counting downwards that
     * isn't empty (`isEmpty`).
     *
     * @param px The x coordinate of the position.
     * @param pz The z coordinate of the position.
     * @returns The highest block at the given position, or 0 if it does not exist.
     */
    getMaxHeightAt(px: number, pz: number): number;
    /**
     * Get the previous value of a voxel by a 3D world position.
     *
     * @param px The x coordinate of the position.
     * @param py The y coordinate of the position.
     * @param pz The z coordinate of the position.
     * @param count By how much to look back in the history. Defaults to `1`.
     * @returns
     */
    getPreviousValueAt(px: number, py: number, pz: number, count?: number): number;
    /**
     * Remember the value a voxel held before this change, dropping the
     * voxels first recorded longest ago once the store is full. A session that
     * carves thousands of voxels would otherwise keep one string key and one
     * growing array per voxel it ever edited, forever.
     */
    private recordVoxelHistory;
    getBlockOf(idOrName: number | string): Block;
    /**
     * Get the block type data by a block id. Unknown ids resolve to air
     * (logged once per id) so a server/client registry gap can never take
     * down meshing, lighting, or the agent bridge.
     *
     * @param id The block id.
     * @returns The block data for the given id, or air if it is unknown.
     */
    getBlockById(id: number): Block;
    getBlockByIdSafe(id: number): Block;
    /**
     * Get the block type data by a block name.
     *
     * @param name The block name.
     * @returns The block data for the given name, or null if it does not exist.
     */
    getBlockByName(name: string): Block;
    getBlockEntityDataAt(px: number, py: number, pz: number): T | null;
    getBlockEntityIdAt(px: number, py: number, pz: number): string | null;
    setBlockEntityDataAt(px: number, py: number, pz: number, data: T, options?: {
        replace?: boolean;
    }): void;
    /**
     * Get the status of a chunk.
     *
     * @param cx The x 2D coordinate of the chunk.
     * @param cz The z 2D coordinate of the chunk.
     * @returns The status of the chunk.
     */
    getChunkStatus(cx: number, cz: number): "to request" | "requested" | "processing" | "loaded" | null;
    getBlockFaceMaterial(idOrName: number | string, faceName?: string, voxel?: Coords3): ChunkMaterial;
    /**
     * Colour the far layer's surface-weather coat
     * (`chunkRenderer.uniforms.surfaceCoatColor`, see surface-weather.ts) as a
     * block face's texels average: the face named, or the block's top. Call
     * once block textures are painted; it returns false while the face's
     * texels cannot be read yet.
     */
    setSurfaceCoatFace(idOrName: number | string, faceName?: string): boolean;
    /** A block face from afar, as the chunks paint it (`readFarFaceLook`). */
    private farTerrainFaceLook;
    /**
     * The material bucket a geometry group lands in, mirroring
     * {@link getBlockFaceMaterial}'s resolution exactly. Geometry groups may
     * arrive keyed by face name without the face owning its own material — the
     * fluid mesher emits per-direction groups (`py`, `px`, ...) for water whose
     * registry faces are not independent, and they all resolve to the one fluid
     * material. Keying meshes by this bucket instead of the raw face name lets
     * those groups merge into a single mesh per chunk rather than five.
     */
    private getChunkMaterialBucket;
    getTextureInfo(): {
        sharedAtlas: {
            canvas: HTMLCanvasElement;
            countPerSide: number;
        } | null;
        textures: TextureInfo[];
    };
    addChunkInitListener: (coords: Coords2, listener: (chunk: Chunk) => void) => () => void;
    addBlockUpdateListener: (listener: BlockUpdateListener) => () => void;
    addBlockEntityUpdateListener: (listener: BlockEntityUpdateListener<T>) => () => void;
    /**
     * Register a typed event listener for chunk lifecycle events.
     *
     * @param event The event name to listen to.
     * @param listener The callback function to execute when the event is emitted.
     * @returns The world instance for chaining.
     */
    on<K extends keyof WorldChunkEvents>(event: K, listener: WorldChunkEvents[K]): this;
    /**
     * Unregister a typed event listener for chunk lifecycle events.
     *
     * @param event The event name to stop listening to.
     * @param listener The callback function to remove.
     * @returns The world instance for chaining.
     */
    off<K extends keyof WorldChunkEvents>(event: K, listener: WorldChunkEvents[K]): this;
    /**
     * Register a one-time typed event listener for chunk lifecycle events.
     *
     * @param event The event name to listen to once.
     * @param listener The callback function to execute when the event is emitted.
     * @returns The world instance for chaining.
     */
    once<K extends keyof WorldChunkEvents>(event: K, listener: WorldChunkEvents[K]): this;
    /**
     * Emit a typed chunk lifecycle event.
     * @hidden
     */
    private emitChunkEvent;
    /**
     * Whether or not if this chunk coordinate is within (inclusive) the world's bounds. That is, if this chunk coordinate
     * is within {@link WorldServerOptions | WorldServerOptions.minChunk} and {@link WorldServerOptions | WorldServerOptions.maxChunk}.
     *
     * @param cx The chunk's X position.
     * @param cz The chunk's Z position.
     * @returns Whether or not this chunk is within the bounds of the world.
     */
    isWithinWorld(cx: number, cz: number): boolean;
    isChunkInView(center: Coords2, target: Coords2, direction: Vector3, threshold: number): boolean;
    /**
     * Raycast through the world of voxels and return the details of the first block intersection.
     *
     * @param origin The origin of the ray.
     * @param direction The direction of the ray.
     * @param maxDistance The maximum distance of the ray.
     * @param options The options for the ray.
     * @param options.ignoreFluids Whether or not to ignore fluids. Defaults to `true`.
     * @param options.ignorePassables Whether or not to ignore passable blocks. Defaults to `false`.
     * @param options.ignoreSeeThrough Whether or not to ignore see through blocks. Defaults to `false`.
     * @param options.ignoreList A list of blocks to ignore. Defaults to `[]`.
     * @returns
     */
    raycastVoxels: (origin: Coords3, direction: Coords3, maxDistance: number, options?: {
        ignoreFluids?: boolean;
        ignorePassables?: boolean;
        ignoreSeeThrough?: boolean;
        ignoreList?: number[];
    }) => {
        point: number[];
        normal: number[];
        voxel: number[];
    };
    getBlockAABBsByIdAt: (id: number, vx: number, vy: number, vz: number) => AABB[];
    getBlockAABBsAt: (vx: number, vy: number, vz: number) => AABB[];
    /**
     * The boxes a rigid body collides with in the voxel at `vx, vy, vz`, in
     * world space: exactly what the physics engine stands bodies on. Empty
     * where no chunk is loaded, and for passable blocks and fluids.
     */
    getCollisionAABBsAt: (vx: number, vy: number, vz: number) => AABB[];
    /**
     * Each block's own collision boxes as a rotation turns them, in the
     * voxel's space: the same for every voxel of that block and rotation, so
     * they are turned once. Turning them for every voxel a body's sweep asked
     * about (each a dozen arrays and closures) was a fifth of everything the
     * page allocated while a player stood in a village of logs and stairs.
     */
    private turnedAabbs;
    private turnedAabbsOf;
    /** The boxes and the list {@link collisionBoxesForSweep} hands out. */
    private sweepBoxes;
    private sweepList;
    /**
     * {@link getCollisionAABBsAt} for the physics engine, which reads a
     * voxel's boxes and is done with them before it asks about the next
     * voxel: the list and the boxes in it are the caller's to read until the
     * next call, which reuses them. Never keep or change what this returns.
     *
     * A body's sweep asks about every voxel around it, several times a frame,
     * most of them air: a new list for each, and new boxes for each solid
     * one, was a fifth of everything the page allocated while a player stood
     * still. The rare shapes (branches, blocks whose boxes depend on their
     * neighbours) are answered as before, with lists of their own.
     */
    private collisionBoxesForSweep;
    /** As {@link turnedAabbs}, keyed by a voxel's raw rotation bits. */
    private turnedAabbsByBits;
    /**
     * A block's own boxes, turned as the voxel's rotation bits (`raw`'s) say
     * and placed at the voxel, written into `list` from `pool`: both are the
     * caller's to read until it next asks with the same pair.
     */
    private placeTurnedBoxes;
    /** The boxes and the list a voxel raycast reads each voxel's boxes from. */
    private raycastBoxes;
    private raycastList;
    /**
     * World-space height the server's bodies find the voxel at `vx, vy, vz`
     * standing to (its block's `barrierHeight` above the voxel's floor), or
     * `-Infinity` where its block has no barrier or no chunk is loaded. The
     * client's own body collides with {@link getCollisionAABBsAt} alone; the
     * physics engine reads this so automatic moves never carry it over.
     */
    getBarrierTopAt: (vx: number, vy: number, vz: number) => number;
    /**
     * The boxes the branch voxel of `block` at `vx, vy, vz` is drawn and
     * collides as, in blocks of the voxel: a one-voxel branch or fin's core
     * and arms, or a wide section cell's slice of its core's tube (see
     * `branch.ts`). Empty for a block that is not a branch, a cut core and a
     * shell whose core is gone.
     */
    getBranchAABBsAt: (block: Block, vx: number, vy: number, vz: number) => AABB[];
    getBlockAABBsForDynamicPatterns: (vx: number, vy: number, vz: number, dynamicPatterns: BlockDynamicPattern[]) => {
        aabb: AABB;
        worldSpace: boolean;
    }[];
    getBlockPassableForDynamicPatterns: (vx: number, vy: number, vz: number, dynamicPatterns: BlockDynamicPattern[], defaultPassable: boolean) => boolean;
    getBlockFacesForDynamicPatterns: (blockId: number, dynamicPatterns: BlockDynamicPattern[]) => Block["faces"];
    /**
     * This sends a block update to the server and updates across the network. Block updates are queued to
     * {@link World.chunks | World.chunks.toUpdate} and scaffolded to the server {@link WorldClientOptions | WorldClientOptions.maxUpdatesPerUpdate} times
     * per tick. Keep in mind that for rotation and y-rotation, the value should be one of the following:
     * - Rotation: {@link PX_ROTATION} | {@link NX_ROTATION} | {@link PY_ROTATION} | {@link NY_ROTATION} | {@link PZ_ROTATION} | {@link NZ_ROTATION}
     * - Y-rotation: 0 to {@link Y_ROT_SEGMENTS} - 1.
     *
     * This ignores blocks that are not defined, and also ignores rotations for blocks that are not {@link Block | Block.rotatable} (Same for if
     * block is not {@link Block | Block.yRotatable}).
     *
     * @param vx The voxel's X position.
     * @param vy The voxel's Y position.
     * @param vz The voxel's Z position.
     * @param type The type of the voxel.
     * @param options The options for the voxel.
     * @param options.rotation The major axis rotation of the voxel.
     * @param options.yRotation The Y rotation on the major axis. Applies to blocks with major axis of PY or NY.
     * @param options.stage The stage of the voxel.
     * @param options.source Whether the update is from the client or server. Defaults to "client".
     */
    updateVoxel: (vx: number, vy: number, vz: number, type: number, options: {
        rotation?: number;
        yRotation?: number;
        stage?: number;
        source?: "client" | "server";
    }) => void;
    /**
     * Expand a batch of updates so every coupled unit it touches changes
     * whole — the mirror of the server's update intake, run on every batch
     * `updateVoxels` receives. Exposed so a caller can learn the outcome of a
     * placement before committing to it (an anchor whose partner voxel is
     * occupied expands to nothing); the result is idempotent, so it can be
     * handed straight back to {@link World.updateVoxels}. See
     * {@link expandCoupledUpdates}.
     */
    expandCoupledUpdates: (updates: BlockUpdate[]) => BlockUpdate[];
    /**
     * Mirror of the server's placement rule so the player who places a block
     * into water does not watch a block-shaped air pocket for a round trip.
     * The server's echo is authoritative and overwrites whatever this guessed.
     */
    private predictWaterlogging;
    /**
     * This sends a list of block updates to the server and updates across the network. Block updates are queued to
     * {@link World.chunks | World.chunks.toUpdate} and scaffolded to the server {@link WorldClientOptions | WorldClientOptions.maxUpdatesPerUpdate} times
     * per tick. Keep in mind that for rotation and y-rotation, the value should be one of the following:
     *
     * - Rotation: {@link PX_ROTATION} | {@link NX_ROTATION} | {@link PY_ROTATION} | {@link NY_ROTATION} | {@link PZ_ROTATION} | {@link NZ_ROTATION}
     * - Y-rotation: 0 to {@link Y_ROT_SEGMENTS} - 1.
     *
     * This ignores blocks that are not defined, and also ignores rotations for blocks that are not {@link Block | Block.rotatable} (Same for if
     * block is not {@link Block | Block.yRotatable}).
     *
     * A batch written here remeshes on the urgent lane, ahead of everything
     * the server streams in, because it is the player's own edit. That holds
     * for `"server"` too, which only keeps the batch off the wire: the way to
     * show at once an edit that a method of the game's own commits.
     *
     * @param updates A list of updates to send to the server.
     * @param source `"client"` (the default) sends the updates to the server;
     * `"server"` writes them here only.
     */
    updateVoxels: (updates: BlockUpdate[], source?: "client" | "server") => void;
    private convertServerUpdates;
    /**
     * Land a server UPDATE batch in the world.
     *
     * Order is the whole contract: the server commits writes in sequence, so
     * two batches touching one voxel must apply in arrival order or the stale
     * word wins. A small batch therefore never jumps a backlog that is still
     * draining — it queues behind it. Small batches with nothing ahead of them
     * apply now, but only under the per-frame budget; whatever the budget
     * leaves spills into the same queue, so a burst of fluid ticks costs a
     * bounded slice of each frame instead of one long one. Bulk echoes (agent
     * fills, large direct edits) always take the queue so a 50k-voxel tick
     * batch cannot freeze the main thread the way a synchronous relight would.
     */
    private ingestServerUpdates;
    private applyServerUpdatesImmediately;
    /**
     * Propagate light nodes outward through the loaded chunks. The algorithm
     * itself lives in {@link "./lighting"} and senses the world through the
     * {@link VoxelLightVolume} slice this class satisfies.
     */
    floodLight(queue: LightNode[], color: LightColor, min?: Coords3, max?: Coords3): void;
    removeLight(voxel: Coords3, color: LightColor): void;
    /**
     * Batch remove light from multiple voxels that previously emitted the same light color.
     * This drastically improves performance when many contiguous light sources are removed at once.
     */
    removeLightsBatch(voxels: Coords3[], color: LightColor): void;
    /**
     * Record that a block texture was written: drop every cached
     * {@link makeBlockMesh} group and advance
     * {@link blockTextureGeneration}. A face whose material swaps its map —
     * every own-texture face does — would otherwise leave the cached mesh
     * showing whatever the map used to be. Meshes already handed out keep their
     * textures; the next build is current.
     */
    private noteBlockTextureWritten;
    /**
     * Get a mesh of the model of the given block.
     *
     * @param id The ID of the block.
     * @param options The options of creating this block mesh.
     * @param options.material The type of material to use for this generated mesh.
     * @param options.separateFaces: Whether or not to separate the faces of the block into different meshes.
     * @param options.crumbs: Whether or not to mess up the block mesh's faces and UVs to make it look like crumbs.
     * @param options.centered: Whether or not to center the geometry vertices around origin (default: false).
     * @param options.cached: Whether to return a cached mesh if available (default: false). When true, the same mesh instance is returned for identical options. Callers should clone the mesh if they need to modify it.
     * @returns A 3D mesh (group) of the block model.
     */
    makeBlockMesh: (idOrName: number | string, options?: Partial<{
        separateFaces: boolean;
        crumbs: boolean;
        material: "basic" | "standard";
        centered: boolean;
        cached: boolean;
    }>) => Group<import("three").Object3DEventMap>;
    /**
     * A see-through display copy drawing order-independently: its solid
     * texels keep the copy's depth write, its translucent ones blend, as on
     * the block's chunk mesh.
     */
    private splitDisplayCopyTexels;
    hasCustomBlockMaterial: (id: number) => boolean;
    /**
     * Register a sway profile for a cutout block instead of compiling it a
     * bespoke material: the block stays in its shared cutout bucket and its
     * quads carry the profile's index into {@link swayProfileTable}.
     * Parameter defaults mirror `customShaders.sway`; `isCrossShaded` selects
     * the flattened cross-quad shading (fixed sun incidence, no face shade).
     *
     * A rooted plant bends from its root, and a plant set into a block lower
     * than its cell (a sunk garden bed) is rooted below its cell's floor: at
     * the floor of its hitbox, the rule the mesher steps a stack's vertices
     * by (`stack_root_y`). The profile carries that offset, so the two agree
     * for any block. Such a plant needs a stack group to bend; without one
     * it holds still.
     *
     * A block that stands alone in its cell (a crossed plant, a crop) sways
     * as one thing: every vertex of it at one height takes the same push, so
     * its sheets lean together. A block with a face on its cell's side (a
     * leaf cube) tiles with its neighbours and moves vertex by vertex, which
     * keeps the seams between them closed (`swaysAsOne`, vertex-layout.ts).
     * The same holds for a fixed sway set with {@link customizeMaterial}.
     */
    setBlockSway: (idOrName: number | string, options?: Partial<{
        speed: number;
        amplitude: number;
        scale: number;
        rooted: boolean;
        yScale: number;
        isCrossShaded: boolean;
    }>) => void;
    /**
     * Give a block (or one of its faces) a shading of its own: a fixed sway
     * baked into its program (`customShaders.sway`), a different kind (a
     * fluid drawn as a see-through surface), or hooks that remap its texture
     * or replace its lit colour (`ChunkShadingHooks`). The block leaves any
     * shared bucket for its own material; meshes keep that material and pick
     * the new program up on their next draw.
     */
    customizeMaterial: (idOrName: number | string, faceName?: string | null, customization?: Partial<ChunkMaterialOptions>) => ChunkMaterial;
    /**
     * The next {@link prepareTransparency} re-plans every see-through mesh
     * drawn with `changed` (every one, without it) from scratch: its shader or
     * its bucket changed, and its texel forks copied the old.
     */
    private replanSeeThroughTexels;
    customizeBlockDynamic: (idOrName: number | string, fn: Block["dynamicFn"]) => void;
    /**
     * Load the server's block registry ahead of its INIT: the blocks, their
     * chunk materials and texture atlas, and the mesh and light workers'
     * registries. Everything that only paints or customizes blocks (the
     * `apply*` and `customize*` calls, block meshes) can then start while the
     * join is still on the wire, instead of after it.
     *
     * `blocks` must be the registry exactly as the server sent it under
     * `digest` (the network's parsed copy of the registry it holds, which the
     * INIT that leaves the registry out is completed with), and is mutated as
     * {@link initialize} would. `sectionExtent` is the chunk shape the world
     * expects (the last INIT's, say); the materials' vertex quantization
     * follows it and is corrected at {@link initialize} if the INIT disagrees.
     * {@link initialize} then keeps all of it when its INIT names the same
     * registry, and refuses to mix registries when it names another: it emits
     * `world-definition-changed` and throws.
     */
    preloadRegistry(blocks: Record<string, unknown>, digest: string, sectionExtent?: {
        chunkSize: number;
        maxHeight: number;
        subChunks: number;
    }): Promise<void>;
    /** A {@link preloadRegistry} in progress or done. */
    private registryPreload;
    /** The digest of the registry {@link preloadRegistry} loaded, if any. */
    get preloadedRegistryDigest(): string | null;
    /**
     * The preloaded registry, when the INIT carries the same one: the very
     * objects, or the registry its digest names. Null when nothing was
     * preloaded. A preloaded registry the INIT does not name cannot be mixed
     * with its chunks: that is a definition change.
     */
    private claimPreloadedRegistry;
    /**
     * A preloaded registry was loaded with the overrides the host declared;
     * the INIT names the world's. Different lists cannot be mixed: the
     * materials and the workers already hold the declared blocks.
     */
    private claimPreloadedBlockOverrides;
    /** Re-quantize the preloaded chunk materials when the INIT's chunk shape
     * turned out to differ from the one they were made for. */
    private requantizePreloadedMaterials;
    private postRegistryToWorkers;
    /** Normalize the server's block definitions and index them by id and name. */
    private loadBlockRegistry;
    /**
     * Initialize the world with the data received from the server. This includes populating
     * the registry, setting the options, and creating the texture atlas.
     */
    initialize(): Promise<void>;
    update(position?: Vector3, direction?: Vector3, camera?: Camera, isSpectating?: boolean): void;
    /**
     * Set once the chunks around the player have all loaded the first time,
     * or once waiting on them has run past `SPAWN_WINDOW_WAIT_MS`.
     */
    private hasSpawnWindow;
    /** When the initialized world first asked after its spawn window. */
    private spawnWindowSince;
    /**
     * The spawn window's chunks, as offsets from the player's chunk: the ones
     * within `SPAWN_WINDOW_RADIUS` this world will ask for at its render
     * radius.
     */
    private spawnWindowOffsets;
    /**
     * Whether this world is still waiting on its spawn window
     * (`spawnWindowOffsets`): from initialization until those chunks have all
     * loaded once. Nothing is drawn yet that handling a chunk at once could
     * stall, and the join waits on exactly these, so meanwhile the network
     * decodes each packet as it arrives
     * ({@link NetIntercept.wantsMessagesOnArrival}) and a LOAD is applied as
     * it lands ({@link applySpawnWindowOnArrival}) instead of each waiting for
     * its own free turn of a main thread busy with loading work.
     *
     * @hidden
     */
    wantsMessagesOnArrival: () => boolean;
    /**
     * Apply the spawn window's chunks that have landed now, not on the next
     * update, which during a join can be a long loading task away, and hand
     * their meshes to the workers now rather than on the next frame.
     * `processChunks` takes the nearest first, a few a pass, so these passes
     * cover the window (and at most a pass's worth of farther chunks).
     */
    private applySpawnWindowOnArrival;
    /**
     * Stamps the moment each chunk request left for the server: `requestChunks`
     * queues the LOAD packet, but the socket only sees it on the next flush the
     * main thread gets to, and a slow chunk window has to be able to tell that
     * wait apart from the server's.
     *
     * @hidden
     */
    onPacketsSent: (packets: MessageProtocol[]) => void;
    /**
     * The message interceptor.
     *
     * @hidden
     */
    onMessage(message: MessageProtocol<any, unknown, {
        voxel: Coords3;
        json: string;
    }>): void;
    private handleEntities;
    /**
     * Hand the listeners every block entity in `chunk` whose update arrived
     * before the chunk had data. Runs when a chunk's data lands, so a panel
     * whose chunk loads two minutes — or an hour — after the join is painted
     * the moment its voxels exist, from the copy kept since the join.
     */
    private deliverBlockEntitiesForChunk;
    get time(): number;
    set time(time: number);
    /**
     * Days the world clock has completed. With {@link World.time} it forms
     * {@link World.sharedClock}; on its own it is what a moon phase or a
     * "day N" readout would count.
     */
    get day(): number;
    /**
     * Seconds since the world's clock began: `day * timePerDay + time`. Unlike
     * {@link World.time} it never wraps at midnight, and every client of a
     * world agrees on it to within the STATS sync threshold, which makes it
     * the clock for cosmetic motion all players must see alike — cloud drift,
     * the shooting-star schedule. A `/time` jump moves it within the current
     * day, so those effects jump with the sky rather than diverging from it.
     *
     * A world whose clock is frozen (`doesTickTime` false) has no shared game
     * clock at all, so the wall clock stands in: clients agree to within their
     * NTP skew, which is all a cosmetic schedule needs.
     */
    get sharedClock(): number;
    get renderRadius(): number;
    set renderRadius(radius: number);
    /**
     * A fixed fog distance in blocks, independent of `renderRadius`; `null`
     * when fog is still derived from the radius. See
     * `WorldOptions.fogDistance`.
     */
    get fogDistance(): number | null;
    set fogDistance(distance: number | null);
    getBaseFogRange(): WorldFogRange;
    /**
     * How far the far-terrain layer reaches past the viewer, in blocks; 0
     * turns it off. Takes effect only in a world that serves far terrain.
     * The fog range follows it. See `WorldOptions.farTerrainDistance`.
     */
    get farTerrainDistance(): number;
    set farTerrainDistance(distance: number);
    /** Write the base fog range into the chunk uniforms. */
    private applyBaseFogRange;
    /**
     * Drive the far layer and send the tile requests it queued. Runs after the
     * sky so the frame's sun and fog are already current.
     */
    private isFarColumnPending;
    private updateFarTerrain;
    get deleteRadius(): number;
    /**
     * Flips how every chunk atlas samples at glancing angles, live: no world
     * rebuild, no chunk remesh, just the texture's filter/mip state (see
     * `AtlasTexture.applyFiltering`, `WorldOptions.blockTextureFiltering`).
     * Meant for an A/B run — flip it, hold a pose, measure, flip it back.
     */
    setBlockTextureFiltering(mode: WorldOptions["blockTextureFiltering"]): void;
    /** Every distinct texture bound to a chunk material's `map`, deduplicated
     * (many blocks share one shared-opaque/cutout atlas). */
    private forEachUniqueAtlasMap;
    private resyncChunkStagesAfterRejoin;
    /**
     * A rejoin's INIT carries every block entity in the world, and the server
     * counts each one as delivered: it sends none of them again, and never a
     * delete for one removed while this client was away. Those entities used
     * to be parked as initial entities, which only a first join ever reads,
     * so a rejoined client kept whatever it had from before the drop. The
     * INIT is the whole truth: record what it carries, and delete what it no
     * longer has.
     */
    private resyncBlockEntitiesAfterRejoin;
    private requestChunks;
    /**
     * Retries keep a lost request moving, but a chunk asked for over and over
     * with nothing ever arriving is a hole nobody sees until it is looked at.
     * Name it, with whether its requests ever left this client.
     */
    private reportOverdueChunkRequests;
    private reportChunkIdReplacements;
    private processChunks;
    /**
     * The display overrides' light (`setDisplayBlockOverrides`) for chunks
     * that just arrived lit the server's way: each of their changed blocks,
     * and each changed block of a loaded chunk round them close enough for
     * its light to cross into them, relit as if it had just turned from the
     * server's block into the drawn one. Relighting a block already relit
     * takes its light away and floods it back the same; where the drawn
     * block lets less torchlight through than the server's, the arrived
     * chunk's rim near it loses the server's brighter light first
     * (`displayRimRemovals`).
     */
    private relightDisplayBlocks;
    /**
     * A block entity update can be handed to listeners once its chunk has
     * voxel data — that is what lets a painter find the block and key its
     * material by voxel; the chunk's meshes pick the material up whenever they
     * build, before or after.
     */
    private isChunkReadyForEntityUpdates;
    private maintainChunks;
    private triggerBlockUpdateListeners;
    /**
     * Update the physics engine by ticking all inner AABBs.
     */
    private updatePhysics;
    /** Show or hide the meshed cloud deck. */
    setClassicCloudsEnabled(enabled: boolean): void;
    /**
     * Draw a volumetric cloud deck with these options, reshape the one already
     * drawn, or (with `null`) drop it. It lights and hazes from the same
     * uniforms as the meshed deck and grows from the same seed.
     */
    /**
     * The world's atmosphere as every fogged surface reads it: the chunk
     * uniforms' sky fog, glow and camera water, with the beam's share.
     */
    get atmosphere(): SkyFogInputs;
    private skyFogInputsOf;
    setVolumetricClouds(options: Partial<VolumetricCloudsOptions> | null): void;
    updateSkyAndClouds(position: Vector3): void;
    /**
     * Update the uniform values.
     */
    private updateUniforms;
    updateShaderLighting(camera: Camera, position: Vector3): void;
    /**
     * Whether the voxel at a world position holds water: either it is a fluid
     * block or a block waterlogged with the world's fluid. Reads the packed
     * voxel word once off the chunk instead of resolving the chunk twice (once
     * for the waterlogging bit, once for the block).
     */
    isFluidOrWaterloggedAt(vx: number, vy: number, vz: number): boolean;
    private isRawVoxelFluid;
    /**
     * The water column standing over a point — its depth below the resting
     * surface and where that surface sits — or `null` when the point is not
     * in water. See {@link measureWaterColumn} for the walk itself.
     *
     * A column is one (x, z), so it lives in exactly one chunk: the chunk
     * resolves once and every block of the walk is a raw read off it. The
     * per-block `getBlockAt` walk this replaces paid a chunk name lookup and
     * a registry lookup for every block between the point and the surface,
     * so a fish forty blocks down cost forty of each, several times a second.
     */
    measureWaterColumnAt(x: number, y: number, z: number): WaterColumnSample | null;
    /**
     * Whether a fluid voxel is still fluid sealed under the voxel above it: an
     * opaque full cube, which the mesher fills the fluid up to instead of
     * drawing a surface (`is_sealed_under_ceiling` in the mesher).
     */
    private isRawVoxelSealedFluid;
    /**
     * The water column over the camera, its waterline at the open surface of
     * the water it is in. Where the column ends at a roof (a shelf, an arch,
     * a flooded cave) that is the surface {@link findWaterBodySurface} walks
     * to, not the roof's underside: the waterline is one plane for every
     * fragment in view, and at the roof it would lift the water beside the
     * rock out of the sea.
     */
    private measureCameraWaterColumn;
    /**
     * Whether the air over a water column's top is shut in by a roof within
     * {@link WATER_OPTICS.pocketRoofScanBlocks}: a bell or a pocket that may
     * be trapped inside deeper water, rather than open sky.
     */
    private isAirPocketAbove;
    /**
     * The regional water look at a column: the colour water takes on there
     * and how far it has turned from the world's plain water (a muddy pool, a
     * swamp), blended between the chunk's corners exactly as the surface is
     * drawn. `null` is plain water; `undefined` means the chunk has not
     * arrived, so nothing is known yet.
     */
    getWaterLookAt(x: number, z: number): WaterLook | null | undefined;
    updateWaterOptics(cameraPosition: Vector3, deltaSeconds: number): void;
    /**
     * Throws away every cached shadow map, the sun's cascades and the local
     * lights' faces alike, so the next shadow pass draws them all again: for a
     * caller whose earlier passes left casters out on purpose.
     */
    invalidateShadowMaps(): void;
    renderShadowMaps(renderer: Renderer, entities?: Object3D[], instancePools?: Group[], options?: {
        /**
         * Draw the cascades even while the sun's shadows are faded or its
         * light swings fast, both of which skip them in play. For frames drawn
         * to link programs ahead of play (see `CSMRenderer.forceRender`).
         */
        force?: boolean;
    }): void;
    /** Scratch for {@link foldPoolCasterBounds}; grown once per pool index. */
    private readonly poolCasterBoundsScratch;
    private foldPoolCasterBounds;
    private buildChunkMesh;
    private isQuantizedChunkVoxel;
    /**
     * Every geometry leaves here in the canonical format for its transparency
     * class — quantized (u16 positions/uvs, i8 normals) or full-float for the
     * main-thread-sorted buckets — regardless of whether it came from the mesh
     * worker (already canonical) or from a server mesh (always f32 on the
     * wire). One format per class is a hard requirement: material shaders bake
     * the dequantization define at creation, and the region arenas'
     * `BatchedMesh` storage adopts the first geometry's attribute types.
     */
    private canonicalizeChunkGeometry;
    private makeChunkBufferGeometry;
    /**
     * A chunk geometry's position attribute: quantized positions four-wide,
     * the fourth lane the vertex's sway profile (vertex-layout.ts), float
     * positions as they are. Shared-cutout geometry carries its sway profile
     * per vertex so one material serves every species; every geometry of a
     * qualifying block carries it, so any bucket it lands in merges.
     */
    private chunkPositionAttribute;
    /**
     * Whether a block's quads carry a sway anchor: it may sway (a profile
     * that moves, or a material of its own, which may carry a fixed sway or a
     * game's displacement) and it sways as one thing (`swaysAsOne`), every
     * look it has. A block that holds still is left out: the anchor costs a
     * pass over its quads.
     */
    private isSwayAnchored;
    private placeChunkMesh;
    private buildChunkMeshTimed;
    /**
     * One mesh for one geometry, placed in the chunk: the non-merged path, and
     * the only path for an animated block's per-voxel geometry. `null` when
     * the geometry has no material to wear.
     */
    private makeSingleChunkMesh;
    /**
     * A per-voxel geometry of a block that animates. The mesher only keys a
     * geometry by position for an isolated face or an animated block, so the
     * flag on the block is what tells the two apart.
     */
    private isAnimatedGeometry;
    /** The arena bucket a geometry is batched in, or null for a mesh. */
    private arenaBucketOf;
    private readonly blockGpuBuckets;
    /**
     * Whether a see-through block's own bucket draws from the GPU
     * (`gpu-terrain-bucket.ts`): a block-wide material (not a face's or a
     * voxel's), not a fluid unless the blended layers accumulate, and split
     * into a depth draw and a blended one only when they do. One draw a pass
     * (two for a split) for every section of the block, however sparse.
     */
    private isBlockGpuBucket;
    /** The GPU buckets of fluids (`registerArenaRegionMesh` gives them the water's passes). */
    private readonly fluidBuckets;
    /**
     * The buckets whose sections are plants: hidden past the plant detail
     * distance like the shared plant bucket's.
     */
    private readonly plantBuckets;
    private batchedBuckets;
    /**
     * The arena buckets batched now: all of them, less a see-through bucket
     * whose textures split into a depth draw and a blended draw (translucent
     * texels beside solid ones). A batch gives one draw from its buffers, so
     * such a bucket's sections stay meshes until its textures change back.
     * A block's own see-through bucket (sea grass, lichen) is not batched:
     * measured in a large world, its sections are so sparse that a page per
     * region drew nearly as often as the section meshes it replaced.
     */
    private batchedArenaBuckets;
    private applyArenaSectionGeometry;
    /** Scratch arrays the region arena merges write into (see applyArenaSectionGeometry). */
    private readonly arenaMergeScratch;
    /**
     * What a merged section geometry carries besides its parts' arrays, as
     * `makeChunkBufferGeometry` gives one part: the chunk's biome colour
     * corners, and a sway profile per vertex for a bucket of swaying blocks
     * (decided by the bucket's first voxel; a bucket holds one kind).
     */
    private chunkMergeExtras;
    get sectionVisibilityStats(): {
        sections: number;
        constrained: number;
        reached: number;
        visible: number;
        isComplete: boolean;
        walks: number;
    };
    /**
     * Sections currently drawn partway through their own fog color, by
     * `cx,cz,level`, so a remesh mid-fade lands at the same reveal instead of
     * flashing to full for a frame. Entries leave at 1 or on chunk unload.
     */
    private sectionReveals;
    /**
     * Draw a section partway through its own fog color: `0` is pure fog tint
     * (the sky-dome gradient it would vanish into at distance), `1` is the
     * section as itself. The terrain fade-in drives this per frame.
     *
     * Reaches both render paths of a section. Its shared-opaque geometry lives
     * in a region arena slot, whose per-instance batching color carries the
     * value into `vChunkReveal`; everything else is a per-section mesh on a
     * shared material, which gets the value through a per-draw `uChunkReveal`
     * that is reset after each draw so the same material draws every other
     * chunk unrevealed. Returns whether the section had anything to draw.
     */
    setSectionReveal(cx: number, cz: number, level: number, reveal: number): boolean;
    private ensureRegionArenas;
    /**
     * A region mesh is drawn as its bucket's section meshes were: a
     * see-through bucket's like any see-through chunk mesh (its render
     * order, and its texel plan when blended layers accumulate), and a
     * bucket that casts no shadow kept out of the shadow passes.
     */
    /**
     * A bucket drawn from the GPU (`gpu-terrain-bucket.ts`): its sections in
     * one buffer, culled and packed per pass by a compute pass, one indirect
     * draw. Its material is a fork of the bucket's (its own graph) that takes
     * the base's values before each pass, as the arena pages sharing the base
     * would.
     */
    private makeGpuTerrain;
    private registerArenaRegionMesh;
    private setupComponents;
    private setupUniforms;
    setShowGreedyDebug(show: boolean): void;
    /**
     * Apply updates from `updates[from]` on, in order, until `limit` of them
     * are applied or the slice's time is spent. Returns the position it
     * stopped at: everything before it is applied and analysed for light.
     */
    private processLightUpdates;
    /** The share of a drain slice its voxel writes may take; the light
     * analysis of what they wrote takes the rest. */
    private static readonly UPDATE_SLICE_WRITE_SHARE;
    /** The share of a frame a drain slice still gets when the frame has no
     * room left for it. */
    private static readonly UPDATE_SLICE_LEAST_SHARE;
    private readonly sliceTrackedSectionsScratch;
    /**
     * What one slice of the voxel update drain may spend, in ms.
     *
     * At most `maxLightsUpdateTime`, and no more than still fits in the frame
     * being drawn (`frameRoomMs`): the slice runs after the host's own frame
     * work, so on a frame that began late or ran long it shrinks and the
     * display's refresh is held while a backlog (a crater opening, a flood)
     * drains over more frames. A fixed slice on top of every frame is what
     * turned a mass edit into a run of missed refreshes.
     *
     * With no room at all a slice still gets a tenth of the pace frames are
     * coming at, so the backlog always moves: little on a page that holds its
     * refresh, the whole old allowance on one too slow to hold it anyway.
     */
    private updateSliceMs;
    /**
     * Drain `blockUpdatesQueue` one budgeted slice per frame. The first slice
     * runs synchronously so an optimistic local edit shows up on the frame it
     * was made; pass `deferFirstSlice` when the current frame has already
     * spent its update budget.
     */
    private processClientUpdates;
    private lastStuckMeshSweepMs;
    /**
     * The mesh pipeline's leak watchdog, run from the per-frame update on a
     * coarse cadence. Single-flight dispatch means one unsettled job silently
     * blocks its chunk level from ever re-meshing again; every past instance
     * (shed worker queues, dispatch paths missing their release) presented as
     * walkable-but-invisible chunks hours into a long session, invisible in
     * any fresh-client repro. Expiry turns whichever leak path still exists
     * into a logged self-heal instead of a permanent hole.
     */
    private sweepStuckMeshJobs;
    /**
     * Start every dirty section the mesh workers can take now, nearest the
     * camera first; each job settles on its own (`settleMeshJob`) and frees its
     * worker for the next section at once. It used to start a batch, wait for
     * the slowest job in it and then two frames: a flight dirtied sections
     * faster than that, and they waited seconds to be dispatched while the
     * workers sat idle. Air sections finish here without a worker, so a
     * window of about a frame starts at most `maxMeshesPerUpdate`; the rest
     * goes to the next frame.
     */
    private processDirtyChunks;
    /** Whether light the mesher has not seen yet is queued or being computed. */
    private isLightWorkPending;
    /**
     * Whether a dirty column's sections should be meshed now: not while a
     * neighbouring chunk is on its way (asked for, arriving, or loaded and
     * still lighting) and has been for under `MESH_NEIGHBOUR_WAIT_MS`. A section meshed
     * without a neighbour is meshed again when it lands; during a flight that
     * was two dispatches in five, and the second one was the one that showed.
     * A neighbour nobody asked for (past the load radius) or one that is late
     * holds nothing back.
     */
    private isSectionMeshable;
    /**
     * One mesh job's end: urgent results (player edits) and the join flow's
     * apply at once, steady-state results queue for the budgeted drain. A job
     * that produced nothing (its chunk mid-load or gone) releases its
     * generation and retries on the next frame's pass; one that did frees its
     * worker for the next nearest section now.
     */
    private settleMeshJob;
    /** The next frame's dispatch pass, once however often it is asked for. */
    private scheduleDirtyChunkProcessing;
    private scheduleMeshResultDrain;
    /**
     * Apply queued mesh results under the per-frame time budget. At least one
     * result lands per frame — an oversized single apply cannot be refused —
     * and the budget is checked after each unit, mirroring the budgeted-drain
     * contract. Leftovers reschedule for the next frame.
     */
    private drainPendingMeshResults;
    private flushAccumulatedLightOps;
    private scheduleLightJobs;
    private processNextLightBatch;
    /**
     * Hand pending light jobs to workers, but only as many as can start right
     * now and fit the snapshot budget. Dispatch copies every chunk a group's
     * light can reach, so dispatching a whole batch at once used to park the
     * batch's worth of multi-megabyte copies in the pool queue — the same
     * unbounded allocation that mesh dispatch already guards against.
     */
    private dispatchPendingLightJobs;
    /** Each chunk of a group's snapshot that is loaded and within light reach. */
    private forEachLightSnapshotChunk;
    /** What copying a group's snapshot costs, whichever side makes the copy. */
    private lightSnapshotBytes;
    private executeLightJobGroup;
    private handleLightJobResult;
    /**
     * A light job that hit the worker's node budget (see `light-worker.ts`)
     * reports the unvisited tail of its BFS in `pendingFloods` /
     * `pendingRemovals` instead of dropping it. This resubmits that tail as a
     * follow-up job on the same bounding box, so a pathological region (a
     * long open sunlight shaft under a floating island, say) ends up fully
     * lit over a few jobs instead of shipping with a permanently partial
     * light.
     *
     * The follow-up job's worker will re-serialize this chunk's CURRENT light
     * data from the live world, so this job's own contribution is merged into
     * the live chunks right now — not deferred to `applyBatchResults` at
     * batch end — otherwise the follow-up would start from data that does not
     * yet know about this job's partial progress and could overwrite it.
     */
    private scheduleLightJobContinuationIfNeeded;
    private applyBatchResults;
    private waitForLightJobsComplete;
    private executeLightOperationsSync;
    private executeLightOperationsSyncAll;
    /**
     * Scaffold the server updates onto the network, including chunk requests and block updates.
     */
    private emitServerUpdates;
    private encodeBlockUpdateToRaw;
    private pushBulkUpdatePacket;
    /**
     * The sections already marked for a remesh by the drain slice now
     * running, or null outside one. A crater's writes land thousands to a
     * section, and no mesh job starts inside a slice, so one mark a section
     * a slice says everything the rest would.
     */
    private sliceTrackedSections;
    private trackChunkAt;
    /** Sections a slice remembers marking; past this it marks without
     * remembering. */
    private static readonly SLICE_TRACKED_SECTIONS;
    private trackSections;
    private trackSection;
    private markChunkForRemesh;
    private markChunkForRemeshLevels;
    private markChunkAndNeighborsForMeshing;
    /**
     * Whether every section of a ready chunk above its detail floor has some
     * mesh on screen. A chunk that has not arrived is not drawn but is not
     * missing either: nothing borders it with a mesh that assumed it.
     */
    private isChunkDrawn;
    private hasUndrawnNeighbor;
    /**
     * Hands the held re-meshes around (cx, cz) back to the budgeted apply
     * queue, where each one either swaps in or, while another neighbour is
     * still undrawn, goes back on hold.
     */
    private releaseBorderSwaps;
    /**
     * Hides the chunk subtrees the camera cannot see, so the renderer's matrix
     * and culling passes stop at one node per chunk instead of descending into
     * every mesh of every chunk in the loaded disc.
     *
     * Chunks inside {@link WorldClientOptions.chunkCullShadowSafeDistance} are
     * left alone whichever way the camera points: they are still inside the shadow
     * cascades, and hiding a shadow caster is visible from the front even when
     * the caster is not.
     */
    private isPlantVoxel;
    /**
     * Shows or hides a chunk's plant meshes for its current distance band. Cached
     * per chunk because the answer only changes when a chunk crosses the boundary
     * — walking the children of every loaded chunk every frame would cost more
     * than the draw calls it saves.
     */
    private updateChunkPlantDetail;
    /**
     * Shows or hides a chunk's tuft meshes ({@link Block.tufts}) for whether
     * tufts are on ({@link setTuftsShown}) and, with a
     * {@link WorldClientOptions.tuftDetailDistance}, the chunk's distance band.
     * Cached per chunk as the plants' answer is.
     */
    private updateChunkTuftDetail;
    /**
     * Draws or hides every chunk's tufts ({@link Block.tufts}) from the next
     * frame, without a remesh: a canopy without them is its plain cubes.
     */
    setTuftsShown(shown: boolean): void;
    /**
     * Whether an arena slot draws: its level passed the chunk's visibility
     * walk (`mask`, null before the first), and a plant is inside the plant
     * radius and a tuft inside the tuft radius as well.
     */
    private isArenaSectionShown;
    /**
     * Writes one section-visibility answer onto a chunk's meshes and arena
     * slots, skipping chunks whose answer has not changed since the last walk.
     */
    private applySectionVisibility;
    /**
     * Whether the camera's near plane touches an opaque voxel, by the
     * mesher's connectivity meaning of opaque (a camera inside leaves or glass
     * still counts as in the open).
     */
    private isNearPlaneInOpaqueVoxel;
    private isOpaqueVoxelAt;
    private updateChunkVisibility;
    /**
     * The world Y a chunk should mesh up from right now. Chunks near the player
     * always mesh from the ground; distant ones start at the cull line.
     *
     * An altitude rather than a level index because the mesher takes an arbitrary
     * Y range: the cut can land wherever the cloud deck covers, instead of the
     * world having to be re-cut into sub-chunks fine enough to have a boundary
     * near it.
     */
    private detailFloorYFor;
    /**
     * Whether terrain hidden by the cull would in fact be out of sight.
     *
     * Only from above the cut, where the deck that motivated it lies in between.
     * Drop below and there is nothing left covering the seam: distant mountains
     * read as sliced off in mid-air with their trees hanging over open sky. The
     * scheme switches itself off there rather than show that, and the terrain it
     * skipped is queued back in by {@link refineNearbyChunkDetail}.
     */
    private isDistantCullHidden;
    /**
     * Decides whether the cull may be in effect at the player's current altitude.
     *
     * Deliberately lopsided. Dropping below the line switches it off at once,
     * because the moment the deck is no longer overhead the seam is in plain
     * sight; climbing back only switches it on once clear of the line by
     * {@link WorldClientOptions.distantDetailCullHysteresis}. Without that gap a
     * player resting at the cull altitude flips the state every frame, and since
     * a chunk's floor only ever ratchets downward, each flip permanently refines
     * more of the disc until the range this buys has quietly drained away.
     */
    private updateDistantCullState;
    /**
     * Records how far up a chunk is meshed, keeping {@link culledChunks} in step
     * so the two can never disagree about which chunks still owe geometry.
     */
    private setDetailFloor;
    /**
     * Queues the terrain that was culled away while a chunk was distant, now that
     * the player has come close enough to need it. Spread over frames and ordered
     * nearest-first: the whole point of culling is a bigger radius, and a bigger
     * radius means far more chunks can cross the near boundary at once.
     */
    private refineNearbyChunkDetail;
    /**
     * Texture and material work needs the block registry and its materials,
     * which {@link preloadRegistry} can put in place before the INIT.
     */
    private checkIsRegistryLoaded;
    /**
     * A sanity check to make sure that an action is not being performed after
     * the world has been isInitialized.
     */
    private checkIsInitialized;
}
//# sourceMappingURL=index.d.ts.map