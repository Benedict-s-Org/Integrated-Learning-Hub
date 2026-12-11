import type { Chunk } from "../core/world/chunk";
import { MeshTransferBenchmarkResult, WorkerTransferStrategy } from "./worker-transfer";
export type MeshTransferBenchmarkOptions = {
    cx: number;
    cz: number;
    level?: number;
    warmupIterations?: number;
    measuredIterations?: number;
};
export type MeshTransferDispatch = (cx: number, cz: number, level: number) => Promise<{
    geometries: object[];
    serializeMs: number;
    workerMs: number;
    inputBytes: number;
    outputBytes: number;
} | null>;
export declare function runMeshTransferBenchmark(dispatch: MeshTransferDispatch, getChunk: (cx: number, cz: number) => Chunk | undefined, options: MeshTransferBenchmarkOptions): Promise<MeshTransferBenchmarkResult>;
export declare function getMeshTransferStatus(): {
    mode: import("./worker-transfer").WorkerTransferMode;
    strategy: WorkerTransferStrategy;
    isSharedArrayBufferAvailable: boolean;
    isCrossOriginIsolated: boolean;
    pool: import("./chunk-shared-pool").ChunkSharedPoolStats;
    stats: import("./worker-transfer").MeshWorkerTransferStats | Record<WorkerTransferStrategy, import("./worker-transfer").MeshWorkerTransferStats>;
};
//# sourceMappingURL=mesh-transfer-benchmark.d.ts.map