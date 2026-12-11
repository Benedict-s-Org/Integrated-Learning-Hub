export type ChunkRequestCandidate = {
    cx: number;
    cz: number;
    distanceSquared: number;
    isInView: boolean;
};
export declare function compareChunkRequestPriority(a: ChunkRequestCandidate, b: ChunkRequestCandidate): number;
//# sourceMappingURL=chunk-requests.d.ts.map