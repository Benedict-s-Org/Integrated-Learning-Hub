type StorageValue = string | number | boolean | null | StorageValue[] | {
    [key: string]: StorageValue;
};
type StorageDocument = Record<string, StorageValue>;
export type StorageOptions = {
    key: string;
    debounceMs?: number;
    legacyKeys?: string[];
};
/** A storage handle plus the prefix a component writes its keys under. */
export type StorageScope = {
    storage: DebugStorage;
    basePath: string;
};
export declare class DebugStorage {
    private readonly key;
    private readonly debounceMs;
    private document;
    private writeTimer;
    private listeners;
    private isAvailable;
    constructor(options: StorageOptions);
    /** Writes what is pending and stops listening for the page to unload. A
     * storage that is dropped without this leaves its unload listener, and
     * itself, behind for the life of the page. */
    dispose(): void;
    get(path: string): StorageValue | undefined;
    getOr<T extends StorageValue>(path: string, fallback: T): T;
    set(path: string, value: StorageValue): void;
    delete(path: string): void;
    subscribe(listener: (doc: Readonly<StorageDocument>) => void): () => void;
    snapshot(): Readonly<StorageDocument>;
    flush: () => void;
    private scheduleWrite;
    private write;
    private load;
    private notify;
    private checkAvailable;
}
export {};
//# sourceMappingURL=storage.d.ts.map