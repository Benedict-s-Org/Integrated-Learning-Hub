import { BufferGeometry } from "three/webgpu";
/**
 * A one-triangle geometry with the attributes a chunk mesh carries, in the
 * formats the meshes carry them (`World.makeChunkBufferGeometry`): what a
 * warmup draws a chunk material with. A pipeline is keyed by its vertex
 * layout as much as by its material, so a stand-in with other attributes or
 * other formats would build a pipeline no chunk ever draws with.
 */
export declare function makeChunkStandInGeometry(options: {
    /**
     * Fixed-point positions (four-wide, the sway profile fourth) and
     * normalized uvs/normals: the shipped meshes.
     */
    isQuantized: boolean;
    /** The climate tint (every chunk with biome data). */
    hasBiomeTint?: boolean;
}): BufferGeometry;
//# sourceMappingURL=chunk-stand-in.d.ts.map