import { BufferAttribute } from "three/webgpu";
/** Stack-count code that marks a colour-table face under the sign bit
 * (mirrors `PIGMENT_CODE` in the mesher's vertex_light.rs and in
 * shaders.ts). Such a face keeps its table colour in every climate. */
export declare const PIGMENT_CODE = 15;
/** Bytes of a chunk's land colour corners: four corners of RGB. */
export declare const BIOME_TINT_CORNER_BYTES = 12;
/** Bytes of a chunk's water look corners: four corners of RGBA. */
export declare const WATER_TINT_CORNER_BYTES = 16;
/**
 * A chunk's regional water look at a point of it, x and z in 0..1 across
 * the chunk: the colour the water takes on there (0..1, not premultiplied)
 * and how far it has turned (0 plain water, 1 wholly that colour). Blended
 * between the four corners the way a water vertex is, so the camera and
 * the surface it looks at agree. Null where the chunk has plain water.
 */
export declare function waterLookInChunk(corners: Uint8Array | undefined, x: number, z: number): {
    r: number;
    g: number;
    b: number;
    amount: number;
} | null;
/** A compact, optional world color field. No new voxel or inventory types. */
export declare function biomeTintAttribute(positions: Float32Array | Uint16Array, lights: Uint32Array | Int32Array, corners: Uint8Array | undefined, size: number, positionUnits?: number, positionBias?: number, waterCorners?: Uint8Array): BufferAttribute;
/**
 * The regional colour of each vertex of one geometry, written into `target`
 * from `offset` (a merge writes many geometries into one array). An opted-in
 * land vertex takes the biome colour, three bytes. A fluid vertex takes the
 * chunk's water look, four bytes: the colour premultiplied by the amount in
 * the fourth. Every other vertex, and every colour-table face, is written
 * zero: land keeps its stage palette and water stays the world's plain
 * water.
 */
export declare function writeBiomeTint(target: Uint8Array, offset: number, positions: Float32Array | Uint16Array, lights: Uint32Array | Int32Array, corners: Uint8Array | undefined, size: number, positionUnits?: number, positionBias?: number, waterCorners?: Uint8Array): void;
export type BiomeTintAtOptions = {
    positions: Float32Array | Uint16Array;
    lights: Uint32Array | Int32Array;
    /** World position, in blocks, of a vertex whose position is zero. */
    origin: [number, number, number];
    positionUnits: number;
    positionBias: number;
    chunkSize: number;
    /** The colour corners of the chunk at these coordinates, if it has any. */
    cornersAt: (cx: number, cz: number) => Uint8Array | undefined;
    /** Its water look corners, if it has any. */
    waterCornersAt?: (cx: number, cz: number) => Uint8Array | undefined;
};
/**
 * The same field for geometry that belongs to no one chunk: each vertex
 * takes the corners of the chunk its world position falls in, so a mesh
 * lifted out of the world keeps the colours of the ground it stood on.
 */
export declare function biomeTintAttributeAt({ positions, lights, origin, positionUnits, positionBias, chunkSize, cornersAt, waterCornersAt, }: BiomeTintAtOptions): BufferAttribute;
//# sourceMappingURL=biome-tint.d.ts.map