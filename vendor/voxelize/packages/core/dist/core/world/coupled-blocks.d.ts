import { Coords3 } from "../../types";
import { Block, BlockRotation, BlockUpdate } from "./block";
/**
 * The slice of a world the coupled-unit expansion reads. Kept to plain
 * queries so the rules can be exercised against a stub, and so they read
 * the same picture the server's intake does: committed voxels, plus what the
 * batch itself is about to write.
 */
export interface CoupledWorldView {
    maxHeight: number;
    getBlockById(id: number): Block | undefined;
    getVoxelAt(vx: number, vy: number, vz: number): number;
    getVoxelRotationAt(vx: number, vy: number, vz: number): BlockRotation;
    getVoxelStageAt(vx: number, vy: number, vz: number): number;
}
/** Local-frame offsets use the geometry transform, without its pivot shift.
 * Reject non-lattice rotations instead of rounding a unit into other cells. */
export declare function rotateCoupledOffset(offset: Coords3, rotation: BlockRotation): Coords3 | null;
/**
 * Whether `block` is a non-anchor part of a coupled unit — a door's top
 * leaf, a tall flower's bloom. Such a block is never placed, picked, or
 * dropped on its own; see {@link resolveCoupledAnchor}.
 */
export declare function isCoupledPart(block: Block | undefined | null): boolean;
/**
 * The anchor of the coupled unit `block` belongs to — the part a player
 * holds, places, and is paid in drops. A block that is not coupled, or is
 * the anchor itself, resolves to itself, so item and pick paths can call
 * this for every block.
 */
export declare function resolveCoupledAnchor(view: Pick<CoupledWorldView, "getBlockById">, block: Block): Block;
/**
 * Expand a batch of block updates so every coupled unit it touches changes
 * whole — the client-side mirror of the server's update intake, so a local
 * prediction lands on exactly the voxels the authoritative echo will.
 *
 * For each update, in order:
 * - a coupled block being written brings its unit along: the anchor
 *   materialises its parts into free voxels (or the write is dropped when
 *   one is occupied) and its rotation and stage flow to the partners; a
 *   non-anchor part written without its anchor is dropped;
 * - a coupled block being replaced by a different id takes its remaining
 *   partners with it.
 *
 * A voxel the batch already writes is never second-guessed: the batch's own
 * word for it wins. The result is idempotent, so callers may expand once to
 * inspect the outcome and hand the expanded list back to `updateVoxels`.
 */
export declare function expandCoupledUpdates(view: CoupledWorldView, updates: BlockUpdate[]): BlockUpdate[];
//# sourceMappingURL=coupled-blocks.d.ts.map