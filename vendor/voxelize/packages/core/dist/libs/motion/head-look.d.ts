import type { HeadLookMotion } from "./angle-spring";
export declare const MAX_HEAD_YAW = 0.78;
export declare const MAX_HEAD_PITCH = 0.52;
export interface HeadLookResult {
    headYawDelta: number;
    headPitchDelta: number;
    smoothedHeadYaw: number;
    smoothedHeadPitch: number;
}
export declare function computeHeadLook(headLookTarget: [number, number, number] | undefined, entityX: number, entityY: number, entityZ: number, currentBodyDirectionY: number, newDirectionY: number, smoothedHeadYaw: number, smoothedHeadPitch: number, 
/** The head's springs: an eased turn on real time. Without it the head
 *  closes a fixed share of the gap every frame, which snaps. */
motion?: HeadLookMotion): HeadLookResult;
//# sourceMappingURL=head-look.d.ts.map