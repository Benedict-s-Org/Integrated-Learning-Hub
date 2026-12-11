import type { RawChunk } from "../core/world/raw-chunk";
export type ChunkSharedPoolStats = {
    isActive: boolean;
    maxSlots: number;
    usedSlots: number;
    bytesAllocated: number;
};
export declare class ChunkSharedPool {
    private static instance;
    private blocks;
    private maxSlots;
    private elementCountPerSlot;
    private slots;
    private freeSlotIndices;
    private constructor();
    static getInstance(): ChunkSharedPool;
    static resetForTests(): void;
    static isSharedArrayBufferAvailable(): boolean;
    getStats(): ChunkSharedPoolStats;
    hasSlot(key: string): boolean;
    /**
     * Puts a chunk's voxels and lights on the shared buffer, so a worker reads
     * them where they are instead of being sent a copy. True when the chunk's
     * arrays are views of the pool afterwards.
     *
     * A chunk that already holds a slot is checked, not trusted: the server
     * sending it again (`Chunk.setData`) swaps in plain arrays, and its slot
     * then holds what it had before. Answering "already shared" for that chunk
     * left every dispatch after it copying the whole column on the main
     * thread (nine columns a mesh job) for the rest of the session, with
     * nothing to say so. Its new data is moved into the slot it has.
     */
    ensureChunk(chunk: RawChunk): boolean;
    /** Copies a chunk's arrays into `slot` and points the chunk at the copy. */
    private moveIn;
    releaseChunk(key: string): void;
    /**
     * A free slot, from a block already made when one has room; a new block
     * only when every slot made so far is held, and none past `maxSlots`.
     */
    private allocateSlotIndex;
}
//# sourceMappingURL=chunk-shared-pool.d.ts.map