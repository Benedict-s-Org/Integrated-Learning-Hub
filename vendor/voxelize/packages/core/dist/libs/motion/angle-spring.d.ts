/**
 * A critically damped spring on one angle, stepped by real elapsed time.
 *
 * A per-frame fraction (`yaw += diff * 0.2`) starts every turn at its top
 * speed, so a head or body whips the moment its target changes, and it runs
 * faster at higher frame rates. The spring starts from rest, speeds up,
 * then settles without overshooting: a head turn that reads as a decision
 * rather than a snap. `omega` sets the pace: about `4.7 / omega` seconds to
 * close 95% of a turn, with a peak speed of `turn * omega / e`.
 */
export declare class AngleSpring {
    omega: number;
    /** Wrap the goal the short way round (yaws); off for pitches. */
    private readonly wraps;
    /** Radians per second. */
    velocity: number;
    private at;
    constructor(omega: number, 
    /** Wrap the goal the short way round (yaws); off for pitches. */
    wraps?: boolean);
    /** Seconds since the last step, from the clock, bounded for a stall. */
    private elapsed;
    /** Advance `current` toward `target` and return where it is now. */
    step(current: number, target: number, now?: number): number;
    /** Forget the motion (a teleport, a respawn, a held pose). */
    stop(): void;
}
/** A head's turn and nod springs, for `computeHeadLook`. */
export declare class HeadLookMotion {
    readonly yaw: AngleSpring;
    readonly pitch: AngleSpring;
    /** `omega` 13 turns a head 60 degrees 90% of the way in about 0.3 s,
     *  peaking near 290 degrees a second: lively, never a snap. */
    constructor(omega?: number);
}
//# sourceMappingURL=angle-spring.d.ts.map