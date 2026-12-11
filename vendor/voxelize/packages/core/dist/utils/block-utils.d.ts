import { Block, BlockConditionalPart, BlockDynamicPattern, BlockRotation, BlockRule } from "../core/world/block";
import { Coords3 } from "../types";
import { LightColor } from "./light-utils";
/**
 * A utility class for extracting and inserting voxel data from and into numbers.
 *
 * The voxel data is stored in the following format:
 * - Voxel type: `0x0000ffff`
 * - Rotation: `0x000f0000`
 * - Y-rotation: `0x00f00000`
 * - Stage: `0x0f000000`
 * - Waterlogged: `0x10000000`
 *
 * TODO-DOCS
 * For more information about voxel data, see [here](/)
 *
 * # Example
 * ```ts
 * // Insert a voxel type 13 into zero.
 * const number = VoxelUtils.insertID(0, 13);
 * ```
 *
 * @category Utils
 */
export declare class BlockUtils {
    /**
     * Extract the voxel id from a number.
     *
     * @param voxel The voxel value to extract from.
     * @returns The extracted voxel id.
     */
    static extractID: (voxel: number) => number;
    /**
     * Insert a voxel id into a number.
     *
     * @param voxel The voxel value to insert the id into.
     * @param id The voxel id to insert.
     * @returns The inserted voxel value.
     */
    static insertID: (voxel: number, id: number) => number;
    /**
     * Extract the voxel rotation from a number.
     *
     * @param voxel The voxel value to extract from.
     * @returns The extracted voxel rotation.
     */
    static extractRotation: (voxel: number) => BlockRotation;
    /**
     * Insert a voxel rotation into a number.
     *
     * @param voxel The voxel value to insert the rotation into.
     * @param rotation The voxel rotation to insert.
     * @returns The inserted voxel value.
     */
    static insertRotation: (voxel: number, rotation: BlockRotation) => number;
    /**
     * Extract the voxel stage from a number.
     *
     * @param voxel The voxel value to extract from.
     * @returns The extracted voxel stage.
     */
    static extractStage: (voxel: number) => number;
    /**
     * Insert a voxel stage into a number.
     *
     * @param voxel The voxel value to insert the stage into.
     * @param stage The voxel stage to insert.
     * @returns The inserted voxel value.
     */
    static insertStage: (voxel: number, stage: number) => number;
    /**
     * Whether this voxel holds the world's waterlogging fluid alongside its
     * block. Mirrors `BlockUtils::extract_waterlogged` on the server.
     *
     * @param voxel The voxel value to extract from.
     */
    static extractWaterlogged: (voxel: number) => boolean;
    /**
     * Insert the waterlogged flag into a voxel value.
     *
     * @param voxel The voxel value to insert the flag into.
     * @param isWaterlogged Whether the voxel holds the waterlogging fluid.
     */
    static insertWaterlogged: (voxel: number, isWaterlogged: boolean) => number;
    /**
     * The level of fluid a waterlogged voxel holds, in the same 0-7 range as a
     * fluid block's stage.
     *
     * @param voxel The voxel value to extract from.
     */
    static extractWaterlogLevel: (voxel: number) => number;
    /**
     * Insert the waterlogging fluid's level into a voxel value.
     *
     * The level occupies the top three bits, so the result is normalised back to
     * unsigned: JavaScript's bitwise operators work on signed 32-bit integers
     * and a level of 4 or more would otherwise come back negative.
     *
     * @param voxel The voxel value to insert the level into.
     * @param level The fluid level, 0 through 7.
     */
    static insertWaterlogLevel: (voxel: number, level: number) => number;
    /**
     * The level of fluid standing in this voxel, wherever it is stored: a
     * waterlogged block keeps its water's level in its own field, a fluid block
     * keeps its own in `stage`. Mirrors `BlockUtils::extract_fluid_level`.
     *
     * @param voxel The voxel value to extract from.
     */
    static extractFluidLevel: (voxel: number) => number;
    static insertAll: (id: number, rotation?: BlockRotation, stage?: number, isWaterlogged?: boolean, waterlogLevel?: number) => number;
    static getBlockTorchLightLevel: (block: Block, color: LightColor) => number;
    static getBlockTorchLightLevelAt: (block: Block, color: LightColor, voxel: Coords3, functions: {
        getVoxelAt: (x: number, y: number, z: number) => number;
        getVoxelRotationAt: (x: number, y: number, z: number) => BlockRotation;
        getVoxelStageAt: (x: number, y: number, z: number) => number;
    }) => number;
    static getBlockRotatedTransparency(block: Block | null | undefined, rotation: BlockRotation): boolean[];
    private static hasWarnedMissingTransparencyBlock;
    /**
     * The stage `rule` requires of the voxel it is evaluated at, if it
     * requires one: a simple rule at offset zero naming a stage, alone or
     * inside an `and`. Reading it costs no voxel lookup.
     */
    static selfStageGuard(rule: BlockRule): number | undefined;
    /** False only when `rule` cannot match a voxel at `stage`. */
    static stageMayMatch(rule: BlockRule, stage: number | undefined): boolean;
    private static partsByStage;
    /**
     * The parts of `pattern` that can match a voxel at `stage`, in order: the
     * rest are guarded on another stage. Kept per pattern, so a staged block
     * (a wire carries a part per stage) is looked up without walking them.
     */
    static partsAtStage(pattern: BlockDynamicPattern, stage: number | undefined): BlockConditionalPart[];
    static evaluateBlockRule: (rule: BlockRule, voxel: Coords3, functions: {
        getVoxelAt: (x: number, y: number, z: number) => number;
        getVoxelRotationAt: (x: number, y: number, z: number) => BlockRotation;
        getVoxelStageAt: (x: number, y: number, z: number) => number;
    }) => boolean;
    static getBlockEntityId(id: string, voxel: Coords3): string;
    private constructor();
}
//# sourceMappingURL=block-utils.d.ts.map