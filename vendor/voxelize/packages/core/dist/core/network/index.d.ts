import { MessageProtocol } from "@voxelize/protocol";
import DOMUrl from "domurl";
import { NetIntercept } from "./intercept";
import { CachedRegistry, ParsedRegistry } from "./registry-cache";
export * from "./intercept";
export { WebRTCConnection } from "./webrtc";
export type ProtocolWS = WebSocket & {
    sendEvent: (event: any) => boolean;
};
export type NetworkOptions = {
    maxPacketsPerTick: number;
    maxBacklogFactor: number;
    /**
     * Upper bound on buffered inbound packets. Beyond it the oldest packets are
     * dropped, loudly and counted in {@link Network.droppedPacketCount}: the
     * interest/keep-alive protocol re-converges on fresh state, so bounded loss
     * beats unbounded memory growth when processing stalls.
     */
    maxQueuedPackets: number;
    /**
     * Decode workers to run, at most one per core. Every worker is a V8
     * isolate, and every isolate in a renderer (the page and all of its
     * workers) draws its heap from one shared pointer-compression cage of about
     * 4 GB, whatever heap limit each isolate reports; the renderer dies when
     * their sum reaches it. A decode worker that has been busy keeps tens of
     * megabytes of young generation committed for good, and decoding (LZ4 and
     * protobuf) is light enough that a few workers keep up with any stream, so
     * one per core spent the shared budget for nothing.
     */
    maxDecodeWorkers: number;
    /**
     * Packets one decode job carries. A tick's backlog goes to as few workers
     * as this allows rather than being spread over all of them, so the workers
     * a light stream does not need stay idle and small, and no single job's
     * decoded messages can balloon a worker's heap. What a tick does not hand
     * out waits in the packet queue as raw buffers, outside the V8 heap.
     */
    maxPacketsPerDecodeJob: number;
    /**
     * Milliseconds one decode job may take before its worker is presumed dead
     * or hung. A worker the renderer kills (out of memory, most often) dies
     * without an error event, and its job would never settle: the page stayed
     * connected and joined while every packet after it waited forever. Past
     * this the worker is replaced and the job's packets are decoded again.
     * Must be positive: decoded messages are delivered in the order their
     * packets arrived, so a job that never settled would hold back every
     * message behind it.
     */
    decodeJobTimeoutMs: number;
    /**
     * Times one job's packets are decoded before they are given up on, loudly.
     * Bounds a packet that kills or hangs every worker it is handed to.
     */
    maxDecodeAttempts: number;
    /**
     * Milliseconds a (re)join handshake may await its INIT before a join
     * request that never reached an open socket is sent again.
     */
    joinRetryTimeout: number;
    /**
     * Milliseconds a join request handed to an open socket may go unanswered
     * before it is sent again, loudly. The server answers every such request
     * with an INIT, an ERROR or a close, and a repeated JOIN makes it replay
     * the whole INIT, which the page then applies a second time. A loaded
     * server can take well over {@link NetworkOptions.joinRetryTimeout} to
     * answer, so this one only bounds a server that never does.
     */
    joinAnswerTimeout: number;
    /**
     * Upper bound on command packets (see {@link COMMAND_PACKET_TYPES}) held
     * for retry after a send raced a closing socket. Beyond it the oldest are
     * dropped loudly and counted in {@link Network.droppedCommandCount}:
     * bounded loss beats unbounded buffering, but a command must never vanish
     * in silence.
     */
    maxPendingCommandPackets: number;
    /**
     * Keep the server's block registry (the bulk of every INIT) in Cache
     * Storage or IndexedDB between joins and page loads. A JOIN then names the
     * registry kept and the server leaves it out of the INIT while it still
     * matches; see `./registry-cache`. Servers that do not know the handshake
     * ignore it, and a client without a kept registry gets the full INIT.
     */
    cacheRegistry: boolean;
    /**
     * Milliseconds an INIT that left the registry out may wait for the kept
     * copy to finish loading from storage. The JOIN itself never waits: it
     * names the registry storage says it keeps, and the read (started when the
     * network is created, or with a later JOIN) has normally landed by the
     * time the INIT does. Past this the client joins again, on a fresh socket
     * and without a digest, and gets the full registry.
     */
    registryCacheWaitMs: number;
};
export type NetworkConnectionOptions = {
    /**
     * Milliseconds between reconnection attempts after the socket drops.
     * Defaults to {@link DEFAULT_RECONNECT_TIMEOUT_MS}; pass 0 to disable
     * automatic reconnection.
     */
    reconnectTimeout?: number;
    secret?: string;
    useWebRTC?: boolean;
    /**
     * Signed session ticket proving who this client is (id, name, role, ...).
     * Sent as `?ticket=` on the socket upgrade and in the WebRTC offer. A
     * server with session authentication derives the client id from it and
     * ignores `client_id`; without one the client is admitted only where the
     * server trusts client-chosen ids.
     */
    ticket?: string | null;
    /**
     * Fetch a fresh ticket right before each (re)connect. Preferred over a
     * static `ticket`: tickets expire, and a long-lived tab that reconnects
     * past the expiry would otherwise be refused.
     */
    getTicket?: () => Promise<string | null>;
};
export declare class Network {
    options: NetworkOptions;
    clientInfo: {
        id: string;
        username: string;
        metadata?: Record<string, any>;
    };
    intercepts: NetIntercept[];
    ws: ProtocolWS | null;
    url: DOMUrl<{
        [key: string]: any;
    }>;
    world: string;
    socket: URL;
    connected: boolean;
    joined: boolean;
    onJoin: (world: string) => void;
    onLeave: (world: string) => void;
    onConnect: () => void;
    onDisconnect: () => void;
    disconnectReason: string;
    private pool;
    private priorityWorker;
    private serverURL;
    private connectionOptions;
    /** The ticket the current socket connected with; reused by the RTC offer. */
    private sessionTicket;
    private lastConnectAttemptAt;
    /**
     * Set when the server closes the socket terminally (a protocol-version
     * mismatch, {@link PROTOCOL_MISMATCH_CLOSE_CODE}). Reconnecting would hit the
     * same rejection, so the client stops retrying and surfaces `client_outdated`
     * instead of burning reconnect grace.
     */
    private isTerminallyOutdated;
    /**
     * Command packets whose send raced a closing socket: {@link flush} retries
     * them, in order and ahead of newer packets, once the session is connected
     * and joined again. Bounded by `options.maxPendingCommandPackets`.
     */
    private pendingCommandPackets;
    private droppedCommandPacketCount;
    private joinGenerationCount;
    private stopSyncInterval;
    private hasTerminatedDecodeWorkers;
    private joinResolve;
    private joinReject;
    private packetQueue;
    private droppedPacketTotal;
    /** Drops not yet reported, and when the last report went out. */
    private unreportedPacketDrops;
    private lastPacketDropReportAt;
    /** Undecodable packets not yet reported, and when the last report went out. */
    private unreportedUndecodable;
    private lastUndecodableReportAt;
    /**
     * When each queued packet's bytes arrived, keyed by the buffer object. A
     * buffer transferred to a decode worker is detached but keeps its identity,
     * so the stamp survives to annotate the decoded message.
     */
    private packetArrivedAt;
    /**
     * Decode jobs settle out of order (a later, smaller batch can finish
     * first, and a job whose worker died is decoded again), but their messages
     * are handed on in the order the packets arrived: a voxel edit applied
     * before the one it followed would leave the older value standing. Jobs
     * are numbered as they are dispatched; `nextDeliverySequence` is the first
     * one not yet handed on, and `decodedAhead` holds what finished before it.
     */
    private nextDecodeSequence;
    private nextDeliverySequence;
    private decodedAhead;
    /** Bumped when the decode workers are torn down; older jobs are ignored. */
    private decodeEpoch;
    private joinStartTime;
    /** The socket the pending join request was handed to, if it was. */
    private joinSocket;
    private waitingForInit;
    private initPacketReceived;
    private rtc;
    private useWebRTC;
    /**
     * The registry text in hand for the INIT a JOIN is waiting on (read back
     * from storage, or cut from a full INIT). Dropped once that INIT is handled:
     * storage keeps the text, and holding megabytes for the page's lifetime
     * would only serve a rejoin, which reads it back in milliseconds.
     */
    private registry;
    private registryStore;
    /** The read of the kept registry from storage, while it is in flight. */
    private registryRead;
    /** The digest of the registry storage keeps, as far as this page knows
     * (its synchronous hint at first, then what this page wrote or read). */
    private keptRegistryDigest;
    /** Bumped by every write or clear of the kept registry this page issues;
     * a read begun before one no longer says what storage holds. */
    private registryStoreChanges;
    /** Bumped by every JOIN sent; an INIT held for the registry read is
     * dropped if another JOIN went out meanwhile. */
    private joinAttemptCount;
    /** An INIT that left the registry out, held while the kept copy loads. */
    private initAwaitingRegistry;
    /** Set when an INIT left out a registry this client did not hold and the
     * JOIN was sent again without a digest; a second such INIT fails the join. */
    private hasRefetchedRegistry;
    /** The held registry parsed ahead of its INIT ({@link parseHeldRegistry}),
     * kept for that one INIT: whatever was built from it early is what the
     * INIT then carries. */
    private parsedRegistry;
    /** The digest the JOIN in flight named, if any. */
    private joinNamedDigest;
    /** Whether the registry in hand was offered ({@link offerRegistry}) rather
     * than read back from storage. */
    private isRegistryOffered;
    /** Woken whenever a registry comes into hand (storage read or offer). */
    private registryHeldWaiters;
    constructor(options?: Partial<NetworkOptions>);
    connect: (serverURL: string, options?: NetworkConnectionOptions) => Promise<Network>;
    /** Count packets the decode workers could not decode; they are lost. */
    private reportUndecodable;
    private enqueuePacket;
    /**
     * While a registered intercept cannot do without what is arriving (a
     * world waiting on its spawn window, see
     * {@link NetIntercept.wantsMessagesOnArrival}), packets are decoded and
     * handed on here, the moment they arrive, instead of waiting for the next
     * sync tick and a decode worker's reply. On a main thread busy with long
     * loading tasks each of those two hops waits for its own free turn, which
     * put ~300 ms between a window's bytes arriving and the world seeing them.
     * Packets still queued for the workers go first, in order; nothing goes
     * while a worker job is out, so order is kept. A packet that fails to
     * decode here goes the usual way.
     */
    private deliverOnArrival;
    /**
     * Decode and hand on every queued packet on this thread, in order. False
     * when nobody asks for it, a worker job is out, or a packet would not
     * decode (it and the ones behind it are left to the workers).
     */
    private drainOnArrival;
    private decodeAndDeliver;
    private maybeReconnect;
    join: (world: string) => Promise<Network>;
    private sendJoinRequest;
    connectWebRTC: () => Promise<void>;
    leave: () => void;
    action: (type: string, data?: any) => Promise<void>;
    sync: () => void;
    /** Hand on every decoded job up to the first one still decoding, in order. */
    private deliverDecoded;
    flush: () => void;
    /** Returns whether the packet reached an open socket on this call. */
    private dispatchOutgoingPacket;
    register: (...intercepts: NetIntercept[]) => this;
    unregister: (...intercepts: NetIntercept[]) => this;
    disconnect: () => void;
    /**
     * Hand one event to the socket. Returns whether the packet was actually
     * given to an OPEN socket: `false` means it was NOT sent (no socket, still
     * connecting, closing, or closed). Callers that carry one-shot intent must
     * check the answer; {@link flush} does this for every intercept packet.
     */
    send: (event: any) => boolean;
    setID: (id: string) => void;
    setUsername: (username: string) => void;
    setMetadata: (metadata: Record<string, any>) => void;
    get concurrentWorkers(): number;
    get packetQueueLength(): number;
    /** Inbound packets dropped unprocessed this session, each reported in an
     * error log (see {@link NetworkOptions.maxQueuedPackets}). */
    get droppedPacketCount(): number;
    /** True between a (re)join request and its INIT: reads of world state are
     * answered from a map the server may no longer agree with. */
    get isJoinPending(): boolean;
    /** Completed INIT handshakes so far; bumps on first join, every rejoin,
     * and every world switch. */
    get joinGeneration(): number;
    /** Command packets waiting for a live session to retry on. */
    get pendingCommandCount(): number;
    /** Command packets dropped for good, with an error logged for each batch. */
    get droppedCommandCount(): number;
    /** Terminal protocol rejection: only a fresh client build can reconnect. */
    get isClientOutdated(): boolean;
    get serverUrl(): string | null;
    /**
     * Whether this exact packet object is still waiting in the command retry
     * queue. Together with the packet's absence from its intercept queue this
     * lets a caller prove a command was handed to an OPEN socket.
     */
    isPacketPendingSend: (packet: MessageProtocol) => boolean;
    /**
     * Trigger an immediate reconnect attempt, bypassing the periodic backoff.
     * Returns false when there is nothing to do: already connected, never
     * connected, or terminally rejected (outdated client build).
     */
    reconnectNow: () => boolean;
    get rtcConnected(): boolean;
    private onMessage;
    /**
     * Make an INIT whole before any intercept reads it: put a registry the
     * server left out back in, and keep a registry it sent. Returns false when
     * the INIT is not to be handled now: it waits for the kept registry to
     * finish loading, or it left out a registry this client does not hold and
     * the JOIN has been sent again without a digest (once).
     */
    private completeInitRegistry;
    /**
     * The registry digest a JOIN names: the text in hand, or the one storage
     * keeps, read back now (if it is not already being read) so an INIT that
     * leaves it out can wait for it. Null when neither is there.
     */
    private namedRegistryDigest;
    /**
     * Hand the network a block registry from elsewhere (an HTTP fetch made
     * while the page loaded, say) for the next JOIN to name, exactly as a
     * registry read back from storage is. The digest must be the one the
     * server gave with that text; the network never computes one.
     *
     * Taken only while it can still serve a JOIN: before one is sent, it
     * replaces whatever storage had brought back (a fetch answers for the
     * server's registry now, storage for an earlier one); with a JOIN in
     * flight, only the registry that JOIN named. Returns whether the network
     * now holds this registry.
     */
    offerRegistry: (entry: CachedRegistry | null | undefined) => boolean;
    /**
     * The registry this client holds for its next INIT, parsed now, once,
     * instead of when that INIT arrives. An INIT that leaves the registry out
     * is then completed with these very objects, so anything built from them
     * ahead of it (the world loading its blocks early) is built from what the
     * INIT carries. Null while no registry is held, or when its text does not
     * parse. Call it before the INIT lands; the objects belong to that INIT.
     */
    parseHeldRegistry: () => ParsedRegistry | null;
    /**
     * Resolves with the registry this client holds once it holds one (read
     * back from storage or offered), or null after `timeoutMs`. Never rejects.
     */
    whenRegistryHeld: (timeoutMs: number) => Promise<CachedRegistry | null>;
    private wakeRegistryHeldWaiters;
    /**
     * Join again on a new socket. The server counts this session as joined
     * from its INIT on and streams the world behind it, so a JOIN repeated on
     * the same socket would have its INIT arrive behind that stream, where
     * nothing waiting for an INIT ever looks. A new socket starts a clean
     * session, and its open handler sends the JOIN.
     */
    private rejoinOnFreshSocket;
    /**
     * Hold an INIT that left out the registry still loading from storage until
     * the read lands (bounded), then handle it. Everything behind it stays
     * queued meanwhile, exactly as while the INIT itself was in flight.
     */
    private awaitKeptRegistry;
    /**
     * Open the registry store and, when it says it keeps a registry, start
     * reading it back right away: the first JOIN will name it.
     */
    private openRegistryStore;
    /** Read the kept registry back from storage, without holding anything up. */
    private readKeptRegistry;
    private forgetRegistry;
    private static encodeSync;
    private decodePriority;
    private decode;
    private startSyncInterval;
    private maybeRetryJoin;
    private clearSyncInterval;
    private createDecodeWorkerPool;
    private createPriorityDecodeWorker;
    private ensureDecodeWorkers;
    private terminateDecodeWorkers;
}
//# sourceMappingURL=index.d.ts.map