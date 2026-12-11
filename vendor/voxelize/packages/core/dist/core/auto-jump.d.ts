import { AABB } from "@voxelize/aabb";
import { SweepHit } from "@voxelize/physics-engine";
/**
 * The geometry queries auto-jump needs, satisfied by the physics `Engine`.
 */
export type AutoJumpProbe = {
    sweepObstruction: (box: AABB, vector: number[]) => SweepHit | null;
    isSweepClear: (box: AABB, vector: number[]) => boolean;
};
export type AutoJumpParams = {
    /** Blocks scanned ahead of the body along its travel direction. */
    lookahead: number;
    /**
     * Rises at or below this are left to auto-stepping (the body's
     * `stepHeight`); auto-jump only fires for taller ledges.
     */
    minHeight: number;
    /** Tallest rise a jump is trusted to clear. */
    maxHeight: number;
    /** Headroom the body needs straight up to launch without hitting its head. */
    apexHeight: number;
    /**
     * Along-face to into-face travel ratio above which contact is a graze that
     * slides along the ledge instead of hopping onto it. `0` disables.
     */
    grazeRatio: number;
};
export type AutoJumpPlan = {
    /** Height of the ledge above the feet, in blocks. */
    height: number;
    /** Distance from the body to the ledge's face along the travel direction. */
    distance: number;
};
/**
 * Decide whether a grounded body walking along `dir` (unit XZ) should jump
 * now to land on the ledge ahead of it.
 *
 * Fires only for a ledge inside `lookahead` that is taller than a step but
 * no taller than a jump clears, approached rather than grazed, with room to
 * launch overhead and a clear landing at the ledge's height. The look-ahead
 * is what makes it feel like a hop taken at the block rather than a bump:
 * the jump starts before contact, so the feet pass the ledge's top plane on
 * the way up.
 */
export declare function planAutoJump(probe: AutoJumpProbe, box: AABB, dir: [number, number], params: AutoJumpParams): AutoJumpPlan | null;
/**
 * The top of the face `box` presses into along `dir` (unit XZ), climbed a
 * voxel at a time until the body raised to it could step forward its own
 * length: `null` when nothing is there, the face rises past `maxTop`, or
 * the body could not rise straight up to `apexAbove` over that top.
 */
export declare function findLedgeTop(probe: AutoJumpProbe, box: AABB, dir: [number, number], maxTop: number, apexAbove: number): number | null;
//# sourceMappingURL=auto-jump.d.ts.map