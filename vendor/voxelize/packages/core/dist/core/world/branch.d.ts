import { AABB } from "@voxelize/aabb";
/**
 * Where a branch's axis runs through its voxel. Mirrors `BranchSeat` in
 * crates/mesher/src/mesher/branch.rs: `centre` through the middle (a limb in
 * the air), `floor` along the middle of the voxel's floor, half sunk into
 * what lies below (a surface root, of which only the upper half exists).
 */
export type BranchSeat = "centre" | "floor";
/**
 * What a branch block's voxels are, beyond their joints. Mirrors
 * `BranchKind`: `voxel` is one voxel thick with its radius in its stage,
 * `core` is the core cell of a section wider than one voxel (its radius and
 * cut flag in {@link WideBranchBits}), `fin` a floor-seated fin as thick as
 * its stage says and as tall as its raw bits say.
 */
export type BranchKind = "voxel" | "core" | "fin";
/**
 * Draws a block as a branch: a square-section tube of the radius each voxel
 * holds in its stage, joined to face neighbours of the same key at the
 * thinner of the two radii. Mirrors `BranchShape` in the mesher crate.
 */
export type BranchShape = {
    key: number;
    seat?: BranchSeat;
    kind?: BranchKind;
    texelsPerBlock: number;
    /** The contiguous run of stage bits holding the radius less one. */
    radiusMask: number;
    sideFace: string;
    endFace: string;
};
/** A block that branches of `key` up to `maxRadius` run into. */
export type BranchSocket = {
    key: number;
    maxRadius: number;
};
/** What the branch functions need to know about the blocks around one. */
export type BranchBlockLookup = {
    getRawVoxelAt: (vx: number, vy: number, vz: number) => number;
    getBlockById: (id: number) => {
        branch?: BranchShape | null;
        branchSockets?: BranchSocket[];
        branchShell?: boolean;
    } | null | undefined;
};
/**
 * The state wide branch voxels keep in raw bits 16-23. Mirrors
 * `WideBranchBits` in the mesher crate.
 */
export declare const WideBranchBits: {
    /** A core's radius, or a fin's height, in texels (1-64). */
    size: (raw: number) => number;
    /** Stage bit 0 of a core: its own slice is cut away. */
    isCut: (raw: number) => boolean;
    /** A shell's offset to its core, `[dx, dz]`, each -8..7. */
    shellOffset: (raw: number) => [number, number];
};
/**
 * A branch section wider than one voxel: one square tube reaching `radius`
 * texels each way from the axis through its core cell's centre, cut into
 * the cells it covers. Mirrors `WideBranchSection` in the mesher crate.
 */
export declare const WideBranchSection: {
    /** Cells the section reaches on each side of its core. */
    reach(radius: number, texelsPerBlock: number): number;
    /**
     * The tube's span across the cell `d` cells from the core along one axis,
     * in that cell's texels, or null where the tube does not reach it.
     */
    span(radius: number, texelsPerBlock: number, d: number): [number, number] | null;
    /**
     * The box the tube fills in the cell `(da, db)` from the core, as
     * `[a0, b0, a1, b1]` in that cell's texels; none where it misses the cell.
     */
    cellBoxes(radius: number, texelsPerBlock: number, da: number, db: number): [number, number, number, number][];
};
/** The radius, in texels, a voxel of `shape` holds at `stage`. */
export declare function branchRadius(shape: BranchShape, stage: number): number;
/** `BranchShape::holds_water` in crates/mesher/src/mesher/branch.rs. */
export declare function branchHoldsWater(shape: BranchShape, stage: number): boolean;
/** `stage` with its radius bits set to `radius`, every other bit kept. */
export declare function withBranchRadius(shape: BranchShape, stage: number, radius: number): number;
/**
 * The boxes the branch voxel at `vx, vy, vz` is drawn as, in blocks of the
 * voxel: what bodies collide with and rays pick. A one-voxel branch, a fin,
 * or a cell of a wide section (a core, or a shell drawing its core's tube);
 * none for a cut core or a shell whose core is gone. The same layout as
 * `branch_layout_at` in crates/mesher/src/mesher/branch.rs, box for box
 * (branch-parity.test.ts holds the two to the server's numbers).
 */
export declare function branchAABBsAt(vx: number, vy: number, vz: number, lookup: BranchBlockLookup): AABB[];
//# sourceMappingURL=branch.d.ts.map