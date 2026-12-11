import { MessageProtocol } from "@voxelize/protocol";
import { NetIntercept } from "../network";
import { VoiceCaptureFactory, VoiceCaptureProblem } from "./capture";
import { VoiceDecoderFactory, VoiceEncoderFactory } from "./codec";
import { VoiceActivation } from "./gate";
import { VoiceListener, VoiceSink, VoiceVec3 } from "./sink";
import { VoiceStreamOptions } from "./stream";
/** What the microphone is up to. */
export type VoiceMicStatus = 
/** Not asked for: voice is off, or on for listening only. */
"none"
/** Waiting on the browser (the permission prompt, the device). */
 | "starting"
/** Open and feeding the gate. */
 | "ready" | VoiceCaptureProblem;
/** Everything a UI needs to draw the player's own voice controls. */
export type VoiceChatState = {
    /**
     * The world's voice range in blocks: where a voice reaches silence.
     * `null` when the world has no voice (or has not said yet).
     */
    range: number | null;
    /** Whether this browser can encode, decode and capture voice. */
    isSupported: boolean;
    /** Whether the player turned voice on. Off, nothing is sent or received. */
    isEnabled: boolean;
    micStatus: VoiceMicStatus;
    activation: VoiceActivation;
    /** Open-mic threshold, 0..1 on the meter's scale. */
    threshold: number;
    isMicMuted: boolean;
    /** Voice stays on but nothing is heard, and nothing is sent. */
    isDeafened: boolean;
    /** Whether the microphone is being sent right now. */
    isTransmitting: boolean;
    /** Whether the player is hearing their own microphone (and nobody else is). */
    isTesting: boolean;
    /** The chosen microphone; `null` is the browser's default. */
    inputDeviceId: string | null;
    /** Volume of all voices together; 1 is as spoken. */
    volume: number;
};
/** One player currently heard. */
export type VoiceSpeaker = {
    id: string;
    /** Loudness of what is playing right now, 0..1. */
    level: number;
    /** Blocks from the listener; `null` when their position is not known. */
    distance: number | null;
    /** The falloff applied for that distance, 0..1. */
    falloff: number;
};
/** Counters since the voice chat was made, for a debug overlay or a bug report. */
export type VoiceChatStats = {
    /** Frames of the player's own voice handed to the network. */
    framesSent: number;
    /** Frames of other players' voices that reached this client. */
    framesReceived: number;
    /** One entry per speaker currently kept, heard right now or not. */
    streams: {
        id: string;
        /** Milliseconds since their last frame arrived. */
        silentForMs: number;
        /** Frames that arrived after their place had been played. */
        lateFrames: number;
        /** Frames that never arrived in time. */
        lostFrames: number;
        /** Frames dropped to catch up after a burst. */
        droppedFrames: number;
        /** Times the queue ran dry in the middle of an utterance. */
        underruns: number;
        /** Frames the decoder would not take. */
        decodeErrors: number;
        /** The playout delay new utterances start with, in seconds. */
        delay: number;
    }[];
};
export type VoiceChatOptions = {
    /**
     * The context voices play on, or a function that returns it when voice is
     * first turned on (a context made before a click starts suspended).
     * Defaults to a new one.
     */
    audioContext?: AudioContext | (() => AudioContext);
    /** Where voices are mixed into. Defaults to the context's destination. */
    destination?: AudioNode | (() => AudioNode);
    /**
     * Whether voice moves the context's listener from {@link VoiceChat.update}.
     * Off when something else already does (a `THREE.AudioListener` on the
     * camera). Defaults to `true`.
     */
    managesListener?: boolean;
    /** A voice is at full volume this close, in blocks. Defaults to 4. */
    fullVolumeDistance?: number;
    /** A speaker heard nothing from for this long is forgotten. Defaults to 10 s. */
    speakerIdleMs?: number;
    stream?: VoiceStreamOptions;
    /** Replace the platform pieces (tests, or another codec). */
    createSink?: () => VoiceSink;
    createEncoder?: VoiceEncoderFactory;
    createDecoder?: VoiceDecoderFactory;
    createCapture?: VoiceCaptureFactory;
    isSupported?: () => boolean;
    now?: () => number;
};
/** The speaker id of the player's own voice while they test their microphone. */
export declare const VOICE_LOOPBACK_ID = "\0voice-loopback";
/**
 * Proximity voice for a world that has it (`WorldConfig::voice_range` on
 * the server).
 *
 * Register it on the network, call {@link enable} from a click, and call
 * {@link update} every frame with the ear and a way to find a speaker:
 *
 * ```ts
 * const voice = new VOXELIZE.VoiceChat();
 * network.register(voice);
 * button.onclick = () => voice.enable();
 * // every frame
 * voice.update(
 *   { position, forward, up },
 *   (id) => peers.getPeerById(id)?.position.toArray(),
 * );
 * ```
 *
 * It captures the microphone, sends it while the gate is open
 * (push-to-talk or open mic), and plays every voice the server relays from
 * where its player stands, fading with distance to silence at the world's
 * range. It draws nothing: {@link getState}, {@link getSpeakers} and the
 * peers' `voice` metadata are what a game's UI reads.
 */
