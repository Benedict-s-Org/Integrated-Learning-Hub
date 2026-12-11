/**
 * The client's copy of the world's block entities.
 *
 * The server sends every block entity once at join and pushes changes and
 * deletes after that; it never re-sends one because its chunk came back
 * into view. Whatever the client holds is therefore the only copy it will
 * get, and it lives for the whole session — a chunk unloading does not
 * prune it. An entry whose chunk had no voxel data when its update arrived
 * is held as pending and handed to the listeners when the chunk lands,
 * however long that takes: a paint dropped on a timer left the block's
 * face on the missing-texture checker for good, with nothing to bring it
 * back short of the server changing the entity.
 */
export type BlockEntityLedgerEntry<T> = {
    id: string;
    data: T | null;
    etype: string;
    operation: "CREATE" | "UPDATE";
    /** The listeners have not seen this entry's data yet. */
    isPendingDelivery: boolean;
};
export declare class BlockEntityLedger<T> {
    private byVoxel;
    private byChunk;
    get size(): number;
    get(voxelId: string): BlockEntityLedgerEntry<T> | undefined;
    /** Every entry, by voxel. */
    entries(): IterableIterator<[string, BlockEntityLedgerEntry<T>]>;
    /**
     * Record a create or update. A later record for the same voxel replaces
     * the earlier one — the listeners want the latest data, once — and a
     * record made while the chunk has no data is pending until the chunk
     * lands.
     */
    record(voxelId: string, chunkName: string, entry: Omit<BlockEntityLedgerEntry<T>, "isPendingDelivery">, isChunkReady: boolean): BlockEntityLedgerEntry<T>;
    delete(voxelId: string, chunkName: string): boolean;
    /**
     * The entries in `chunkName` the listeners have not seen, marked seen.
     * Called when the chunk's data lands; a chunk that lands twice hands
     * nothing over the second time unless something changed in between.
     */
    takePendingForChunk(chunkName: string): Array<{
        voxelId: string;
        entry: BlockEntityLedgerEntry<T>;
    }>;
    clear(): void;
}
//# sourceMappingURL=block-entity-ledger.d.ts.map