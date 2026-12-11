/**
 * The weight shift of a walk, read off the legs themselves.
 *
 * Fed the stride each frame (half the difference between the two leg hinge
 * angles, positive with the right foot ahead), it answers with a small roll
 * toward the planted foot and a dip as the feet pass their widest. Because
 * it only watches the legs, it follows whatever gait drives them and fades
 * out by itself when they stop, hang level (sitting) or barely move (idle).
 */
export declare class WalkSway {
    /**
     * Roll about the forward axis in radians, per unit of strength. Positive
     * leans the top of the body toward the left foot.
     */
    roll: number;
    /**
     * How far the body dips, from 0 (feet together) to 1 (feet at their
     * widest), per unit of strength.
     */
    dip: number;
    private amplitude;
    private pace;
    private lastStride;
    /**
     * @param stride Half the difference of the leg hinge angles, right minus left.
     * @param delta Seconds since the last call.
     */
    update(stride: number, delta: number): void;
    reset(): void;
}
//# sourceMappingURL=walk-sway.d.ts.map