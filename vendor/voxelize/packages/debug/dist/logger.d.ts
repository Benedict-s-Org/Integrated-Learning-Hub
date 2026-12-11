export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogEntry = {
    id: number;
    at: number;
    level: LogLevel;
    source: string;
    message: string;
    data?: unknown;
};
export type LoggerOptions = {
    maxEntries?: number;
    defaultSource?: string;
};
type Listener = (entry: LogEntry) => void;
export declare class Logger {
    private buffer;
    private maxEntries;
    private nextId;
    private readonly defaultSource;
    private listeners;
    private paused;
    constructor(options?: LoggerOptions);
    debug: (message: string, data?: unknown, source?: string) => void;
    info: (message: string, data?: unknown, source?: string) => void;
    warn: (message: string, data?: unknown, source?: string) => void;
    error: (message: string, data?: unknown, source?: string) => void;
    subscribe(listener: Listener): () => void;
    snapshot(): readonly LogEntry[];
    clear: () => void;
    setMaxEntries(n: number): void;
    setPaused(value: boolean): void;
    isPaused(): boolean;
    private push;
}
export {};
//# sourceMappingURL=logger.d.ts.map