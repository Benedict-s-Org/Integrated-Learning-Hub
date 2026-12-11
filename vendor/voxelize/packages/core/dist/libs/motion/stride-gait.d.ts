import type { Vector3 } from "three/webgpu";
export interface StrideGaitParams {
    strideLength: number;
    maxStrideHz: number;
    fullSwingSpeed: number;
    minSwingScale: number;
    gallopStrideBoost: number;
    gallopSpeedSpan: number;
    cadenceKnee: number;
    gallopReachBoost: number;
    turnRadius?: number;
}
export declare function strideGaitParamsForScale(bodyScale: number): StrideGaitParams;
export declare function strideGaitParamsForLeg(legLength: number, maxLegSwing: number): StrideGaitParams;
export declare function walkerCadenceCeilingHz(legLength: number): number;
export declare function walkerFullSwingSpeed(legLength: number): number;
export declare function strideGaitParamsForWalker(legLength: number, maxLegSwing: number): StrideGaitParams;
export declare function capCadenceHz(desiredHz: number, maxHz: number, knee: number): number;
export declare class StrideGait {
    phase: number;
    swingScale: number;
    gallopStretch: number;
    private params;
    private smoothedSpeed;
    private swingBase;
    private reach;
    private fittedLeg;
    private fittedSwing;
    get speedEstimate(): number;
    private lastSampleMs;
    private prevX;
    private prevZ;
    private hasPrev;
    private prevTargetX;
    private prevTargetZ;
    private hasPrevTarget;
    private prevYaw;
    private hasPrevYaw;
    private turnRate;
    get isTurning(): boolean;
    constructor(params: StrideGaitParams);
    setParams(params: StrideGaitParams): void;
    fitWalker(meshLegLength: number | null | undefined, size: number, maxLegSwing: number): void;
    update(position: Vector3, target?: Vector3, yaw?: number): number;
}
//# sourceMappingURL=stride-gait.d.ts.map