/**
 * The far layer's tile meshes in a few BatchedMeshes (pages), each drawn
 * with one multi-draw call instead of one call per tile: at the full reach
 * that was about two hundred draws, and their per-draw CPU cost was nearly
 * all the layer cost.
 *
 * Pages rather than one batch because of what an upload costs on a Mac.
 * ANGLE's Metal backend (every browser there) answers a `bufferSubData`
 * into a buffer the GPU still draws from by allocating a new buffer of the
 * whole size and copying all of the old one into it. The layer is drawn
 * every frame and takes tiles all through a flight, so one batch of every
 * resident tile (hundreds of megabytes at the game's finest step, crowns
 * above all) copied itself whole for each tile and backed the GPU up: a
 * pan in the world viewer ran at 15 fps. A tile landing now copies only its
 * page, `FAR_PAGE_VERTICES` vertices.
 *
 * In a page a tile takes a slot of the smallest power-of-two vertex count
 * that holds it, or a free one up to `REUSE_SLACK` times that, and only its
 * own vertices are drawn. A slot a dropped tile leaves is reused in place;
 * nothing is ever compacted. Each tile's fade rides in the instance colour
 * (red its opacity, green 1 while drawn), which the far shader reads by
 * draw id.
 */
import { BatchedMesh, Group, Material } from "three/webgpu";
import { type FarMeshData } from "./far-terrain-mesh";
/** One tile mesh's place in the batch. */
export type FarBatchSlot = {
    /** The page the slot is in. */
    readonly page: BatchedMesh;
    readonly geometryId: number;
    readonly instanceId: number;
    /** Vertices the slot holds. */
    readonly capacity: number;
    /** Debug name, `far-terrain-<tile id>` or `far-terrain-sky-<tile id>`. */
    name: string;
    /** Vertices the tile draws, three a triangle. */
    vertexCount: number;
    visible: boolean;
    opacity: number;
    isDrawn: boolean;
};
/**
 * Vertices a page holds, about 5 MB at 20 bytes a vertex: what one tile
 * landing copies on a Mac. A tile larger than that gets a page of its own.
 */
export declare const FAR_PAGE_VERTICES: number;
export declare class FarBatch {
    readonly material: Material;
    private readonly pageVertices;
    /** Every page, as one object for the far layer to add to its scene. */
    readonly root: Group<import("three").Object3DEventMap>;
    private pageList;
    /** Slots no tile holds, by capacity. */
    private free;
    /** Padded attribute arrays per capacity, reused for every copy in. */
    private scratch;
    private slotCount;
    constructor(material: Material, pageVertices?: number);
    /** Slots made so far, held or free. */
    get slots(): number;
    /** The pages, one draw call each. */
    get pages(): readonly BatchedMesh[];
    /**
     * Put a tile mesh into a free slot that holds it, or a new one, at
     * `(originX, 0, originZ)`. It starts hidden: `setFade` shows it.
     */
    add(data: FarMeshData, originX: number, originZ: number, span: number, name: string): FarBatchSlot;
    /** Hide a slot and give it back for the next tile it holds. */
    remove(slot: FarBatchSlot): void;
    /**
     * A slot's opacity and whether it is the tile being dissolved in (the
     * shader's `uFarFade`, per instance); hidden at opacity 0. Writes only
     * on a change, since each write re-uploads the page's instance colours.
     */
    setFade(slot: FarBatchSlot, opacity: number, isDrawn: boolean): void;
    dispose(): void;
    /** The smallest free slot that holds `vertices`, within REUSE_SLACK. */
    private takeFree;
    /** A page with room for a slot of `capacity`, opened when none has. */
    private pageWithRoom;
    /**
     * The tile's data padded to the slot, so BatchedMesh copies each
     * attribute with one `set` and has no tail to clear by hand; bounds
     * from the tile's own extent, so none are computed from the vertices.
     */
    private fill;
}
//# sourceMappingURL=far-terrain-batch.d.ts.map