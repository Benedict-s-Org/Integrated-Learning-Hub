export interface AttackMotionProfile {
    durationMs: number;
    windupEndFraction: number;
    strikeEndFraction: number;
    crouchDepth: number;
    hopHeight: number;
    lungeDistance: number;
    windupPitch: number;
    strikePitch: number;
    strikeHeadPitch: number;
}
export interface AttackMotionPose {
    lift: number;
    lunge: number;
    bodyPitch: number;
    headPitch: number;
    windupBlend: number;
    strikeBlend: number;
}
export declare class AttackMotion {
    private readonly profile;
    private lastSeq;
    private startedAtMs;
    readonly pose: AttackMotionPose;
    constructor(profile: AttackMotionProfile);
    observe(seq: number | undefined): void;
    get isActive(): boolean;
    update(nowMs: number): AttackMotionPose;
}
//# sourceMappingURL=attack-motion.d.ts.map