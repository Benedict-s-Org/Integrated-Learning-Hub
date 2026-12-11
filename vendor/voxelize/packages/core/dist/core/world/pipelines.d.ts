import { ChunkProtocol } from "@voxelize/protocol";
import { Coords2 } from "../../types";
import { Chunk } from "./chunk";
export type ChunkStage = {
    stage: "requested";
    /** When the LOAD packet was queued for the next flush. */
    requestedAt: number;
    /** When that packet was handed to the socket, once it has been. */
    sentAt: number | null;
} | {
    stage: "processing";
    source: "update" | "load";
    data: ChunkProtocol;
    requestedAt: number | null;
    sentAt: number | null;
    /** When the first payload's raw bytes reached the client, if known. */
    arrivedAt: number | null;
    /** When the first decoded payload for this chunk reached the main thread. */
    receivedAt: number;
} | {
    stage: "loaded";
    chunk: Chunk;
    requestedAt: number | null;
    sentAt: number | null;
    arrivedAt: number | null;
    receivedAt: number | null;
    loadedAt: number;
};
type StageType = ChunkStage["stage"];
/**
 * Where a chunk's time went on its way to being renderable, in
 * `performance.now()` milliseconds. Request to sent is this client's own
 * outbound queue (a flush the main thread had to get to); sent to arrive is
 * the server's pipeline plus the wire; arrive to receive is the client's
 * packet queue and worker decode; receive to loaded is its processing queue.
 * A field is null for a stage the chunk never went through here (a chunk
 * pushed by the server unasked has no request time; a payload whose
 * transport did not stamp it has no arrival time).
 */
export interface ChunkLoadTiming {
    requestedAt: number | null;
    sentAt: number | null;
    arrivedAt: number | null;
    receivedAt: number | null;
    loadedAt: number | null;
}
export interface ChunkRoundTrip {
    sentAt: number;
    wireMs: number;
    loadMs: number;
}
/**
 * A chunk's outstanding request, from the first time it was asked for until
 * data for it arrives or it leaves the world. It outlives the `requested`
 * stage: a retry ({@link ChunkPipeline.expireRequest}) and a rejoin
 * ({@link ChunkPipeline.resyncForRejoin}) both drop that stage so the chunk
 * is asked for again, and the stage's own clock restarts with every attempt,
 * so without this a chunk missing for ten minutes looked just asked for.
 * Times are `performance.now()` milliseconds.
 */
export interface ChunkRequestHistory {
    /** When the chunk was first asked for. */
    firstRequestedAt: number;
    /** LOAD requests queued for it so far, the first one included. */
    attempts: number;
    /** When the latest of them reached the socket; null if none ever has. */
    lastSentAt: number | null;
}
export type OverdueChunkRequest = ChunkRequestHistory & {
    name: string;
};
/**
 * "asked 13x over 64s, last sent 1.2s ago": how long a chunk has been
 * missing and whether its requests left this client at all. A request never
 * sent is this client's outbound queue; one sent and never answered is the
 * server's, or the inbound path's.
 */
