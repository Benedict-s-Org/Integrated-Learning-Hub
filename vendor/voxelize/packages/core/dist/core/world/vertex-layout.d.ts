/**
 * WebGPU vertex strides are whole 4-byte words, so an attribute of three
 * one-byte components (a quantized normal, a biome tint) needs a fourth.
 * three pads such an attribute itself, but it re-pads it on every upload
 * with a per-vertex loop that makes a view per vertex: a merged section
 * updated in play allocated ~150 MB/s and stalled frames on the collector.
 * Chunk geometry carries these attributes four-wide from the start (the
 * shaders read three; the fourth is dropped).
 */
export declare const BYTE_VECTOR_STRIDE = 4;
/** `source`'s three-component vectors, four-wide (the fourth zero). */
export declare function padByteVectors<T extends Int8Array | Uint8Array>(source: T): T;
/**
 * Quantized positions are 16-bit (vertex-quantization.ts), and WebGPU has no
 * three-wide 16-bit vertex format: three widened every such attribute to 32
 * bits on its first upload, a fresh array per mesh that also replaced the
 * geometry's own, so a chunk's positions took twice the memory and the
 * region arenas adopted the widened type for every page. They are carried
 * four-wide (uint16x4) instead, the fourth lane holding the vertex's sway:
 * its profile (`World.swayProfileTable`, 0 for none) in the low bits and
 * where its wind is sampled in the high ones ({@link swayLane}). A shared
 * cutout needs no attribute of its own for it, and every quantized chunk
 * geometry shares one vertex layout.
 */
export declare const POSITION_STRIDE = 4;
/** The low bits of the sway lane: the profile's index. */
export declare const SWAY_PROFILE_BITS = 12;
export declare const SWAY_PROFILE_MASK: number;
/** Where each axis' anchor code sits in the sway lane. */
export declare const SWAY_ANCHOR_X_SHIFT = 12;
export declare const SWAY_ANCHOR_Z_SHIFT: number;
export declare const SWAY_ANCHOR_MASK = 3;
/**
 * Where a vertex samples the wind along one horizontal axis. The wind is
 * noise read at a point, and read at each vertex's own place it gave the
 * corners of one plant unrelated pushes: a crossed plant's two sheets leant
 * apart, each sheet stretched, and the stem they share drew double. A plant
 * that stands alone in its cell ({@link swaysAsOne}) reads it at the middle
 * of the cell its quad is centred in instead, the one point every vertex of
 * the plant agrees on. A vertex can lie outside that cell (a sheet wider
 * than a block), so the code says which way the cell is from the vertex's
 * own. Zero keeps the vertex's own position: a lane nobody anchored sways
 * as it always did.
 */
export declare const SWAY_ANCHOR: {
    /** At the vertex itself. */
    readonly vertex: 0;
    /** At the middle of the cell the vertex is in. */
    readonly here: 1;
    /** At the middle of the next cell up the axis. */
    readonly next: 2;
    /** At the middle of the next cell down the axis. */
    readonly previous: 3;
};
/** A sway lane value: `profile` with an anchor `stepX`, `stepZ` cells off. */
export declare function swayLane(profile: number, stepX: number, stepZ: number): number;
/**
 * Where a vertex at `position` (in blocks, along the axis whose code sits
 * at `shift`) samples the wind, by its sway `lane`. The chunk vertex shader
 * does the same on the GPU (`swayAxis` in shading/chunk-vertex.ts); change
 * neither alone.
 */
export declare function swaySampleCoordinate(position: number, lane: number, shift: number): number;
/**
 * `source`'s three-wide positions, four-wide with the sway lane fourth:
 * `swayProfile`, and with `anchorUnits` (the position units per block of a
 * block that {@link swaysAsOne}) each quad's anchor, the cell its four
 * corners are centred in. Quads are four vertices in a row, as the mesher
 * lays every face; geometry that is not whole quads is left unanchored.
 */
export declare function packQuantizedPositions<T extends Uint16Array>(source: ArrayLike<number>, swayProfile?: number, out?: T, anchorUnits?: number): T;
/**
 * Whether a block sways as one thing: every vertex of it in a cell moved by
 * the same wind ({@link SWAY_ANCHOR}). True of anything that stands alone in
 * its cell (a crossed plant, a crop, a stem with its sprays). False of a
 * block with a face on one of its cell's four side planes: it tiles with
 * its neighbours (a canopy of leaf cubes), and the seam between two of them
 * holds only while a corner they share is moved by its own position.
 */
export declare function swaysAsOne(faces: readonly {
    corners: readonly {
        pos: readonly number[];
    }[];
}[]): boolean;
/**
 * How far below its cell's floor a block is rooted, in blocks: the floor of
 * its hitbox when that is sunk, else zero. A plant growing on a block lower
 * than its cell (a sunk garden bed) carries its geometry down to that
 * block's top, so a sway measured from the cell floor finds its root and its
 * tip on the same fraction of a cell and slides the whole plant. Mirrors
 * `stack_root_y` in the mesher's faces.rs, which steps a stack's vertices
 * from the same height; change neither side alone.
 */
export declare function swayRootY(aabbs: readonly {
    minY: number;
}[]): number;
//# sourceMappingURL=vertex-layout.d.ts.map