/**
 * Which frame an animated block face shows at a moment of a clock.
 *
 * A face animation is a loop of keyframes, each held for its own duration
 * and, when the animation fades, followed by a short crossfade into the
 * next. Read off a clock every client shares, two players looking at the
 * same water see the same frame; timers started at each page's atlas load
 * put every client somewhere else in the loop.
 */
/** One crossfade step lasts a 60Hz frame, the rate fades were tuned at. */
export declare const FACE_ANIMATION_FADE_STEP_MS: number;
export type FaceAnimationFrame = {
    /** The keyframe on screen, or fading out. */
    index: number;
    /** The keyframe fading in; equal to `index` while holding. */
    next: number;
    /**
     * 0 while holding; 1..fadeFrames through the crossfade, where the next
     * keyframe shows at `fadeStep / (fadeFrames + 1)`.
     */
    fadeStep: number;
};
/**
 * The frame at `timeMs` of a loop whose keyframes hold for `durationsMs`,
 * each followed by `fadeFrames` crossfade steps. Pure, so the same time
 * gives the same frame on every client.
 */
export declare function faceAnimationFrameAt(durationsMs: readonly number[], fadeFrames: number, timeMs: number, out?: FaceAnimationFrame): FaceAnimationFrame;
//# sourceMappingURL=face-animation-frame.d.ts.map