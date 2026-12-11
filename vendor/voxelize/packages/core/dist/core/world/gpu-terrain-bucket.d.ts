/**
 * One chunk material bucket drawn from the GPU: every section of the
 * bucket in one vertex buffer, culled and packed by a compute pass for each
 * camera that draws it, and drawn with one indirect call.
 *
 * Region-arena pages (`chunk-region-arenas.ts`) cull their sections on the
 * CPU for every pass and draw each visible one with its own call; with a
 * hundred pages a frame across the main view and the sun's cascades that
 * per-draw work was most of a WebGPU frame's render CPU. Here the CPU only
 * writes a section's own vertices when it lands and dispatches one cull per
 * pass; the GPU tests each section's sphere against the pass's frustum and
 * copies the visible sections' indices into the pass's index buffer, whose
 * length the indirect draw reads.
 *
 * WebGPU without `multi-draw-indirect` draws one index range per call, so
 * the visible sections are packed into one range rather than drawn by
 * per-section indirect calls (one JS call each, the cost this removes).
 * Passes reuse one packed buffer: each cull is submitted before the draw it
 * feeds and after the draw before it.
 *
 * The pack is incremental for a view that keeps its camera: a section that
 * turns visible, or is remeshed while visible, is appended to the list; one
 * that turns hidden or is freed has its copy overwritten with degenerate
 * triangles (a hole). Only another camera's list, a grow, a list too full
 * of holes or too long repacks everything. Walking used to repack every
 * visible index whenever one section streamed in or crossed the frustum:
 * most of the frame's GPU time while moving.
 *
 * The vertex stage finds a vertex's section by its `sectionId` attribute and
 * reads the section's origin and reveal from `records`
 * (`GpuTerrainSections`, used by the chunk material).
 */
import { BufferGeometry, type Camera, type ComputeNode, IndirectStorageBufferAttribute, Matrix4, Mesh, type Material, type Renderer } from "three/webgpu";
import type { Vec4Node } from "./shading/types";
/**
 * The vertex room a bucket starts with at `renderRadius`, given the room it
 * takes at a radius of {@link FULL_START_RADIUS} or more: the same share of
 * it as the share of chunks the radius loads. Every page used to start with
 * the full room whatever it would load, which at a radius of 4 was most of a
 * gigabyte of vertex buffers, held twice (the arrays and their GPU copies),
 * for a quarter of the terrain: a phone's tab was killed for it during the
 * load. A page that raises its radius later grows its buckets as any full
 * bucket does.
 */
export declare function startVertexCapacity(fullCapacity: number, renderRadius: number): number;
/** What the chunk material reads a GPU-drawn section by. */
export type GpuTerrainSections = {
    /** Per section: (origin x, y, z, reveal), then (sphere centre, radius). */
    readonly records: {
        element(index: unknown): Vec4Node;
    };
};
/**
 * A compute kernel sized by its own `dispatchSize`: a thread count, or an
 * indirect buffer (three takes either; its types know the first).
 */
