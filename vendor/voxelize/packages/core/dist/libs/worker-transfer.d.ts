export type WorkerTransferStrategy = "transfer" | "shared";
export type WorkerTransferMode = "auto" | WorkerTransferStrategy;
export type MeshWorkerTransferSample = {
    strategy: WorkerTransferStrategy;
    serializeMs: number;
    workerMs: number;
    totalMs: number;
    inputBytes: number;
    outputBytes: number;
    at: number;
};
export type MeshWorkerTransferStats = {
    strategy: WorkerTransferStrategy;
    jobCount: number;
    totalSerializeMs: number;
    totalWorkerMs: number;
    totalInputBytes: number;
    totalOutputBytes: number;
    recentSamples: MeshWorkerTransferSample[];
};
export type MeshTransferBenchmarkIteration = {
    serializeMs: number;
    workerMs: number;
    totalMs: number;
    inputBytes: number;
    outputBytes: number;
};
export type MeshTransferBenchmarkModeResult = {
    strategy: WorkerTransferStrategy;
    isSharedArrayBufferAvailable: boolean;
    warmupIterations: number;
    measuredIterations: number;
    iterations: MeshTransferBenchmarkIteration[];
    avgSerializeMs: number;
    avgWorkerMs: number;
    avgTotalMs: number;
    p50TotalMs: number;
    p95TotalMs: number;
    totalInputBytes: number;
    totalOutputBytes: number;
};
export type MeshTransferBenchmarkResult = {
    cx: number;
    cz: number;
    level: number;
    transfer: MeshTransferBenchmarkModeResult;
    shared: MeshTransferBenchmarkModeResult;
    speedup: number;
    serializeSpeedup: number;
};
export type WorkerTransferConfig = {
    mode: WorkerTransferMode;
    maxRecentSamples: number;
};
export declare class WorkerTransfer {
    private static config;
    private static forcedStrategy;
    private static statsByStrategy;
    static configure(config: Partial<WorkerTransferConfig>): void;
    static getMode(): WorkerTransferMode;
    static isSharedArrayBufferAvailable(): boolean;
    static getStrategy(): WorkerTransferStrategy;
    static setStrategy(strategy: WorkerTransferStrategy): void;
    static getStats(strategy?: WorkerTransferStrategy): MeshWorkerTransferStats | Record<WorkerTransferStrategy, MeshWorkerTransferStats>;
    static resetStats(): void;
    static recordSample(sample: MeshWorkerTransferSample): void;
    static summarizeIterations(strategy: WorkerTransferStrategy, warmupIterations: number, measuredIterations: MeshTransferBenchmarkIteration[]): MeshTransferBenchmarkModeResult;
    static buildComparison(cx: number, cz: number, level: number, transfer: MeshTransferBenchmarkModeResult, shared: MeshTransferBenchmarkModeResult): MeshTransferBenchmarkResult;
    private static emptyStats;
    private static percentile;
}
//# sourceMappingURL=worker-transfer.d.ts.map