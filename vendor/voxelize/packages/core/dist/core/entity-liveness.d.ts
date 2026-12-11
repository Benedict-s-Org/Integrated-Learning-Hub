export type EntityLivenessOptions = {
    /**
     * Seconds an entity may go without any message before it is considered
     * lost and released. The server keep-alive cadence is roughly one second,
     * so this should comfortably exceed several missed keep-alives.
     */
    stalenessTimeoutSeconds: number;
    /**
     * Seconds of total message silence after which staleness judgment is
     * suspended. A quiet stream means the connection itself is degraded
     * (disconnect, tab suspension), not that individual entities were lost.
     */
    streamSilenceGraceSeconds: number;
};
/**
 * Tracks when each entity last received a message, distinguishing per-entity
 * silence (a lost entity that should be released) from whole-stream silence
 * (a degraded connection where nothing should be released).
 */
export declare class EntityLivenessTracker {
    private options;
    private lastEntityTouch;
    private lastStreamTouch;
    constructor(options: EntityLivenessOptions);
    touchStream(nowSeconds: number): void;
    touchEntity(id: string, nowSeconds: number): void;
    forget(id: string): void;
    collectStale(nowSeconds: number): string[];
}
//# sourceMappingURL=entity-liveness.d.ts.map