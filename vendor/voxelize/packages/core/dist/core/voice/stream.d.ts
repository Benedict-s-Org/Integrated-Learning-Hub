import { VoiceDecoderFactory } from "./codec";
import { VoiceJitterBuffer, VoiceJitterBufferOptions } from "./jitter-buffer";
import { VoicePlayout, VoicePlayoutOptions } from "./playout";
import { VoiceSink } from "./sink";
export type VoiceStreamOptions = {
    jitter?: Partial<VoiceJitterBufferOptions>;
    playout?: Partial<VoicePlayoutOptions>;
};
/**
 * One speaker's voice on its way to the ear: frames in whatever order they
 * arrive, out as an unbroken stream on the sink, with the level of what is
 * playing right now for whoever draws it.
 */
export declare class VoiceStream {
    readonly speakerId: string;
    private createDecoder;
    private sink;
    /** When the last frame arrived, in the caller's milliseconds. */
    lastArrivalMs: number;
    /** Frames the decoder would not take. */
    decodeErrors: number;
    readonly jitter: VoiceJitterBuffer<Uint8Array>;
    readonly playout: VoicePlayout;
    private decoder;
    private decoderFailedAtMs;
    /** `lostBefore` of each frame handed to the decoder, oldest first. */
    private pendingLost;
    /** Loudness of queued audio by the time it starts, oldest first. */
    private queuedLevels;
    private level;
    private levelAt;
    /** When the last queued frame ends, on the sink's clock. */
    private audibleUntil;
    private hasDecoded;
    private framesSent;
    constructor(speakerId: string, createDecoder: VoiceDecoderFactory, sink: VoiceSink, options?: VoiceStreamOptions);
    /** Take a frame that arrived at `nowMs`. */
    push(seq: number, data: Uint8Array, isEnd: boolean, nowMs: number): void;
    /** Decode every frame whose turn has come. */
    tick(nowMs: number): void;
    /** Whether this speaker's voice is sounding now (or just was). */
    isSpeaking(nowMs: number): boolean;
    /** The loudness of what is playing right now, 0..1, eased down after it. */
    currentLevel(): number;
    dispose(): void;
    private decode;
    private decoderFor;
    private onSamples;
    private onDecoderError;
    private closeDecoder;
}
//# sourceMappingURL=stream.d.ts.map