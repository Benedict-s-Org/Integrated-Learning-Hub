/**
 * How a voice loses volume with distance.
 */
export type VoiceFalloff = {
    /** Up to this distance a voice plays at full volume. */
    fullVolumeDistance: number;
    /**
     * At and past this distance a voice is silent. A world's
     * `voiceRange` option: the server delivers a little further than this, so
     * the fade always finishes before delivery stops.
     */
    range: number;
    /**
     * Where the closing fade starts, as a fraction of `range`. Defaults to
     * {@link DEFAULT_VOICE_FADE_START}.
     */
    fadeStart?: number;
};
/** A voice is at full volume this close, in blocks. */
export declare const DEFAULT_VOICE_FULL_VOLUME_DISTANCE = 4;
/** The closing fade covers the outer half of the range. */
export declare const DEFAULT_VOICE_FADE_START = 0.5;
/**
 * The volume (0..1) of a voice `distance` away.
 *
 * Inside `fullVolumeDistance` it is 1. Past it the voice falls as the
 * inverse of the distance, the way a real one does, which is what makes far
 * sound far: half as loud at twice the distance. An inverse curve never
 * reaches zero, and a voice that stops at a hard edge sounds cut off, so
 * over the outer part of the range a smooth window takes it the rest of the
 * way: the gain and its slope both reach zero at `range`, with no step
 * anywhere along the way.
 */
export declare function voiceFalloffGain(distance: number, falloff: VoiceFalloff): number;
//# sourceMappingURL=falloff.d.ts.map