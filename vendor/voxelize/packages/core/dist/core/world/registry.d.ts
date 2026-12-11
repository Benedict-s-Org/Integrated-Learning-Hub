import { Block } from ".";
export declare class Registry {
    blocksByName: Map<string, Block>;
    blocksById: Map<number, Block>;
    nameMap: Map<string, number>;
    idMap: Map<number, string>;
    /**
     * @hidden
     */
    constructor();
    serialize(): string;
    /**
     * Decodes what {@link Registry.serialize} produced into plain block
     * entries, keyed both ways with shared block objects. Workers that keep
     * their own block tables (the wasm mesher) read this directly;
     * {@link Registry.deserialize} wraps it into a `Registry`.
     */
    static parseSerialized(data: SerializedRegistry): ParsedRegistry;
    static deserialize(data: SerializedRegistry): Registry;
}
/**
 * The wire form of a registry: a JSON string (what `serialize` returns) or,
 * for tests and in-process callers, the already-parsed payload.
 */
export type SerializedRegistry = string | SerializedRegistryPayload;
export type SerializedRegistryPayload = {
    version: number;
    blocksById: [number, any][];
    nameMap: [string, number][];
    idMap: [number, string][];
};
export type ParsedRegistry = {
    blocksById: [number, any][];
    blocksByName: [string, any][];
    nameMap: [string, number][];
    idMap: [number, string][];
};
//# sourceMappingURL=registry.d.ts.map