export declare function describeChunkRequestHistory(history: ChunkRequestHistory, now: number): string;
type PendingChunkData = {
    source: "update" | "load";
    data: ChunkProtocol;
};
export declare class ChunkPipeline {
    private states;
    private recentRoundTrips;
    private indices;
    /**
     * Bumps whenever a chunk enters or leaves the loaded stage. A caller that
     * memoizes a loaded-chunk lookup (the world's by-coords getter) compares
     * against it instead of re-resolving the name on every voxel read.
     */
    loadedGeneration: number;
    /**
     * Data that arrived for a chunk that is already loaded (a rejoin refresh,
     * a server re-mesh, the answer to a re-issued request), waiting to be
     * applied to that same chunk. The chunk stays loaded meanwhile, so
     * lookups, culling, the terrain fade and unloading keep reaching it.
     * Sending it back to `processing` dropped the only reference to it: the
     * world built a second chunk for the same coordinates and the first one's
     * meshes stayed in the scene for good, drawn over the new ones, with any
     * section caught mid-fade frozen in its fog colour.
     */
    private reloads;
    /** Outstanding requests; see {@link ChunkRequestHistory}. */
    private requests;
    private setStage;
    private removeStage;
    getStage(name: string): StageType | null;
    isInStage(name: string, stage: StageType): boolean;
    getInStage(stage: StageType): Set<string>;
    markRequested(coords: Coords2): void;
    /**
     * Drop a request presumed lost so the chunk is asked for again. Unlike
     * {@link remove}, the chunk's {@link ChunkRequestHistory} stays: the chunk
     * is still missing.
     */
    expireRequest(name: string): void;
    /** How many send stamps were offered, and how many landed on a waiting request. */
    sentStampAttempts: number;
    sentStampHits: number;
    /** The queued LOAD for this chunk reached the socket at `sentAt`. */
    markSent(coords: Coords2, sentAt: number): void;
    /** How long this chunk has been asked for, if it still is. */
    getRequestHistory(name: string): ChunkRequestHistory | undefined;
    /**
     * Requests outstanding for at least `overdueMs`. Each one is returned
     * again only once another `overdueMs` has passed, so a caller asking every
     * frame names a stuck chunk once per interval for as long as it stays
     * stuck.
     */
    takeOverdueRequests(now: number, overdueMs: number): OverdueChunkRequest[];
    /**
     * Forget the requests of chunks the caller no longer wants, including ones
     * between attempts that hold no stage to be removed by.
     */
    forgetRequestsWhere(isForgotten: (name: string) => boolean): void;
    /**
     * Whether a request has gone unanswered long enough to be presumed lost.
     * Measured in elapsed time rather than in world updates, so a chunk asks
     * again on schedule however slowly the client happens to be running.
     */
    isRequestStale(name: string, staleAfterMs: number): boolean;
    markProcessing(coords: Coords2, source: "update" | "load", data: ChunkProtocol, arrivedAt?: number | null): void;
    markLoaded(coords: Coords2, chunk: Chunk): void;
    /**
     * The last few chunk round trips this client completed: wire is socket send
     * to raw arrival (server + transport + the main thread getting to the
     * socket event), load is arrival to data applied. Lets a slow join window be
     * compared against the same path during play, when the main thread is idle.
     */
    readRecentRoundTrips(): readonly ChunkRoundTrip[];
    getTiming(name: string): ChunkLoadTiming | undefined;
    getLoadedChunk(name: string): Chunk | undefined;
    getProcessingData(name: string): {
        source: "update" | "load";
        data: ChunkProtocol;
    } | undefined;
    /** Data waiting for chunks that stay loaded; see {@link reloads}. */
    getReloads(): ReadonlyMap<string, PendingChunkData>;
    /** Whether data for this chunk is still waiting to be applied. */
    isAwaitingData(name: string): boolean;
    remove(name: string): Chunk | undefined;
    resyncForRejoin(): string[];
    forEach(stage: StageType, callback: (name: string) => void): void;
    forEachLoaded(callback: (chunk: Chunk, name: string) => void): void;
    get loadedCount(): number;
    get requestedCount(): number;
    get processingCount(): number;
    get totalCount(): number;
}
/**
 * The shortest time between two regular rebuilds of one section that is
 * already on screen. A stream of changes the player did not make (a forest
 * burning, water running, a neighbour's light moving) re-dirties its
 * sections every frame, and each rebuild is a worker job plus an upload of
 * the whole section on the main thread: started as fast as the workers
 * freed up, they took every worker and the whole apply budget, and ground
 * with nothing drawn yet waited behind them. A section rebuilt inside this
 * window stays dirty and picks up everything that changed meanwhile in one
 * rebuild when it ends. A section's first mesh and its first rebuild after
 * a quiet spell start at once, and player edits take the urgent lane.
 */
