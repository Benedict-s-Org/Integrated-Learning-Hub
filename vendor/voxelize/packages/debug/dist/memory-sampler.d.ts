export type HeapReading = {
    usedBytes: number;
    totalBytes: number;
    limitBytes: number;
};
/** One realm's share of a detailed measurement: the page itself or a worker. */
export type DetailedMemoryRealm = {
    bytes: number;
    isWorker: boolean;
};
export type DetailedMemoryReading = {
    totalBytes: number;
    realms: DetailedMemoryRealm[];
};
export type HeapReader = () => HeapReading | null;
export type DetailedMemoryMeasurer = () => Promise<DetailedMemoryReading | null>;
export type MemorySamplerOptions = {
    /** How often the heap is read. Reading is cheap; the cadence only bounds
     * how finely the sawtooth is resolved. */
    sampleIntervalMs?: number;
    /** Width of one trend bucket. Each bucket keeps only its lowest reading. */
    bucketMs?: number;
    /** Completed buckets kept for the trend; with `bucketMs` this is the window
     * the growth rate is judged over. */
    bucketCount?: number;
    /** Completed buckets needed before a growth rate is reported at all. A
     * leak is a rate over minutes; the default asks for two of them. */
    minBucketsForTrend?: number;
    /**
     * How long after construction the trend starts recording floors. The
     * heap is still settling when a debug UI comes up -- load-phase caches
     * filling, scaffolding being dropped, a swing of hundreds of megabytes --
     * and none of that is a leak. Readings are live from the first sample;
     * only the trend waits.
     */
    trendGraceMs?: number;
    /** How long after a detailed measurement resolves before the next one is
     * asked for. The browser can take many seconds to answer one. */
    detailedIntervalMs?: number;
    readHeap?: HeapReader;
    /**
     * Off unless a caller passes one (e.g. {@link measureUserAgentSpecificMemory}).
     * A detailed measurement is not free: Chrome answers it with a collection
     * it schedules 10-20 s later, and on a page allocating tens of megabytes a
     * second that collection stalled the page's isolate. It stopped collecting
     * at all, every allocation landed in the old generation, and the renderer
     * ran out of its shared heap cage within a minute. One call on a page that
     * had been collecting normally reproduced it on its own.
     */
    measureDetailed?: DetailedMemoryMeasurer | null;
};
/** The legacy Chrome heap counters. Absent everywhere else, and quantised to
 * coarse buckets in a renderer that is not locked to one site -- which on
 * desktop it always is. */
export declare const readPerformanceMemory: HeapReader;
/** The precise, cross-origin-isolated measurement. Unlike the legacy counters
 * it sees every realm the page owns -- dedicated workers included -- which is
 * where a mesher or lighting cache grows without the main heap ever moving.
 * Ask for it on demand, never on a timer: each call makes the page collect
 * on the browser's schedule, which on a busy page stalled collection outright
 * (see {@link MemorySamplerOptions.measureDetailed}). */
export declare const measureUserAgentSpecificMemory: DetailedMemoryMeasurer | null;
/**
 * Watches the JS heap for the one shape a leak has and nothing else does: a
 * sawtooth whose floor keeps rising.
 *
 * A single heap reading says almost nothing. Garbage collection runs whenever
 * it likes, so the number swings by tens of megabytes between two frames and a
 * rising reading is as likely to be an overdue collection as a leak. What a
 * collection cannot lower is the live set, and the lowest reading in a window
 * is the closest a page gets to seeing it. The sampler keeps that floor per
 * bucket and takes the median of the slopes between every pair of floors
 * (Theil-Sen); that is the growth rate that survives collection, in bytes per
 * minute.
 *
 * The median rather than a least-squares line because the heap moves in
 * steps that are not leaks: the minute after a join fills in chunks and
 * creatures (+200 MB), the next few minutes give load scaffolding back
 * (-300 MB), and flying into a dense build steps the live set up once and holds.
 * A fitted line reports every one of those as a rate for as long as the step
 * is inside the window -- a fresh session read +20 MB/min at one minute and
 * -166 MB/min at three. The median of pairwise slopes reads a step as zero
 * once the step occupies less than about 29% of the window (the estimator's
 * breakdown point: with the default twenty 15-second buckets, a step under
 * ninety seconds long once the floors after it have held for three and a
 * half minutes), while a true steady leak, whose every pair rises, comes
 * through at its full rate.
 */
export declare class MemorySampler {
    readonly bucketMs: number;
    readonly bucketCount: number;
    private readonly sampleIntervalMs;
    private readonly minBucketsForTrend;
    private readonly detailedIntervalMs;
    private readonly readHeap;
    private readonly measureDetailed;
    private readonly floors;
    private currentBucketStartedAt;
    private currentBucketFloor;
    private trendStartsAt;
    private readonly trendGraceMs;
    private lastSampleAt;
    private latest;
    private isHeapAvailable;
    private publishedGrowthBytesPerMinute;
    private publishedRevision;
    private detailed;
    private detailedMeasuredAt;
    private isDetailedInFlight;
    private isDetailedRefused;
    private nextDetailedAt;
    private isDisposed;
    constructor(options?: MemorySamplerOptions);
    update(): void;
    dispose(): void;
    /** False where the browser exposes no heap counters at all. */
    get isAvailable(): boolean;
    get usedBytes(): number;
    get totalBytes(): number;
    get limitBytes(): number;
    /** How close the heap is to the ceiling the engine will refuse to grow past,
     * 0..1. This, not the raw size, is what turns into frame drops: near the
     * limit every collection is a full one and they come faster and faster. */
    get pressure(): number;
    /** The lowest reading in the window -- the best available estimate of the
     * live set once collection has had its say. */
    get floorBytes(): number;
    /** Bytes per minute the floor is rising by, or null until enough buckets
     * have completed to tell a rise from a collection that has not happened
     * yet. Negative when the live set is shrinking. A one-off step -- a dense
     * build flown into, a join's fill-in -- reads as zero once it is a small part
     * of the window and the floors since have held. */
    get growthBytesPerMinute(): number | null;
    /** Per-bucket floors, oldest first. */
    get floorHistory(): readonly number[];
    /** The floor of the bucket still filling, or null before its first sample
     * (and throughout the grace period). It can only fall until the bucket
     * closes and joins {@link floorHistory}. */
    get pendingFloorBytes(): number | null;
    /** How long the trend window currently covers, in milliseconds. */
    get trendSpanMs(): number;
    /** The latest detailed measurement, when the browser offers one. */
    get detailedReading(): DetailedMemoryReading | null;
    /** performance.now() of the latest detailed measurement. */
    get detailedMeasuredAtMs(): number | null;
    /** Bumps whenever something a readout draws has changed: a bucket
     * closing, the pending floor falling, a detailed measurement landing. */
    get revision(): number;
    private recordFloor;
    private publishTrend;
    private maybeMeasureDetailed;
}
//# sourceMappingURL=memory-sampler.d.ts.map