type CullKernel = Omit<ComputeNode, "dispatchSize"> & {
    dispatchSize: number | IndirectStorageBufferAttribute | null;
};
export type GpuTerrainBucketOptions = {
    /** Vertices the bucket holds before it grows. */
    vertexCapacity: number;
    /** Sections the bucket holds before it grows. */
    sectionCapacity: number;
    /** Fixed-point counts per block of the positions. */
    positionUnits: number;
    /** Run before each pass's cull (the bucket's material following its base). */
    beforeDraw?: () => void;
    /** The world's buckets, culled together (one dispatch a view). */
    culls?: GpuTerrainCulls;
};
export declare class GpuTerrainBucket {
    private readonly options;
    readonly mesh: Mesh;
    readonly sections: GpuTerrainSections;
    private geometry;
    private attributes;
    private sectionIds;
    private sourceIndex;
    private records;
    /** Per section: see {@link SHOWN_BIT}. */
    private flags;
    private readonly slots;
    private readonly free;
    private nextId;
    private vertexEnd;
    private indexEnd;
    private readonly sectionCount;
    /**
     * The views this bucket is culled for, each with its own packed list: the
     * main one, and (made when one first casts) the shadow views'. Sharing one
     * list, a sun cascade drawn between two frames left the main view to
     * repack every index it shows on each of them.
     */
    private readonly views;
    /**
     * Bumped by every change to what a cull reads (a section placed, shown,
     * hidden or freed, the buffers grown); a reveal moves only the shading.
     */
    private version;
    /** Bumped when the buffers are replaced (a grow): every list repacks. */
    private layout;
    /** The renderer the culls dispatch on, once one has (for compiles ahead). */
    private renderer;
    /**
     * The next size's index buffers and each view's cull over them, made and
     * compiled once the bucket is {@link GROW_AHEAD} full, for the grow that
     * takes them.
     */
    private nextGrowth;
    constructor(material: Material, options: GpuTerrainBucketOptions);
    /** Sections and vertices held, for stats. */
    get stats(): {
        sections: number;
        vertices: number;
        vertexCapacity: number;
    };
    setSectionGeometry(key: string, geometry: BufferGeometry, x: number, y: number, z: number): void;
    /** Whether a section draws (plants beyond their radius, held chunks). */
    setSectionVisible(key: string, isVisible: boolean): void;
    /** How much of a section shows through its fog tint, 0 to 1. */
    setSectionReveal(key: string, reveal: number): boolean;
    clearSection(key: string): void;
    hasSection(key: string): boolean;
    dispose(): void;
    private isDisposed;
    /**
     * Keeps the bucket out of every pass until its cull kernels compile off
     * the frame, for a bucket made in play (a rare block's, met after the
     * load warmup): three builds a compute pipeline synchronously on its
     * first dispatch, so the first frame that drew it built three. Its
     * sections show a few frames later instead. `draws` compiles any pass
     * the host draws the bucket in that nothing else compiles for it (a
     * torch's shadow cells), before it shows too. A failed compile is logged
     * and the bucket shown anyway, to build on first use as before.
     */
    compileBeforeShowing(renderer: Renderer, draws?: () => Promise<unknown>): Promise<void>;
    /**
     * Culls and packs the sections for `camera`'s pass, before its draw (the
     * mesh's own `onBeforeRender`, or a stand-in that shares its geometry):
     * with the world's other buckets when it has {@link GpuTerrainCulls}.
     * The geometry then draws that view's packed list.
     */
    cullFor(renderer: Renderer, camera: Camera): void;
    /**
     * Readies this bucket's cull for a view (`viewProjection`, `camera`'s)
     * and returns its kernels, in order; null when the view's packed list
     * already holds that view of these sections (the main camera draws water
     * depth, the scene and the blended phases from one view), or there is
     * nothing to cull.
     */
    prepareCull(renderer: Renderer, camera: Camera, viewProjection: Matrix4): CullKernel[] | null;
    /**
     * Compiles the cull kernels of the main view and the shadow views' list
     * without dispatching them, for a load warmup: three builds a compute
     * pipeline synchronously on its first dispatch, in a frame.
     */
    compileCulls(renderer: Renderer): Promise<void>;
    /**
     * Makes the next size's index buffers and each view's cull over them,
     * and compiles those culls off the frame. A grow rebuilds every view's
     * cull (its packed list and the indices it reads are new buffers), and
     * three builds a compute pipeline synchronously on its first dispatch:
     * a bucket growing in play (an ocean's water as the player travels)
     * built three in a frame each time. The grow takes these instead.
     */
    private prepareGrowth;
    /**
     * Makes a view's packed list an index buffer before anything binds it as
     * storage, so it can be both: a buffer the cull meets first is made
     * storage and vertex only.
     */
    private makePackedIndexed;
    /** The view `camera` draws: the shadow views' list, or the main one. */
    private viewFor;
    /** The geometry draws `view`'s packed list. */
    private show;
    /** A view's own buffers, sized for the bucket's indices and sections. */
    private makeView;
    /**
     * Triangles the cull draws for `viewProjection`, counted on the CPU: the
     * GPU's own count stays on the GPU (the indirect draw's arguments), and
     * the renderer's tallies cannot see it. For stats; it walks every section.
     */
    countDrawnTriangles(camera: Camera, viewProjection: Matrix4): number;
    /**
     * The cull, in four dispatches; dispatches in one pass see each other's
     * writes in order.
     *
     * `cull`: one thread a section tests its sphere against the view (and
     * whether it is shown and live), records the answer, lists the section
     * when it shows, and lists it as work when its copy in the list must
     * change: it shows without a current copy (none, or one older than its
     * indices by its stamp), or it holds a copy and no longer shows.
     *
     * `decide`: one thread picks the pack. Whole (forced, overflowed, more
     * holes than {@link MAX_HOLE_SHARE} of the list, or the list past
     * {@link MAX_FILL_SHARE} of its room with holes to win back): the list is
     * emptied, its epoch advanced, and the pack runs over the shown sections.
     * Incremental: the pack runs over the work alone. Else no pack.
     *
     * `pack`: one workgroup a listed section. A copy that must go is
     * overwritten with one index repeated (degenerate triangles, a hole); a
     * section that shows without a current copy is appended and the
     * workgroup copies its indices. An append past the room fills what part
     * of it fits with a hole and flags the overflow; the next cull repacks
     * whole. Standing still dispatches nothing; walking, only the sections
     * that changed.
     *
     * `finish`: one thread keeps the drawn length within the list and empties
     * the lists for the next cull.
     */
    private buildCull;
    /** Whether the bucket's attributes are laid out (by a section or {@link adoptLayout}). */
    get hasLayout(): boolean;
    /**
     * Lays the bucket's attributes out as `geometry`'s (a section, another
     * bucket's geometry, or a chunk stand-in), before any section of its own:
     * a bucket with no sections then draws with the pipelines its sections
     * will, so a load warmup can build them (the attributes' formats are a
     * pipeline's vertex layout). Every section the merge makes shares one
     * layout for quantized blocks; a fluid's float positions are another.
     */
    adoptLayout(geometry: BufferGeometry): void;
    /** The bucket's own attributes, shaped as the first section's. */
    private ensureAttributes;
    private allocate;
    private takeAnyFree;
    /**
     * Room for `vertices` and more: the buffers half as large again, on a new
     * geometry (the old one's GPU buffers freed with it).
     *
     * What the bucket holds is carried across on the GPU where it can be
     * (`carryOnGpu`): each new buffer is made empty and the old one copied
     * into it there. The arrays are then only where a section's data waits
     * for its upload, so a new array starts empty too. Without that (no
     * renderer yet, or no buffer made for an attribute) the array is copied
     * and three uploads it whole when it next draws.
     *
     * Copying on the main thread was the frame in flight: a bucket of eight
     * million vertices grew in 15 ms of copies, then 35 to 45 ms of upload on
     * the frame after, each time a traveller's bucket filled.
     */
    private grow;
    /** Hides a slot and keeps its room (and id) for the next section of its size. */
    private release;
}
/**
 * A bucket's sections by chunk and level, with the surface the world feeds
 * its region arenas through, so a bucket can be drawn either way.
 */
