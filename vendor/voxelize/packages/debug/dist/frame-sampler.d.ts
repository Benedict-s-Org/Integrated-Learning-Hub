export type FrameSamplerOptions = {
    historySize?: number;
    publishIntervalMs?: number;
};
export declare class FrameSampler {
    readonly historySize: number;
    private readonly publishIntervalMs;
    private readonly frameTimes;
    private readonly sortScratch;
    private lastFrameAt;
    private lastPublishAt;
    private publishedFps;
    private publishedMedianFps;
    private publishedFrameMs;
    private publishedP95FrameMs;
    private publishedWorstFrameMs;
    private publishedDroppedFrames;
    private publishedRevision;
    private isResumingAfterPause;
    private visibilityHandler;
    constructor(options?: FrameSamplerOptions);
    noteRenderingResumed(): void;
    dispose(): void;
    update(): void;
    /** Frames delivered per second across the history window: the frames
     * counted against the time they took. A missed refresh lowers it, so it
     * cannot read a full 60 over a window that hitched. */
    get fps(): number;
    /** The rate the typical frame is running at. It ignores hitches by design,
     * which makes it the cadence missed refreshes are counted against and the
     * wrong number to show a person on its own. */
    get medianFps(): number;
    /** The typical (median) frame time. */
    get frameMs(): number;
    get p95FrameMs(): number;
    get worstFrameMs(): number;
    /** Refreshes missed across the history window, counted against the cadence
     * the client is actually holding. One missed refresh in eighty moves `fps`
     * by a single frame; this is the reading that names it. */
    get droppedFrames(): number;
    get revision(): number;
    get frames(): readonly number[];
    private publish;
}
//# sourceMappingURL=frame-sampler.d.ts.map