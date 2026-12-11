/** Captured before initialization mutates faces and UVs. Only runs on INIT.
 * Rust maps can arrive in any order; geometry array order remains meaningful.
 * Keep two independent 32-bit accumulators instead of retaining the large
 * serialized registry for the lifetime of every world.
 *
 * A server that names its block registry by digest (`registryDigest`, a
 * digest of the exact registry text, stable across restarts of an unchanged
 * registry) stands in for the blocks: hashing every block definition again
 * cost the main thread ~170 ms per INIT, for an answer the server already
 * gave. Items and the chunk shape are hashed either way.
 *
 * The two forms never compare equal, so pass the signature this one will be
 * compared with as `previous`: the digest form is used only when `previous`
 * is of the digest form too (or there is none). Against a block hash (the
 * server before had no digest) the blocks are hashed, so a core that starts
 * sending the digest with the same blocks is not a definition change; the
 * network puts a left-out registry back before anything reads the INIT, so
 * the blocks are there. The reverse (a digest before, none now) cannot be
 * compared: the earlier blocks were never hashed.
 */
export declare function worldDefinitionSignature(data: {
    blocks?: Record<string, unknown>;
    items?: unknown;
    options: {
        chunkSize?: number;
        maxHeight?: number;
        subChunks?: number;
    };
    registryDigest?: unknown;
}, previous?: string | null): string;
//# sourceMappingURL=definition-signature.d.ts.map