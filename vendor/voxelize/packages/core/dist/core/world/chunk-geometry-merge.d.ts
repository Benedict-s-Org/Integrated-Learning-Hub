import type { GeometryProtocol } from "@voxelize/protocol";
import { BufferGeometry } from "three/webgpu";
type TypedArray = Float32Array | Uint16Array | Uint32Array | Int32Array | Int8Array | Uint8Array;
type TypedArrayConstructor<T extends TypedArray> = {
    new (length: number): T;
    readonly BYTES_PER_ELEMENT: number;
};
/** Where a merge writes: arrays of exactly the length asked for. */
export type MergeStorage = <T extends TypedArray>(name: string, kind: TypedArrayConstructor<T>, length: number) => T;
/** Fresh arrays, owned by the geometry built on them (a mesh keeps them). */
export declare const ownMergeStorage: MergeStorage;
/**
 * Scratch arrays reused by every merge, for a geometry that is copied
 * somewhere else at once (a region arena slot) and never kept: each
 * attribute's array grows to the largest merge seen and the merge gets a
 * view of the length it asked for, so merging allocates no buffers.
 */
export declare class ScratchMergeStorage {
    /**
     * By name and array kind: buckets merge different kinds under one name
     * (float positions for fluids, quantized ones for the rest). Keyed by
     * name alone, each switch of kind grew the array half again over the
     * other kind's length: a few thousand alternations held gigabytes.
     */
    private arrays;
    readonly take: MergeStorage;
}
/** What the merged geometry carries beyond the protocol's own arrays. */
export type ChunkMergeExtras = {
    /** A chunk's biome colour corners: present, every vertex gets `biomeTint`. */
    biomeCorners?: Uint8Array;
    /** Its water look corners: a fluid vertex's `biomeTint` is read from them. */
    waterCorners?: Uint8Array;
    chunkSize: number;
    /** Position units per block and bias of quantized positions. */
    positionUnits: number;
    positionBias: number;
    /** Sway profile per voxel id, for buckets whose material sways. */
    swayProfileOf?: (voxel: number) => number;
    /** Whether a voxel id's quads carry a sway anchor (vertex-layout.ts). */
    isSwayAnchored?: (voxel: number) => boolean;
};
/**
 * One section's geometries of one material bucket as a single indexed
 * geometry, the layout `makeChunkBufferGeometry` gives one of them:
 * position, uv, light, lightTwist, normal, biomeTint when the chunk has
 * colour corners (a quantized position carries its sway lane fourth: the
 * profile when the bucket sways, the anchor of a block that sways as one),
 * and an index offset
 * per part. Every array is sized once from the parts and written in place,
 * where a general merge collects plain arrays and copies them again.
 * Returns null for parts whose arrays disagree in type (one quantized, one
 * not), which no one geometry can hold.
 */
export declare function mergeSectionGeometries(parts: readonly GeometryProtocol[], extras: ChunkMergeExtras, storage: MergeStorage): BufferGeometry | null;
export {};
//# sourceMappingURL=chunk-geometry-merge.d.ts.map