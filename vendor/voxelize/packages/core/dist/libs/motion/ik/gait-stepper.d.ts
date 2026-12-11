import * as THREE from "three/webgpu";
export interface GaitProfile {
    stepTriggerDistance: number;
    emergencyTriggerRatio: number;
    verticalTriggerDistance: number;
    stepDuration: number;
    swingDutyFactor: number;
    minSwingDuration: number;
    stepHeight: number;
    stepArcSkew: number;
    stepLeadTime: number;
    maxFootRaise: number;
    maxFootDrop: number;
    groundProbeUp: number;
    reachTriggerRatio: number;
    settledDistance: number;
    stepCooldown: number;
    tuckRaise: number;
    tuckInwardRatio: number;
    groupOverlapPhase: number;
}
export declare function scaleGaitProfile(profile: GaitProfile, size: number): GaitProfile;
export type GroundHeightSampler = (x: number, y: number, z: number) => number | null;
export interface GaitReachInput {
    origins: readonly THREE.Vector3[];
    legLength: number;
    maxStepDistance: number;
}
export declare class GaitFoot {
    readonly group: number;
    readonly position: THREE.Vector3;
    readonly anchor: THREE.Vector3;
    readonly swingFrom: THREE.Vector3;
    readonly swingTo: THREE.Vector3;
    swingPhase: number;
    swingDuration: number;
    cooldown: number;
    isPlanted: boolean;
    isTucked: boolean;
    isInitialized: boolean;
    hasRevalidatedSwing: boolean;
    constructor(group: number);
}
export declare class GaitState {
    readonly feet: GaitFoot[];
    activeGroup: number;
    constructor(footGroups: readonly number[]);
    reset(): void;
}
export declare function updateGait(state: GaitState, profile: GaitProfile, homes: readonly THREE.Vector3[], velocity: THREE.Vector3, deltaSeconds: number, sampleGround: GroundHeightSampler, reach: GaitReachInput, ascentRise?: number): void;
export declare function sampleChassisGround(sampleGround: GroundHeightSampler, centerX: number, centerZ: number, probeStartY: number, maxGroundY: number, cosYaw: number, sinYaw: number, halfWidth: number, halfDepth: number): number | null;
export declare function clampLiftToClearance(lift: number, chassisBottomY: number, groundY: number | null, clearance: number): number;
export declare function computeBodySupport(state: GaitState, bodyX: number, bodyZ: number, maxTilt: number, minPlantedCount: number, outNormal: THREE.Vector3): number | null;
//# sourceMappingURL=gait-stepper.d.ts.map