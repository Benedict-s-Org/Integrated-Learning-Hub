/**
 * Bits 16-23 of a voxel word: the rotation and y-rotation nibbles, or the
 * state of a block whose rotation bits are state (`rotationBitsAreState`).
 * Mirrors `ROTATION_BYTE_MASK` in crates/core/src/block.rs.
 */
export declare const ROTATION_BYTE_MASK = 16711680;
/**
 * The state byte a voxel word carries for a block whose rotation bits are
 * state, or `undefined` for any other block, whose byte is a rotation and
 * goes through the rotation decode instead.
 */
export declare function stateBitsOf(block: {
    rotationBitsAreState?: boolean;
} | null | undefined, voxel: number): number | undefined;
/** `raw` with bits 16-23 replaced by `bits`, every other bit kept. */
export declare function withStateBits(raw: number, bits: number): number;
//# sourceMappingURL=voxel-state.d.ts.map