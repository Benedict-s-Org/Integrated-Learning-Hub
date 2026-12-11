import type { UpdateProtocol } from "@voxelize/protocol";
/**
 * Server voxel updates for chunks that are in this client's pipeline but have
 * no voxel data yet (requested, or received and waiting in the processing
 * queue). The server sends a chunk's LOAD and its later UPDATEs in order, so
 * an update can land while the snapshot it follows is still unapplied here;
 * dropping it then would let the older snapshot win. Held per chunk, one
 * entry per voxel in arrival order (a voxel's latest update wins), and handed
 * back when the chunk's data lands.
 */
export declare class HeldServerUpdates {
    private byChunk;
    hold(chunkName: string, update: UpdateProtocol): void;
    /** Everything held for the chunk, in arrival order; the chunk is cleared. */
    take(chunkName: string): UpdateProtocol[];
    /** Drops chunks that left the pipeline before their data landed. */
    prune(isInPipeline: (chunkName: string) => boolean): void;
    clear(): void;
    get chunkCount(): number;
}
//# sourceMappingURL=held-server-updates.d.ts.map