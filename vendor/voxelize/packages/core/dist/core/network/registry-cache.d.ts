/**
 * The server's block registry, kept between joins and page loads.
 *
 * The registry is the bulk of every INIT (megabytes of block definitions
 * against kilobytes of everything else) and the same for every world of a
 * server until the server's blocks change. The server names it by a digest
 * on every INIT (`registryDigest`); a client that kept the registry text
 * from an earlier INIT sends that digest on JOIN, and an INIT answering a
 * matching digest leaves the blocks out (`registryCached: true`). The client
 * then puts its kept copy back before anything else reads the INIT, so every
 * consumer sees the same INIT either way.
 *
 * What is kept is the registry's JSON text exactly as it was received, never
 * a parsed copy: `World.initialize` mutates the block objects it is handed.
 *
 * Reading megabytes back from storage can take a while on a busy page, so
 * the JOIN never waits for it: the store also keeps the digest where it can
 * be read synchronously, the JOIN names that digest at once, and only an
 * INIT that left the registry out waits (bounded) for the read to land. The
 * read itself runs in a worker: storage answers in milliseconds, but a game
 * page's main thread is busiest exactly while it starts, and every step of
 * a main-thread read (open, match, read the body) queues behind that work.
 */
/** INIT key naming the registry the server sent or left out. */
export declare const INIT_REGISTRY_DIGEST_KEY = "registryDigest";
/** INIT key: `true` when the server left the registry out for a JOIN that
 * named the same digest. */
export declare const INIT_REGISTRY_CACHED_KEY = "registryCached";
/** INIT key on a full INIT: the registry text's length in UTF-16 units. */
export declare const INIT_REGISTRY_LENGTH_KEY = "registryBlocksLength";
export type CachedRegistry = {
    digest: string;
    /** `blocks` as JSON text, never parsed or mutated in place. */
    blocks: string;
};
/** A held registry's text parsed once, for the one INIT it will complete:
 * whoever builds from these objects before that INIT (the world loading its
 * registry early) builds from exactly what the INIT will carry. */
export type ParsedRegistry = {
    digest: string;
    blocks: Record<string, unknown>;
};
/** Whether `value` is a usable registry entry: a digest and non-empty text. */
export declare const isRegistryEntry: (value: unknown) => value is CachedRegistry;
export type RegistryStore = {
    /**
     * The digest of the registry the store holds, read synchronously from a
     * hint written next to it. A hint can outlive its entry (storage cleared
     * in part); {@link RegistryStore.read} is the truth.
     */
    peekDigest: () => string | null;
    /** The registry kept by an earlier page load, or null. Never rejects. */
    read: () => Promise<CachedRegistry | null>;
    /** Keep this registry for the next page load, replacing the last one.
     * Resolves whether it was kept; never rejects. */
    write: (entry: CachedRegistry) => Promise<boolean>;
    /** Forget the kept registry. */
    clear: () => Promise<void>;
};
export type RegistryBackend = Omit<RegistryStore, "peekDigest">;
/**
 * The registry text inside a full INIT's JSON text, cut out without parsing
 * or re-serializing it. The server frames it as `{"blocks":<registry>,
 * "registryDigest":"<digest>",...`, so the cut is exact when the digest key
 * sits right where the length says the registry ends. Null when the text is
 * not framed that way: the caller then simply does not keep it.
 */
export declare function registryTextFromInit(initText: string, length: unknown, digest: string): string | null;
export type RegistryResolution = 
/** The INIT carries its registry (spliced back in when it was left out). */
{
    kind: "ready";
    keep: CachedRegistry | null;
}
/** The INIT left the registry out and this client does not hold it. */
 | {
    kind: "missing";
    digest: string;
};
/**
 * Make an INIT whole before anything reads it. `json` is the parsed INIT
 * payload, `initText` its JSON text when it arrived as text (large INITs do),
 * and `held` the registry this client named on JOIN, if any.
 *
 * On an INIT the server sent in full, returns the registry to keep (cut out
 * of `initText`, or serialized from the still-pristine parsed blocks when the
 * INIT was small enough to arrive parsed), or null when there is nothing new
 * to keep.
 *
 * `parsed`, when given, is `held` already parsed (ahead of the INIT, so work
 * built from it could start early): an INIT that left the registry out is
 * completed with exactly that object instead of a second parse.
 */
export declare function resolveInitRegistry(json: Record<string, unknown>, initText: string | null, held: CachedRegistry | null, parsed?: ParsedRegistry | null): RegistryResolution;
/**
 * Where the registry is kept: Cache Storage where it exists (secure
 * contexts: https and localhost; its open/match/read is the simplest and
 * cheapest path), IndexedDB elsewhere, nowhere without either. Pages and
 * workers of one origin pick the same one.
 */
export declare function createRegistryBackend(): RegistryBackend | null;
declare const REGISTRY_READ_REPLY = "voxelize:registry";
type RegistryReadReply = {
    kind: typeof REGISTRY_READ_REPLY;
    entry: CachedRegistry | null;
};
/** Whether a worker message asks for the kept registry. */
export declare function isRegistryReadRequest(data: unknown): boolean;
/** Worker side: read the kept registry and post it back to the page. */
export declare function answerRegistryRead(post: (reply: RegistryReadReply) => void): Promise<void>;
/**
 * Page side: read the kept registry through `worker` (one that answers
 * {@link isRegistryReadRequest} with {@link answerRegistryRead}). Resolves
 * null when it does not answer within `timeoutMs` or errors; never rejects.
 */
export declare function readRegistryInWorker(worker: Worker, timeoutMs: number): Promise<CachedRegistry | null>;
/** A backend plus the synchronous digest hint, kept in step with it. */
export declare function withDigestHint(backend: RegistryBackend): RegistryStore;
/**
 * The registry store in Cache Storage: one response holding the registry
 * text, its digest in a header. Best effort like the IndexedDB store.
 */
export declare function createCacheStorageRegistryStore(cacheName?: string): RegistryBackend | null;
/**
 * The registry store in IndexedDB: one entry, the last registry this origin
 * received. Best effort throughout: when IndexedDB is missing, blocked or
 * failing, reads answer null and writes do nothing, and a join simply asks
 * for the full registry. Returns null where IndexedDB does not exist.
 */
export declare function createIndexedDbRegistryStore(dbName?: string): RegistryBackend | null;
export {};
//# sourceMappingURL=registry-cache.d.ts.map