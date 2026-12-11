export interface PartBoxDims {
    width: number;
    height: number;
    depth: number;
}
export interface TexelDensity {
    texelsPerBlock: number;
    minFaceTexels: number;
}
export declare function faceWorldSize(face: number, dims: PartBoxDims): {
    u: number;
    v: number;
};
export declare function texelsForBlocks(blocks: number, density: TexelDensity): number;
export declare function faceTexelSize(face: number, dims: PartBoxDims, maxTexels: number, density: TexelDensity): {
    w: number;
    h: number;
};
export declare function partAtlasCellSize(partDims: PartBoxDims[], density: TexelDensity): number;
export type FacePainter = (ctx: CanvasRenderingContext2D, face: number, width: number, height: number) => void;
export declare function paintPartFacesAtDensity(atlasCtx: CanvasRenderingContext2D, cellSize: number, partIndex: number, dims: PartBoxDims, paintFace: FacePainter, density: TexelDensity): void;
//# sourceMappingURL=face-density.d.ts.map