export declare const REBUILD_COOLDOWN_MS = 200;
export declare class MeshPipeline {
    private coolingRebuilds;
    private states;
    private dirty;
    /** Urgent keys, each with when it went urgent. */
    private urgentDirty;
    private getOrCreate;
    static makeKey(cx: number, cz: number, level: number): string;
    static parseKey(key: string): {
        cx: number;
        cz: number;
        level: number;
    };
    onVoxelChange(cx: number, cz: number, level: number, isUrgent?: boolean, nowMs?: number): void;
    /**
     * How long the urgent key that has waited longest for a dispatch has
     * waited; 0 with none waiting.
     */
    urgentWaitMs(nowMs?: number): number;
    shouldStartJob(key: string): boolean;
    startJob(key: string, nowMs?: number): number;
    onJobComplete(key: string, jobGeneration: number): boolean;
    /**
     * Release an in-flight generation that produced no mesh (worker bail-out).
     * Re-queues the key so remesh can retry instead of leaving a permanent
     * ghost mesh when voxel data already changed but geometry never applied.
     */
    failJob(key: string, jobGeneration: number): void;
    /**
     * The leak watchdog: release any in-flight generation older than
     * `maxAgeMs` and re-queue its key. Single-flight dispatch turns one
     * unsettled job into a chunk level that never re-meshes again for the
     * whole session, and every historical instance of that (a shed queue, a
     * dispatch path missing its release, a worker that died) has looked like
     * this exact symptom: a walkable chunk that stopped rendering hours into
     * a long session and stayed gone until reload. Expiry converts whichever
     * such path still exists — or gets written next — from a permanent hole
     * into a logged self-heal. Returns the expired keys for the caller to
     * report.
     */
    expireStuckJobs(nowMs: number, maxAgeMs: number): string[];
    /** Whether some mesh of this section, current or not, has been applied. */
    hasDisplayed(key: string): boolean;
    needsRemesh(key: string): boolean;
    markFreshFromServer(cx: number, cz: number, level: number): void;
    /**
     * Dirty keys ready for dispatch: the urgent lane first in insertion order
     * (player edits stay latency-ordered), then regular keys nearest-first
     * around `center` so remesh work reaches the camera before the horizon.
     * Without a center the regular lane keeps insertion order.
     */
    getDirtyKeys(center?: Coords2): string[];
    /** Each dirty key's distance for one {@link getDirtyKeys} sort. */
    private dirtyKeyDistances;
    /** Urgent keys a dispatch can start now, in the order they went dirty. */
    urgentDirtyKeys(): string[];
    /**
     * The keys to dispatch next: the urgent lane whole, then at most `limit`
     * regular keys, nearest first but sections with nothing on screen ahead
     * of rebuilds of ones already drawn (`REBUILD_QUOTA`). Found in one pass
     * instead of a sort: a
     * flight keeps thousands of sections dirty, and sorting them all for
     * every dispatch cost more than the dispatches did. A regular key
     * `isReady` turns down is left out (and stays dirty) for this pass, and so
     * is a rebuild started under `REBUILD_COOLDOWN_MS` ago
     * (`hasCoolingRebuilds` then says a later pass has work).
     */
    nearestDirtyKeys(center: Coords2, limit: number, isReady?: (cx: number, cz: number) => boolean, nowMs?: number): string[];
    /**
     * Whether the last `nearestDirtyKeys` pass left out a rebuild only
     * because it was started too recently: nothing else will announce the
     * end of its wait, so the caller looks again next frame.
     */
    get hasCoolingRebuilds(): boolean;
    hasDirtyChunks(): boolean;
    remove(cx: number, cz: number): void;
    hasInFlightJob(key: string): boolean;
    /** Whether a mesh job for this section is waiting to be dispatched. */
    isDirty(key: string): boolean;
    inFlightJobCount(): number;
    get dirtyCount(): number;
    hasAnyInFlightJobs(): boolean;
    isUrgent(key: string): boolean;
}
export {};
//# sourceMappingURL=pipelines.d.ts.map