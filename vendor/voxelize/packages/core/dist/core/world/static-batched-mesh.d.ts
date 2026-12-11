import { BatchedMesh, BufferGeometry, Camera, Material, Matrix4 } from "three/webgpu";
/**
 * A `BatchedMesh` whose instances rarely move: chunk sections in a region
 * arena, far-terrain tiles in a page. It culls and sorts each pass exactly
 * as three does, but three redoes, for every instance on every pass, work
 * whose answer only changes when an instance moves or is rewritten, and
 * re-uploads the draw list every pass whether it changed or not:
 *
 * - each instance's world bounding sphere is kept until its matrix or its
 *   geometry is set again, instead of being read back from the matrix
 *   texture and transformed each pass;
 * - the indirect texture (draw index to instance) uploads only when the
 *   list in it changed. A still camera draws the same list frame after
 *   frame, and every texture upload is a staged copy.
 *
 * An array camera, a wireframe material or a custom sort take three's own
 * path. The state read here is three 0.187's; a three without it throws at
 * construction rather than drawing a stale list.
 */
export declare class StaticBatchedMesh extends BatchedMesh {
    /** Per instance: bounding sphere centre and radius in the local frame. */
    private spheres;
    /** Per instance: 1 while its sphere must be taken again. */
    private isSphereStale;
    /** Visible instances of the pass being built. */
    private order;
    /**
     * Every active section's sphere in one, in the batch's frame: a pass whose
     * frustum holds it whole draws every visible section untested, and one
     * that misses it draws none. Taken again when a section's sphere is.
     */
    private readonly bounds;
    private isBoundsStale;
    /**
     * Sort keys packing each visible instance's distance with its index (see
     * `sortOrder`), sorted as plain numbers: an array sort with a comparator
     * copies the array on every call.
     */
    private sortKeys;
    /** The indirect texture whose GPU copy matches its array. */
    private uploaded;
    constructor(...args: ConstructorParameters<typeof BatchedMesh>);
    setMatrixAt(instanceId: number, matrix: Matrix4): this;
    setGeometryAt(geometryId: number, geometry: BufferGeometry): number;
    addInstance(geometryId: number): number;
    /** The renderer drawing this pass, for the draw list's own upload. */
    private drawingRenderer;
    /**
     * three's WebGPU path flags the indirect texture for upload here on every
     * culled or sorted pass; `_updateDrawParameters` uploads it only when the
     * list in it changed. Kept for the renderer, which that call is not given.
     */
    onBeforeRender(renderer: unknown): void;
    /**
     * Builds the pass's draw list: three's, from the cached spheres. Called
     * by the batch node once per drawn object per pass, with the camera of
     * that pass (a cascade's for the sun's shadow).
     */
    _updateDrawParameters(camera: Camera, geometry: BufferGeometry, material: Material, drawFormat?: "multiDraw" | "merged"): void;
    /**
     * Sorts `order` nearest first (farthest first when transparent), ties in
     * index order as three's stable sort leaves them. Each key is the
     * distance, offset positive and scaled to the finest step that still
     * fits, times a power of two above every index, plus the index: one
     * exact integer per instance under 2^52, sorted natively in place and
     * read back by its low bits. Distances reach `SORT_RANGE` blocks; with a
     * region's thousand sections the step is about two millionths of a block.
     */
    private sortOrder;
    /** {@link bounds} from the cached sphere of every active section. */
    private takeBounds;
    private markStale;
    /** Grows the per-instance arrays; new instances start stale. */
    private ensureCapacity;
}
//# sourceMappingURL=static-batched-mesh.d.ts.map