/**
 * A world's GPU buckets, culled together: when one is about to draw for a
 * view, every bucket that does not already hold that view is culled in one
 * compute submission. One submission a bucket was ~20 a frame (each its own
 * command encoder and queue submit, ~10 µs of main thread apiece), several
 * of them the same view again. A bucket the pass does not draw is culled
 * too; on the GPU that is a few idle workgroups, and its own pass with that
 * view later finds it done.
 */
export declare class GpuTerrainCulls {
    private readonly buckets;
    /** The buckets culled together. */
    get members(): ReadonlySet<GpuTerrainBucket>;
    private readonly kernels;
    add(bucket: GpuTerrainBucket): void;
    delete(bucket: GpuTerrainBucket): void;
    /** Triangles every bucket draws for `camera` (stats; see the bucket's). */
    countDrawnTriangles(camera: Camera): number;
    /**
     * Culls every drawn bucket for `camera`'s view (and `requester`, drawn or
     * not: a stand-in may draw a hidden bucket's geometry). A bucket a pass
     * hides (fluids and glass from the shadow passes) is culled when it
     * draws, so it never makes a shadow list.
     */
    cullFor(renderer: Renderer, camera: Camera, requester?: GpuTerrainBucket): void;
}
export declare class GpuTerrainArenas {
    readonly bucket: GpuTerrainBucket;
    private readonly onMesh?;
    private readonly levelsOf;
    constructor(bucket: GpuTerrainBucket, onMesh?: (mesh: Mesh, isAdded: boolean) => void, parent?: {
        add(mesh: Mesh): unknown;
    });
    setSectionGeometry(cx: number, cz: number, level: number, geometry: BufferGeometry, x: number, y: number, z: number): void;
    setSectionVisible(cx: number, cz: number, level: number, isVisible: boolean): void;
    setSectionReveal(cx: number, cz: number, level: number, reveal: number): boolean;
    clearSection(cx: number, cz: number, level: number): void;
    clearChunk(cx: number, cz: number): void;
    /** The bucket's one mesh: every pass culls it on the GPU for itself. */
    collectPagesIn(_minCx: number, _maxCx: number, _minCz: number, _maxCz: number, out: {
        push(mesh: Mesh): unknown;
    }): void;
    get stats(): {
        regions: number;
        pages: number;
        sections: number;
    };
    dispose(): void;
}
export {};
//# sourceMappingURL=gpu-terrain-bucket.d.ts.map