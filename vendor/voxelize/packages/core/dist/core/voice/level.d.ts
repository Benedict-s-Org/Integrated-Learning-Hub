/** The quietest sound a level tells apart from silence, in dBFS. */
export declare const VOICE_LEVEL_FLOOR_DB = -60;
/** Root mean square of a block of samples in -1..1. */
export declare function rms(samples: ArrayLike<number>): number;
/**
 * A loudness in 0..1 from an RMS amplitude: 0 at {@link VOICE_LEVEL_FLOOR_DB}
 * and below, 1 at full scale, linear in decibels between. Decibels are how
 * loudness is heard, so a meter and a threshold drawn on this scale move
 * evenly from a whisper to a shout.
 */
export declare function levelFromRms(amplitude: number): number;
/** The dBFS a level in 0..1 stands for. */
export declare function levelToDb(level: number): number;
/**
 * A level that rises at once and falls slowly, the way a meter reads: a
 * syllable shows the moment it is spoken and the bar does not flicker to
 * zero between two of them.
 */
export declare class VoiceLevelMeter {
    private releasePerSecond;
    /** The current reading, 0..1. */
    value: number;
    /**
     * @param releasePerSecond How much of the scale the reading may fall in a
     * second.
     */
    constructor(releasePerSecond?: number);
    /** Take a new level measured `elapsedMs` after the previous one. */
    push(level: number, elapsedMs: number): number;
    /** Let the reading fall for `elapsedMs` with nothing new measured. */
    decay(elapsedMs: number): number;
    reset(): void;
}
//# sourceMappingURL=level.d.ts.map