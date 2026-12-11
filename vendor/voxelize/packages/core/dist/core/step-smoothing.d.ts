/**
 * Eases the eye over an auto-step.
 *
 * The rigid body climbs a step in a single physics tick. That is the right
 * thing for collision and for the position peers receive, but shown raw it
 * reads as a pop, and a per-frame lerp toward the new height is barely
 * better: it finishes in a handful of frames, runs faster on faster
 * monitors, and drags the horizontal axes along with it.
 *
 * This tracks how far the eye still trails the body vertically after such a
 * teleport and closes the gap with a critically damped spring: an S-curve
 * with no overshoot and continuous velocity at both ends, advanced in closed
 * form so the result is exact for any frame time. Consecutive steps on a
 * staircase simply add to the trailing offset and the spring carries them
 * all up in one motion.
 *
 * Usage: report each rise through {@link noteStep} as physics commits it,
 * call {@link absorbPending} at the moment the eye anchor is re-derived from
 * the body (so the anchor's jump and the counter-offset land in the same
 * frame), {@link advance} once per frame, and add {@link offset} to the
 * anchor's height.
 */
export declare class StepEyeSmoother {
    private _offset;
    private _speed;
    private _pendingRise;
    /**
     * Fraction of a block the eye was trailing when it last absorbed a rise.
     * The settle time scales with it, so a half step eases in half the time
     * of a full one: the eye climbs at a steady pace rather than floating up
     * small ledges as slowly as big ones.
     */
    private _settleScale;
    /**
     * Vertical offset to add to the eye anchor this frame. Negative right after
     * a step up, decaying to zero.
     */
    get offset(): number;
    /**
     * Whether the eye is still catching up with the body.
     */
    get isSettling(): boolean;
    /**
     * Physics moved the body vertically by `rise` blocks in one tick.
     */
    noteStep: (rise: number) => void;
    /**
     * The eye anchor has just been re-derived from the body, so every rise
     * noted since the previous anchor is now baked into it. Counter it here so
     * the eye holds its height this frame and glides up over the next ones.
     *
     * @param maxLag The farthest the eye may trail the anchor, in blocks. Steps
     *   stacking faster than the spring settles are clipped to this so the
     *   camera never sinks into the tread it stands on.
     */
    absorbPending: (maxLag: number) => void;
    /**
     * Advance the spring by `dt` seconds.
     *
     * @param dt Frame time in seconds.
     * @param settleTimePerBlock Seconds for the eye to close 95% of a
     *   one-block rise; smaller rises settle proportionally faster. `0` or
     *   less disables easing: the eye snaps to the anchor.
     */
    advance: (dt: number, settleTimePerBlock: number) => void;
    /**
     * Drop any trailing offset and pending rises. Call when the anchor is
     * re-seated instantaneously (teleports, mount attach) so a step from the
     * old spot does not glide the eye at the new one.
     */
    reset: () => void;
}
//# sourceMappingURL=step-smoothing.d.ts.map