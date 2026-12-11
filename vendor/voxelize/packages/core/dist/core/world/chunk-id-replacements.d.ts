/**
 * Counts loaded chunks whose data came back under a new server id and
 * reports them as one line per burst, never one per chunk.
 *
 * A server process mints ids for the chunks it generates, so a page that
 * rejoins a restarted server gets every chunk the server had not saved back
 * under a new id — hundreds at once. Each is the same place on the map and
 * is replaced in place ({@link RawChunk.setData}); this keeps that visible
 * without flooding the console.
 */
export declare class ChunkIdReplacementReport {
    private readonly quietMs;
    private count;
    private lastAt;
    /** @param quietMs How long the burst must go quiet before it is reported. */
    constructor(quietMs?: number);
    note(now: number): void;
    /**
     * The burst's count once no replacement has landed for `quietMs`, or
     * `force` to end it early (a new rejoin starts its own count); `null`
     * while it is still going or when there is nothing to report.
     */
    take(now: number, force?: boolean): number | null;
}
//# sourceMappingURL=chunk-id-replacements.d.ts.map