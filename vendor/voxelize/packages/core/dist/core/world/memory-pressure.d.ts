/**
 * A single reading of the renderer's JavaScript heap.
 */
export type HeapSample = {
    usedBytes: number;
    limitBytes: number;
};
/**
 * Reads the current heap, or returns `null` when the engine exposes no heap
 * numbers at all (every non-Chromium browser).
 */
export type HeapReader = () => HeapSample | null;
export type MemoryPressureOptions = {
    /**
     * Milliseconds between heap samples. Zero or less disables the watchdog.
     */
    sampleIntervalMs: number;
    /**
     * `usedJSHeapSize / jsHeapSizeLimit` at or above which the renderer is
     * treated as under pressure and load shedding begins. A worker that runs
     * out of V8 heap takes the whole renderer process down with it, so this
     * sits well below the limit rather than near it.
     */
    sheddingHeapRatio: number;
    /**
     * Ratio at or below which pressure is considered relieved. Kept under
     * {@link MemoryPressureOptions.sheddingHeapRatio} so the monitor has
     * hysteresis instead of flapping around a single threshold.
     */
    recoveryHeapRatio: number;
    /**
     * Consecutive over-threshold samples required before shedding engages,
     * so one transient spike (a large chunk batch mid-flight) does not throw
     * away work that was about to be collected anyway.
     */
    sheddingSampleCount: number;
    /**
     * Minimum milliseconds between two shed actions while pressure persists.
     */
    shedCooldownMs: number;
};
export declare const defaultMemoryPressureOptions: MemoryPressureOptions;
/**
 * What a sample concluded: `shed` asks the owner to drop load now,
 * `relieved` says pressure is over, `steady` means do nothing.
 */
export type MemoryPressureVerdict = "steady" | "shed" | "relieved";
export type MemoryPressureStatus = {
    /** False on engines that expose no heap numbers; the monitor stays inert. */
    isHeapReadable: boolean;
    isUnderPressure: boolean;
    heapRatio: number;
    heapUsedBytes: number;
    heapLimitBytes: number;
    shedCount: number;
};
/**
 * `performance.memory`, which is narrower and wider than its name: it is the
 * page realm's heap plus its external memory (ArrayBuffers, canvases) against
 * the page's own heap limit. It sees no worker at all, while every worker's
 * heap shares the renderer's pointer-compression cage with the page's (the
 * renderer dies when their sum reaches it, far below the limit reported
 * here), and the external memory it counts lives outside that cage.
 */
export declare const readChromiumHeap: HeapReader;
/**
 * Samples the renderer's heap and tells its owner when to shed load.
 *
 * This is the backstop under every individual queue cap: a bounded queue
 * only protects against the growth path someone thought to bound, while a
 * heap watchdog notices the ones nobody found. Sampling is pure and
 * time-injected ({@link MemoryPressureMonitor.sample}) so the state machine
 * is testable without timers, and a missing `performance.memory` degrades to
 * a permanently `steady` monitor rather than a throw.
 */
export declare class MemoryPressureMonitor {
    readonly options: MemoryPressureOptions;
    private readonly readHeap;
    private timer;
    private consecutiveHighSamples;
    private isPressureActive;
    private isHeapReadable;
    private lastShedAtMs;
    private hasShedOnce;
    private shedCount;
    private lastHeapRatio;
    private lastSample;
    constructor(options?: Partial<MemoryPressureOptions>, readHeap?: HeapReader);
    sample(nowMs: number): MemoryPressureVerdict;
    private recordShed;
    start(onVerdict: (verdict: Exclude<MemoryPressureVerdict, "steady">, status: MemoryPressureStatus) => void): void;
    stop(): void;
    getStatus(): MemoryPressureStatus;
}
//# sourceMappingURL=memory-pressure.d.ts.map