import { BatchedMesh, BufferGeometry, Object3D } from "three/webgpu";
import { ChunkMaterial } from "./chunk-materials";
import { ChunkRegionArenasOptions } from "./world-options";
/**
 * Gives a section's geometry its bounds from one pass over its position
 * array. A batch copies a geometry's own bounds into its slot; without
 * them it takes them from the slot's vertices through the index, twice
 * (box, then sphere) and through three's attribute accessors: ~0.3 ms a
 * section, twice a frame while flying into new land. The sphere is the
 * box's, a little larger than the tightest, which culls and sorts alike.
 */
export declare function setSectionBounds(geometry: BufferGeometry): void;
/**
 * Region buffer arenas for batched chunk buckets, adapted from Sodium's
 * region-arena renderer. Every section of the bucket inside an NxN block of
 * chunk columns lives as one slot of the region's pages, so a region draws
 * as one multi-draw call per page per pass instead of one draw per
 * (section x bucket) mesh, and a remesh rewrites a slot in place
 * (`setGeometryAt`) instead of disposing and recreating GPU buffers.
 *
 * A region is pages of `pageVertexCapacity` vertices that never grow: a
 * region that fills opens another page. Growing one buffer instead meant
 * rebuilding and re-uploading the whole region in one frame, tens of
 * megabytes once a forest region passed a million vertices, which landed
 * as a hitch every time a region crossed a threshold. Opening a page
 * uploads one page, and a page that ran out of room between freed slots
 * is compacted (`optimize`), which also moves one page at most.
 *
 * `BatchedMesh` culls and sorts per instance against whichever camera renders
 * it, so sections keep per-section frustum culling in the main pass while the
 * CSM depth passes — which render with the light's camera — still see every
 * caster they need. That per-pass behavior is what the whole-object
 * `chunkCullShadowSafeDistance` bypass exists to approximate for regular
 * meshes; arena sections need no such bypass.
 */
export declare class ChunkRegionArenas {
    private options;
    private maxSectionsPerRegion;
    private getMaterial;
    private parent;
    private positionUnitsPerBlock;
    /**
     * Told of each page mesh as it joins the scene (`true`) and before it
     * leaves (`false`), for a host that registers the meshes it draws (the
     * shadow casters it hides, the see-through surfaces it plans).
     */
    private onRegionMesh?;
    private regions;
    private sections;
    constructor(options: ChunkRegionArenasOptions, maxSectionsPerRegion: number, getMaterial: () => ChunkMaterial, parent: Object3D, positionUnitsPerBlock: number, 
    /**
     * Told of each page mesh as it joins the scene (`true`) and before it
     * leaves (`false`), for a host that registers the meshes it draws (the
     * shadow casters it hides, the see-through surfaces it plans).
     */
    onRegionMesh?: (mesh: BatchedMesh, isAdded: boolean) => void);
    setSectionGeometry(cx: number, cz: number, level: number, geometry: BufferGeometry, x: number, y: number, z: number): void;
    setSectionVisible(cx: number, cz: number, level: number, isVisible: boolean): void;
    /**
     * How much of a section shows through its own fog color, 0 (pure fog
     * tint) to 1 (drawn as itself). Rides the slot's batching color, so a
     * remesh that rewrites the slot in place keeps the value; a slot
     * allocated fresh starts at 1.
     */
    setSectionReveal(cx: number, cz: number, level: number, reveal: number): boolean;
    clearSection(cx: number, cz: number, level: number): void;
    clearChunk(cx: number, cz: number): void;
    dispose(): void;
    get stats(): {
        regions: number;
        pages: number;
        sections: number;
    };
    /**
     * Quantized sections store positions as biased fixed-point counts; the
     * instance matrix carries the mapping back to block space so every camera
     * that renders the arena — main pass or the CSM depth passes with their
     * scene-wide override material — sees correct world positions.
     */
    private sectionTransform;
    /**
     * The page meshes of every region holding a chunk column in
     * `minCx..maxCx` x `minCz..maxCz`, pushed onto `out`: what a depth pass
     * confined to that area (a local light's shadow faces) draws of this
     * bucket. Each page culls its own sections against the pass's camera.
     */
    collectPagesIn(minCx: number, maxCx: number, minCz: number, maxCz: number, out: Object3D[]): void;
    private regionKeyFor;
    /**
     * A page of `region` with room for a slot of this size: the first with
     * room at its end, else the first whose freed slots add up to it once
     * compacted, else a new page (as large as the slot when the slot is
     * larger than a page).
     */
    private pageWithRoom;
    /** Frees a slot's space in its page; a page left empty is dropped. */
    private releaseSlot;
    private disposePage;
}
//# sourceMappingURL=chunk-region-arenas.d.ts.map