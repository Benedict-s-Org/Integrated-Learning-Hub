/** How the microphone decides when to send. */
export type VoiceActivation = "push-to-talk" | "open-mic";
export type VoiceGateOptions = {
    activation: VoiceActivation;
    /**
     * Open mic only: the level (0..1, see `levelFromRms`) a frame must reach
     * to open the gate.
     */
    threshold: number;
    /**
     * Open mic only: how long the gate stays open after the last frame over
     * the threshold. Speech dips under any threshold between words; without
     * this the end of every word is cut.
     */
    holdMs: number;
    /**
     * Push-to-talk only: how long the gate stays open after the key comes
     * up. A finger leaves the key a little before the last syllable ends.
     */
    releaseMs: number;
};
export declare const DEFAULT_VOICE_GATE: VoiceGateOptions;
export type VoiceGateStep = {
    /** Whether this frame is sent. */
    isOpen: boolean;
    /** The gate opened on this frame: an utterance starts. */
    didOpen: boolean;
    /** The gate closed on this frame: the previous frame was the last. */
    didClose: boolean;
};
/**
 * Decides, one captured frame at a time, whether the microphone is sending.
 * Pure: it is told the frame's level and the time, and keeps no clock.
 */
export declare class VoiceGate {
    options: VoiceGateOptions;
    /** A closed switch in front of everything: nothing passes while muted. */
    isMuted: boolean;
    /** Whether the talk key is down (push-to-talk). */
    isKeyHeld: boolean;
    /** Open whatever the level or the key says (the microphone test). */
    isForcedOpen: boolean;
    private isOpen;
    private lastLoudAt;
    private keyReleasedAt;
    private wasKeyHeld;
    constructor(options?: Partial<VoiceGateOptions>);
    get isSending(): boolean;
    /** Take one frame's `level` (0..1) captured at `nowMs`. */
    step(level: number, nowMs: number): VoiceGateStep;
    /** Close at once, forgetting any tail still running. */
    reset(): void;
    private wantsOpen;
}
//# sourceMappingURL=gate.d.ts.map