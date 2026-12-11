/** Voice is captured, encoded and decoded at this rate. */
export declare const VOICE_SAMPLE_RATE = 48000;
/** One frame is this long: the usual Opus frame for speech. */
export declare const VOICE_FRAME_MS = 20;
/** Samples in one frame. */
export declare const VOICE_FRAME_SAMPLES: number;
/** The encoder's target, in bits per second. Clear speech; about 3 kB/s. */
export declare const VOICE_BITRATE = 24000;
/** Turns frames of samples into encoded packets, one packet a frame. */
export interface VoiceEncoder {
    /** Encode one frame of {@link VOICE_FRAME_SAMPLES} mono samples. */
    encode(samples: Float32Array, timestampUs: number): void;
    close(): void;
}
/** Turns encoded packets back into samples, in the order they are given. */
export interface VoiceDecoder {
    decode(data: Uint8Array, timestampUs: number): void;
    close(): void;
}
export type VoiceEncoderFactory = (onPacket: (data: Uint8Array) => void, onError: (error: Error) => void) => VoiceEncoder;
export type VoiceDecoderFactory = (onSamples: (samples: Float32Array, sampleRate: number) => void, onError: (error: Error) => void) => VoiceDecoder;
/**
 * Whether this browser can encode and decode voice: WebCodecs audio, which
 * every browser that runs WebGPU has.
 */
export declare function isVoiceCodecAvailable(): boolean;
/** The Opus encoder WebCodecs provides, tuned for speech. */
export declare const createOpusEncoder: VoiceEncoderFactory;
/** The Opus decoder WebCodecs provides. */
export declare const createOpusDecoder: VoiceDecoderFactory;
//# sourceMappingURL=codec.d.ts.map