/** One frame handed back by the buffer, in the order it was spoken. */
export type OrderedVoiceFrame<T> = {
    seq: number;
    frame: T;
    /** How many frames before this one never arrived. */
    lostBefore: number;
};
export type VoiceJitterBufferOptions = {
    /**
     * How long a frame waits for a missing one before it to turn up. The
     * unreliable lane reorders by a packet or two; past this the missing
     * frame is counted lost and playback moves on.
     */
    maxHoldMs: number;
    /** Past this many waiting frames the oldest gap is given up at once. */
    maxFrames: number;
    /**
     * A frame this far from the one expected is not late or early: its
     * speaker started counting again (a reload, a new microphone).
     */
    resetDistance: number;
};
export declare const DEFAULT_VOICE_JITTER: VoiceJitterBufferOptions;
/**
 * Puts one speaker's frames back in the order they were spoken.
 *
 * Voice arrives on a lane that may drop, repeat or reorder packets. Each
 * frame carries its speaker's counter; this holds a frame that arrived
 * ahead of a missing one for a moment, releases everything in order, drops
 * what arrives after its turn has passed, and says how many frames each
 * gap lost so playback can leave the right amount of silence.
 */
export declare class VoiceJitterBuffer<T> {
    /** Frames dropped because they arrived after their place was played. */
    lateFrames: number;
    /** Frames that never arrived in time. */
    lostFrames: number;
    private options;
    private held;
    private expected;
    constructor(options?: Partial<VoiceJitterBufferOptions>);
    get size(): number;
    /** Take a frame that arrived at `nowMs`. */
    push(seq: number, frame: T, nowMs: number): void;
    /** Every frame whose turn has come by `nowMs`, in order. */
    drain(nowMs: number): OrderedVoiceFrame<T>[];
    /**
     * Everything still held, in order, gaps or not, leaving the buffer empty:
     * the utterance is over and no missing frame is coming.
     */
    flush(): OrderedVoiceFrame<T>[];
    /** Forget everything: the next frame pushed starts a new stream. */
    reset(): void;
}
//# sourceMappingURL=jitter-buffer.d.ts.map