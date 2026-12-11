import { ChunkProtocol } from "@voxelize/protocol";
import { Group, Mesh } from "three/webgpu";
import { Coords2 } from "../../types";
import { RawChunk, RawChunkOptions } from "./raw-chunk";
/**
 * Let a chunk mesh go for good: its geometry freed, it taken out of the
 * scene, and the renderer told the mesh itself is gone.
 *
 * three's WebGPU renderer keeps a render object (bindings, pipeline state,
 * node uniforms, a listener on the material) for every mesh it has drawn,
 * in a set it only empties when the mesh, its material or its lights fire
 * `dispose`. Disposing the geometry alone leaves the render object, and
 * through it the mesh and its geometry, alive for as long as the page.
 * Chunk materials are the world's shared block materials and must not be
 * disposed (see {@link Chunk.dispose}), so the mesh's own `dispose` event is
 * what frees it. Without it every chunk mesh ever built stayed in memory:
 * walking leaked about 10 MB a minute, a long teleport tour 75 MB a lap.
 */
export declare function releaseChunkMesh(mesh: Mesh): void;
/**
 * A container whose contents never move once they are in it. It skips the
 * per-frame world-matrix walk of its own subtree, and only walks it when
 * something has been added — which is what {@link StaticGroup.updateMatrixWorld}
 * with `force` means here.
 *
 * A chunk holds one of these because a loaded disc is thousands of meshes at
 * fixed positions, and three.js has no way to say "this branch is settled": the
 * renderer walks every node of the scene every frame regardless.
 */
export declare class StaticGroup extends Group {
    private needsMatrixUpdate;
    /** Re-arms the subtree walk after geometry is added or repositioned. */
    markMatrixDirty(): void;
    updateMatrixWorld(force?: boolean): void;
}
export declare class Chunk extends RawChunk {
    biomeTints: Uint8Array | undefined;
    /**
     * The regional water look at the chunk's four corners, x-fast RGBA: the
     * colour premultiplied by the amount in the alpha byte. Undefined where
     * the server sent none (plain water).
     */
    waterTints: Uint8Array | undefined;
    meshes: Map<number, Mesh<import("three").BufferGeometry<import("three").NormalBufferAttributes, import("three").BufferGeometryEventMap>, import("three").Material<import("three").MaterialEventMap> | import("three").Material<import("three").MaterialEventMap>[], import("three").Object3DEventMap>[]>;
    added: boolean;
    isDirty: boolean;
    group: StaticGroup;
    /**
     * Whether this chunk's plant meshes are currently shown, or `null` when the
     * question has not been asked since its meshes last changed. Lets the
     * per-frame distance check skip chunks whose band has not moved.
     */
    plantsShown: boolean | null;
    /**
     * Whether this chunk's tuft meshes ({@link Block.tufts}) are shown, or
     * `null` when it must be asked again, as {@link plantsShown} is.
     */
    tuftsShown: boolean | null;
    /**
     * Bit-per-level mask of which sections the occlusion walk last left
     * visible, or `null` when it must be reapplied (fresh meshes default to
     * visible). Lets the per-frame walk skip rewriting mesh visibility for
     * chunks whose answer has not changed.
     */
    sectionVisibleMask: number | null;
    constructor(id: string, coords: Coords2, options: RawChunkOptions);
    /** See {@link RawChunk.setData}: adopts a new server id for the same coordinates. */
    setData(data: ChunkProtocol): boolean;
    dispose(): void;
}
//# sourceMappingURL=chunk.d.ts.map