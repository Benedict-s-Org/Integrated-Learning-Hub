/**
 * A `Map` that forgets its least-recently-used entry once it is full.
 *
 * Caches keyed by voxel, chunk or block coordinate are the most common way a
 * renderer grows without bound: the key space is effectively infinite over a
 * session, so a plain `Map` retains one entry per coordinate the player ever
 * touched. Reaching for this instead makes the bound explicit and gives the
 * cache a capacity that lives in an option field.
 */
export declare class BoundedLruMap<K, V> {
    readonly capacity: number;
    private readonly entries;
    /**
     * @param capacity Entries retained before the least-recently-used one is
     * evicted. A capacity below one disables the cache entirely.
     */
    constructor(capacity: number);
    /**
     * Read an entry and mark it most-recently-used.
     */
    get(key: K): V | undefined;
    /**
     * Read an entry without affecting eviction order.
     */
    peek(key: K): V | undefined;
    has(key: K): boolean;
    set(key: K, value: V): void;
    delete(key: K): boolean;
    clear(): void;
    /**
     * Entries from least- to most-recently-used.
     */
    values(): IterableIterator<V>;
    get size(): number;
}
//# sourceMappingURL=bounded-lru-map.d.ts.map