export declare class VoiceChat implements NetIntercept {
    /** Outgoing packets, sent by `network.flush()`. */
    packets: MessageProtocol[];
    private options;
    private state;
    private listeners;
    private speakerListeners;
    private gate;
    private inputMeter;
    private sink;
    private capture;
    private encoder;
    private streams;
    /** Speakers the player muted: kept by the server, mirrored here. */
    private ignored;
    private speakerVolumes;
    private speakerMuffles;
    private speakers;
    private speakingKey;
    private ownId;
    private seq;
    private framesEncoded;
    private preroll;
    /** Bumped by every enable/disable, so a slow start knows it was overtaken. */
    private generation;
    private lastSentState;
    private hasJoined;
    private framesSent;
    private framesReceived;
    constructor(options?: VoiceChatOptions);
    /** The current state. A new object whenever anything in it changes. */
    getState: () => VoiceChatState;
    /** Be told when {@link getState} changes. Returns the way to stop. */
    subscribe: (listener: () => void) => (() => void);
    /** Be told when the set of people heard changes. Returns the way to stop. */
    subscribeSpeakers: (listener: () => void) => (() => void);
    /**
     * The players heard right now, as of the last {@link update}, nearest
     * first: speaking, and near enough that their voice has any volume. The array is replaced, never mutated, when who is in it changes;
     * each entry's `level` and `distance` are refreshed in place every update.
     */
    getSpeakers: () => readonly VoiceSpeaker[];
    /** The level of the player's own microphone, 0..1, for a meter. */
    get inputLevel(): number;
    /**
     * Counters for a debug overlay: when a voice sounds choppy, these say
     * whether frames are not arriving, arriving late, or arriving in bursts
     * the page was too busy to play.
     */
    getStats(): VoiceChatStats;
    /** Whether the world this client joined has voice. */
    get isAvailable(): boolean;
    /** Whether `speakerId` is muted by the player. */
    isSpeakerMuted(speakerId: string): boolean;
    /** The player's volume for `speakerId`; 1 unless they changed it. */
    getSpeakerVolume(speakerId: string): number;
    /**
     * Turn voice on. Call it from a click or a key press: it is what opens
     * the browser's microphone prompt and starts audio. With
     * `withMicrophone: false`, or when the microphone is refused, the player
     * listens without speaking (see `micStatus`).
     */
    enable({ withMicrophone }?: {
        withMicrophone?: boolean;
    }): Promise<void>;
    /** Turn voice off: the microphone closes and nothing is heard. */
    disable(): void;
    /**
     * Start audio the browser is holding back. Voice turned on without a
     * click (restored from a saved setting on join) may be given a suspended
     * context; call this from the page's next click or key press.
     */
    resume(): void;
    /** Open the microphone again after a refusal, or after {@link enable} without one. */
    retryMicrophone(): Promise<void>;
    /** Close the microphone and keep listening. */
    releaseMicrophone(): void;
    /** Pick a microphone (`null` for the browser's default). */
    setInputDevice(deviceId: string | null): Promise<void>;
    setActivation(activation: VoiceActivation): void;
    /** Open mic: the level, 0..1, a frame must reach to be sent. */
    setThreshold(threshold: number): void;
    /** Push-to-talk: whether the talk key is down. */
    setTalkKeyHeld(isHeld: boolean): void;
    setMicMuted(isMicMuted: boolean): void;
    /** Stop hearing everyone (and stop sending) without turning voice off. */
    setDeafened(isDeafened: boolean): void;
    /**
     * Hear your own microphone, through the same encoder and decoder everyone
     * else gets, instead of sending it. In push-to-talk the gate is held open
     * for the test; in open mic the threshold still applies, so it can be
     * tuned by ear.
     */
    setTesting(isTesting: boolean): void;
    /** Volume of all voices together; 1 is as spoken, 2 is the most. */
    setVolume(volume: number): void;
    /** The player's own volume for one speaker; 1 is as spoken, 2 is the most. */
    setSpeakerVolume(speakerId: string, volume: number): void;
    /**
     * Mute one speaker for this player. The server stops sending their voice
     * here at all; nobody else is affected and the speaker is not told.
     */
    setSpeakerMuted(speakerId: string, isMuted: boolean): void;
    /** Replace the whole muted list at once (a saved list, on join). */
    setMutedSpeakers(speakerIds: Iterable<string>): void;
    /**
     * How much stands between the ear and a speaker, 0 (clear air) to 1 (a
     * wall): the game's to work out, with whatever it knows about its world.
     */
    setSpeakerMuffle(speakerId: string, muffle: number): void;
    /**
     * Once a frame: place every voice. `listener` is the ear (`null` keeps the
     * last one); `positionOf` finds a speaker's position by client id, and a
     * speaker it cannot find is silent.
     */
    update(listener: VoiceListener | null, positionOf: (speakerId: string) => VoiceVec3 | null | undefined): void;
    /**
     * Tell voice which world this client is in: its own id there and the
     * world's `voiceRange` option. Registered on the network before the join,
     * voice reads both from the INIT itself; this is for a voice chat made
     * after it (pass what `world.initialData` kept).
     */
    joinWorld(ownId: string, voiceRange: number | null | undefined): void;
    onMessage: (message: MessageProtocol) => void;
    /** Close everything. The instance is not usable afterwards. */
    dispose(): void;
    private now;
    private checkSupport;
    private patch;
    private emitSpeakers;
    private ensureSink;
    /** What the server is told: only a ready, unmuted microphone is live. */
    private wireState;
    private sendState;
    private syncGateMute;
    private startCapture;
    private stopCapture;
    private closeEncoder;
    private onCapturedFrame;
    private encode;
    /** One encoded frame (or the empty end mark) on its way out. */
    private emitFrame;
    private streamOf;
    private dropStream;
    private dropStreams;
}
//# sourceMappingURL=voice-chat.d.ts.map