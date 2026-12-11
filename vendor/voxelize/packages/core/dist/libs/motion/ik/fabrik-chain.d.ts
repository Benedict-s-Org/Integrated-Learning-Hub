import * as THREE from "three/webgpu";
export interface FabrikSolveOptions {
    iterations: number;
    tolerance: number;
    maxBendAngle: number;
    baseDirection: THREE.Vector3 | null;
    baseMaxAngle: number;
    softStartRatio: number;
}
export declare class IkChain {
    readonly joints: THREE.Vector3[];
    readonly segmentLengths: number[];
    readonly totalLength: number;
    constructor(segmentLengths: number[]);
    setFromJointPositions(positions: readonly THREE.Vector3[]): void;
}
export declare function solveFabrik(chain: IkChain, base: THREE.Vector3, target: THREE.Vector3, options: FabrikSolveOptions): void;
//# sourceMappingURL=fabrik-chain.d.ts.map