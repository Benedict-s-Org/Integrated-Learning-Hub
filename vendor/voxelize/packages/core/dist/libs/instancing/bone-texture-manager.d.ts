import * as THREE from "three/webgpu";
export declare class BoneTextureManager {
    private texture;
    private data;
    private halves;
    private width;
    private height;
    private bonesPerInstance;
    private maxInstances;
    private freeSlots;
    private usedSlots;
    private dirtyMinPixel;
    private dirtyMaxPixel;
    constructor(maxInstances: number, bonesPerInstance: number);
    private markDirty;
    private fillIdentity;
    private setIdentityMatrix;
    private setMatrixData;
    allocate(): number;
    free(slot: number): void;
    setBoneMatrix(instanceIndex: number, boneIndex: number, matrix: THREE.Matrix4): void;
    upload(renderer: THREE.Renderer): void;
    getTexture(): THREE.DataTexture;
    getWidth(): number;
    getHeight(): number;
    getBonesPerInstance(): number;
    getActiveCount(): number;
    dispose(): void;
}
//# sourceMappingURL=bone-texture-manager.d.ts.map