import * as THREE from "three/webgpu";
export interface ChainBinding {
    boneIndices: readonly number[];
    restJoints: readonly THREE.Vector3[];
    restDirections: readonly THREE.Vector3[];
}
export declare function createChainBinding(boneIndices: readonly number[], restJoints: readonly THREE.Vector3[]): ChainBinding;
export type BoneMatrixWriter = (boneIndex: number, boneMatrix: THREE.Matrix4) => void;
export declare function writeChainBones(binding: ChainBinding, joints: readonly THREE.Vector3[], writeBone: BoneMatrixWriter): void;
//# sourceMappingURL=bone-chain-binding.d.ts.map