/** A point or direction in world space. */
export type VoiceVec3 = readonly [number, number, number];
/** Where one speaker is heard from, and how. */
export type VoicePlacement = {
    /** Final linear gain: distance falloff times the player's own volume for them. */
    gain: number;
    /** Where the voice comes from; `null` plays it in the head, undirected. */
    position: VoiceVec3 | null;
    /** How much is in the way, 0 (clear) to 1 (a wall): duller and quieter. */
    muffle: number;
};
/** The ear voices are heard from. */
export type VoiceListener = {
    position: VoiceVec3;
    forward: VoiceVec3;
    up: VoiceVec3;
};
/** Where decoded voices go. The page's is {@link WebAudioVoiceSink}. */
export interface VoiceSink {
    /** The output clock, in seconds. */
    now(): number;
    /** Queue `samples` of one speaker to start at `when` on the clock. */
    play(speakerId: string, samples: Float32Array, sampleRate: number, when: number): void;
    place(speakerId: string, placement: VoicePlacement): void;
    setListener(listener: VoiceListener): void;
    /** The volume of all voices together; 1 is as spoken, above it is a boost. */
    setVolume(volume: number): void;
    /** Free everything kept for a speaker who went quiet. */
    remove(speakerId: string): void;
    /**
     * Start the output if the browser is holding it (a context made before
     * the page's first click starts suspended). Call from a click or a key.
     */
    resume?(): void;
    dispose(): void;
}
export type WebAudioVoiceSinkOptions = {
    /** Where voices are mixed into. Defaults to the context's destination. */
    destination?: AudioNode;
    /**
     * Whether the sink moves the context's listener itself. Off for an app
     * that already drives it (a `THREE.AudioListener` on the camera does).
     */
    managesListener?: boolean;
    /** `HRTF` (default) places a voice all around the head; `equalpower` is cheaper. */
    panningModel?: PanningModelType;
};
/**
 * Voices through Web Audio: each speaker has a gain, a low-pass for walls
 * and a panner, and all of them meet in one volume control.
 */
export declare class WebAudioVoiceSink implements VoiceSink {
    private context;
    private master;
    private speakers;
    private managesListener;
    private panningModel;
    private ear;
    constructor(context: AudioContext, options?: WebAudioVoiceSinkOptions);
    now(): number;
    play(speakerId: string, samples: Float32Array, sampleRate: number, when: number): void;
    place(speakerId: string, placement: VoicePlacement): void;
    setListener({ position, forward, up }: VoiceListener): void;
    setVolume(volume: number): void;
    resume(): void;
    remove(speakerId: string): void;
    dispose(): void;
    private nodesOf;
}
//# sourceMappingURL=sink.d.ts.map