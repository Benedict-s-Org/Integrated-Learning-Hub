import * as THREE from "three/webgpu";
export interface TwoBoneIkLimb {
    upperLength: number;
    lowerLength: number;
    minBendAngle: number;
    maxBendAngle: number;
    softStartRatio: number;
}
export declare function solveTwoBoneIk(root: THREE.Vector3, target: THREE.Vector3, pole: THREE.Vector3, limb: TwoBoneIkLimb, outMid: THREE.Vector3, outEnd: THREE.Vector3): void;
export declare function softenReach(distance: number, maxReach: number, softStartRatio: number): number;
//# sourceMappingURL=two-bone-ik.d.ts.map