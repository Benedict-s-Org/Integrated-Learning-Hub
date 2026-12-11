/**
 * How far a look may stray from the body before the body turns, how fast it
 * turns, and how close to the look a standing body settles.
 */
export type HeadLedBodyOptions = {
    /** Radians the look may sit off the body before a standing body turns. */
    reach: number;
    /** Radians per second a standing body turns to catch its look up. */
    turnRate: number;
    /** Radians off the look a standing body's turn ends at. */
    settle: number;
};
export declare const defaultHeadLedBodyOptions: HeadLedBodyOptions;
/**
 * A body whose head leads it. A standing body keeps its heading while its
 * look stays within `reach` and turns only once the look strays past it,
 * then until it faces the look within `settle`; the head covers the rest. A
 * walking body faces where it travels, turned only as far toward its look as
 * keeps the look within `reach`. Yaws are `atan2(dx, dz)` of a heading.
 */
export declare class HeadLedBody {
    options: HeadLedBodyOptions;
    /** The body's yaw. */
    yaw: number;
    private turning;
    private placed;
    private hasSample;
    private sampleX;
    private sampleZ;
    private vx;
    private vz;
    constructor(options?: HeadLedBodyOptions);
    /** The look's yaw minus the body's, wrapped to [-pi, pi]. */
    offset(lookYaw: number): number;
    /** Face `yaw` at once, with no turn in progress. */
    snap(yaw: number): void;
    /**
     * Advance the body one frame toward `lookYaw` from where it stands now
     * (`x`, `z`, the streamed position), and return its yaw.
     */
    update(lookYaw: number, x: number, z: number, delta: number): number;
}
//# sourceMappingURL=head-led-body.d.ts.map