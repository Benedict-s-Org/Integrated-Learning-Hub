export type VoicePlayoutOptions = {
    /** The delay a quiet connection settles at, in seconds. */
    minDelay: number;
    /** The delay is never grown past this, in seconds. */
    maxDelay: number;
    /**
     * How far ahead of the clock audio may be queued before a frame is
     * dropped to catch up, in seconds on top of the current delay.
     */
    maxLead: number;
    /** How long without an underrun before the delay is eased down, in seconds. */
    calmBeforeShrink: number;
};
export declare const DEFAULT_VOICE_PLAYOUT: VoicePlayoutOptions;
/**
 * Decides when each decoded frame of one speaker starts playing.
 *
 * Frames arrive in bursts (the network, a busy main thread) and must leave
 * as an unbroken stream, so each one is queued a short delay ahead of the
 * clock and the next starts exactly where it ends. When the queue runs dry
 * in the middle of an utterance the delay was too short for this
 * connection: it grows, and eases back once things have been calm. When a
 * burst puts the queue too far ahead, frames are dropped until it is back,
 * so a conversation never drifts seconds behind.
 */
export declare class VoicePlayout {
    /** How many times the queue ran dry mid-utterance. */
    underruns: number;
    /** Frames dropped to catch up with the clock. */
    droppedFrames: number;
    private options;
    private delay;
    /** When the last queued frame ends; nothing queued before the first. */
    private playhead;
    private lastUnderrunAt;
    private lastShrinkAt;
    constructor(options?: Partial<VoicePlayoutOptions>);
    /** The delay new utterances currently start with, in seconds. */
    get currentDelay(): number;
    /**
     * When a frame `duration` seconds long that was decoded at clock time
     * `now` should start, or `null` to drop it. `lostBefore` frames were lost
     * ahead of it and leave that much silence.
     */
    schedule(now: number, duration: number, lostBefore?: number): number | null;
    /** Forget the queue: the next frame starts a new utterance. */
    reset(): void;
}
//# sourceMappingURL=playout.d.ts.map