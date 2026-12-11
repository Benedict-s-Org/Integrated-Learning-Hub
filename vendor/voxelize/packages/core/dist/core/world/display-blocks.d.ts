import type { Coords3 } from "../../types";
import type { Block } from "./block";
import { type BlockOverride } from "./block-overrides";
import type { ProcessedUpdate, VoxelLightVolume } from "./lighting";
/**
 * Display overrides (`World.setDisplayBlockOverrides`): changes the client
 * draws over the server's blocks (ice you can see into, stained glass that
 * colours the torchlight through it) while the server keeps its own blocks,
 * and with them the light every gameplay system reads. The client's copy
 * of the registry takes them after the world's overrides, so its mesh and
 * light workers mesh and light the drawn blocks; a chunk still arrives lit
 * the server's way, so each of its drawn blocks is relit on arrival as if
 * it had just turned from the server's block into the drawn one
 * (`displayRelightUpdates`). From then on the client's own relight of every
 * edit, its own and the server's alike, keeps that light.
 */
/** What a registry's display overrides changed. */
export type DisplayBlocks = {
    /** Each changed block as the server has it, by id. */
    serverBlocks: Map<number, Block>;
    /** 1 at each changed id (indexed by the voxel's id bits). */
    ids: Uint8Array;
    /** Names the registry does not hold, left out. */
    unknown: string[];
};
/**
 * Applies `overrides` over a registry already holding the world's own
 * overrides, remembering the blocks they replace.
 */
export declare function applyDisplayBlockOverrides(registry: {
    blocksByName: Map<string, Block>;
    blocksById: Map<number, Block>;
}, overrides: readonly BlockOverride[]): DisplayBlocks;
/**
 * Every voxel of a chunk's voxel data (`RawChunk.voxels`, laid out
 * [size][maxHeight][size]) whose block a display override changed, in world
 * coordinates.
 */
export declare function findDisplayVoxels(voxels: ArrayLike<number>, size: number, maxHeight: number, min: Coords3, ids: Uint8Array): Coords3[];
/** Whether a block's drawn copy lets less torchlight through than the
 * server's: a filter added or deepened, more attenuation, opaque. */
export declare function dimsTorchlight(server: Block, drawn: Block): boolean;
/**
 * Torchlight to take away where a chunk that just arrived meets a block
 * already relit for its drawn copy (in a loaded neighbour) that lets less
 * through than the server's (`dimsTorchlight`): the chunk brings the
 * server's light, which came through the server's block and is brighter
 * than the drawn block now passes, so a removal from the block itself
 * never reaches it (a removal only takes light dimmer than where it
 * starts). Every voxel on the chunk's rim within the light's reach of the
 * block, with light in a colour, is a removal of that colour; the flood
 * that follows lights them again through the drawn block. `chunkMin` and
 * `chunkMax` are the chunk's first and last voxels (inclusive).
 */
export declare function displayRimRemovals(volume: VoxelLightVolume, voxel: Coords3, chunkMin: Coords3, chunkMax: Coords3, reach: number): {
    red: Coords3[];
    green: Coords3[];
    blue: Coords3[];
};
/**
 * The light updates that turn the server's light round `voxels` into the
 * drawn blocks' light: each voxel as if its block had just turned from the
 * server's (`serverBlocks`) into the one the volume holds now, so the
 * client's light analysis floods sunlight into see-through ice and takes a
 * stained pane's filter off the torchlight passing it. A voxel no longer
 * holding a changed block is left out.
 */
export declare function displayRelightUpdates(volume: VoxelLightVolume, voxels: readonly Coords3[], serverBlocks: ReadonlyMap<number, Block>): ProcessedUpdate[];
//# sourceMappingURL=display-blocks.d.ts.map