export type InputLagSamplerOptions = {
    historySize?: number;
    publishIntervalMs?: number;
    /** How long a reading stays on the bar once input stops. Past it the sampler
     * reports nothing rather than a number the player is no longer generating. */
    stalenessMs?: number;
    eventTypes?: readonly string[];
};
/** Measures how far behind the player's input the client is running: from the
 * hardware timestamp the browser stamped on an event to the frame that first
 * gets to act on it.
 *
 * This is a floor, not the whole story. The compositor and the display add
 * their own queue after the frame is built, and no API exposes that to a page,
 * so the number here is deliberately named for the span it can actually see. */
export declare class InputLagSampler {
    private readonly historySize;
    private readonly publishIntervalMs;
    private readonly stalenessMs;
    private readonly eventTypes;
    private readonly samples;
    private readonly sortScratch;
    private readonly listener;
    private pendingInputAt;
    private lastSampleAt;
    private lastPublishAt;
    private publishedMedianMs;
    private publishedP95Ms;
    constructor(options?: InputLagSamplerOptions);
    sample(): void;
    /** Null when the player has not moved or typed recently -- there is nothing
     * to measure, which is a different statement from "zero lag". */
    get medianMs(): number | null;
    get p95Ms(): number | null;
    dispose(): void;
}
//# sourceMappingURL=input-lag-sampler.d.ts.map