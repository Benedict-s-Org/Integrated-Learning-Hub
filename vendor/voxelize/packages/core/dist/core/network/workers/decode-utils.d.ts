export declare function tryParseJSON(str: string): unknown;
/**
 * A `json` payload at least this long (UTF-16 units) is handed to the main
 * thread still as a string instead of being parsed inside the decode worker.
 *
 * Structured-cloning a parsed object tree costs a serialize pass in the
 * worker plus a deserialize pass on the receiver — for the INIT packet
 * (~7 MB of block definitions) that is 3-4x the cost of one `JSON.parse`,
 * and the receiver-side half lands on the main thread anyway. A string
 * crosses the boundary as a memcpy, so the receiver pays exactly one parse.
 * Small payloads keep parsing in the worker where it is free.
 */
export declare const RAW_JSON_HANDOFF_MIN_LENGTH: number;
/**
 * Parse a `json` field that {@link decodeMessage} deliberately left as a
 * string (see {@link RAW_JSON_HANDOFF_MIN_LENGTH}). Idempotent on already
 * parsed payloads.
 */
export declare function finishRawJson(message: Record<string, unknown>): void;
type DecodedMotion = {
    position: [number, number, number];
    direction?: [number, number, number];
    rigidBody?: {
        isInFluid: boolean;
        fluidRatio: number;
    };
    targetPosition?: [number, number, number];
};
type MotionBytesLike = Uint8Array | ArrayBufferView | ArrayBuffer | number[] | null | undefined;
/**
 * Coerce whatever byte container the protobuf runtime hands us into a
 * Uint8Array. Depending on the environment (worker realms, Node Buffers,
 * JSON round-trips) the `motion` field may arrive as a different
 * ArrayBufferView, a raw ArrayBuffer, or a plain byte array — an
 * `instanceof Uint8Array` check silently drops all of those, which would
 * leave a compact-protocol client without any position stream.
 */
export declare function coerceMotionBytes(value: MotionBytesLike): Uint8Array | null;
/**
 * Normalize an entity's wire `motion` field in place: coerce the byte
 * container, decode it, and FAIL SAFE — when the payload is absent, empty,
 * or undecodable, the field is removed entirely so the update degrades to
 * its metadata (or a keep-alive), never to an apply with a half-decoded or
 * missing position.
 */
export declare function normalizeEntityMotion(entity: Record<string, unknown>): void;
/**
 * Decode a versioned compact motion payload (kept in byte-for-byte sync with
 * `server/world/replication/motion.rs`). Returns undefined for unknown
 * versions or truncated payloads, in which case the update degrades to a
 * keep-alive instead of corrupting entity state.
 */
export declare function decodeMotion(payload: Uint8Array): DecodedMotion | undefined;
export declare function decodeMessage(buffer: Uint8Array, transferables: ArrayBuffer[]): Record<string, unknown>;
/**
 * Decode every packet of a job on its own. A packet that will not decode
 * comes back as `null` in its slot (and goes to `onError`), so the packets
 * beside it still arrive: one garbled packet used to throw the whole job,
 * and once its retries ran out every chunk in that job was lost with it.
 */
export declare function decodeMessages(buffers: Array<ArrayBuffer | Uint8Array>, transferables: ArrayBuffer[], onError?: (error: unknown, buffer: Uint8Array) => void): Array<Record<string, unknown> | null>;
export {};
//# sourceMappingURL=decode-utils.d.ts.map