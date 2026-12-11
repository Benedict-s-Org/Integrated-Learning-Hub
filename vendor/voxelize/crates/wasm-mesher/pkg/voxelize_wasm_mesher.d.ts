/* tslint:disable */
/* eslint-disable */

export function init(): void;

export function mesh_chunk(input: any): any;

/**
 * Meshes a section and hands back the mesher's own arrays, number by
 * number: what the parity fixtures compare. A worker meshing for the screen
 * wants [`mesh_chunk_packed`], which copies a fraction of the input and
 * returns finished buffers.
 */
export function mesh_chunk_fast(chunks_data: Array<any>, min: Int32Array | number[], max: Int32Array | number[], chunk_size: number): any;

export function mesh_chunk_full(input: any): any;

/**
 * Meshes a section for the screen: `{ geometries, connectivity, timings }`
 * with every geometry already in the typed arrays the client uploads
 * (`pack_geometry`), each a buffer of its own for the worker to transfer.
 *
 * `chunks_data` is the nine chunks round the meshed one, as
 * `mesh_chunk_fast` takes them. Only the part of each a mesh can read (the
 * section and a margin) is copied out of them, so a call costs the section
 * rather than nine whole columns. `position_units` is the world's
 * `positionUnitsPerBlock`.
 */
export function mesh_chunk_packed(chunks_data: Array<any>, min: Int32Array | number[], max: Int32Array | number[], chunk_size: number, position_units: number): any;

/**
 * The ids of the blocks `mesh_chunk_packed` leaves in float attributes: the
 * ones the client sorts on its main thread (`isMainThreadSortedBlock`).
 * Every other block's geometry is packed compact.
 */
export function set_float_blocks(ids: Uint32Array | number[]): void;

export function set_registry(registry: any): void;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly init: () => void;
    readonly mesh_chunk: (a: any) => any;
    readonly mesh_chunk_fast: (a: any, b: number, c: number, d: number, e: number, f: number) => any;
    readonly mesh_chunk_full: (a: any) => any;
    readonly mesh_chunk_packed: (a: any, b: number, c: number, d: number, e: number, f: number, g: number) => any;
    readonly set_float_blocks: (a: number, b: number) => void;
    readonly set_registry: (a: any) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/** Decode a `data:` URI to bytes, including one embedded in an HTTP path. Returns null when `value` has no data URI. */
export function wasmBytesFromDataUri(value: string | URL | Request): Uint8Array | null;

/**
 * Data URIs (`data:application/wasm;base64,...` and other `data:` URIs) are
 * decoded to bytes in memory and are not fetched. If `module_or_path` is
 * {RequestInfo} or {URL} and is not a data URI, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
