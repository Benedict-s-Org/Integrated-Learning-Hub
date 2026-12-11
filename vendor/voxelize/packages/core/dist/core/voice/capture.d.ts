/** A microphone the player can pick. */
export type VoiceInputDevice = {
    deviceId: string;
    label: string;
};
/** Why a microphone could not be opened. */
export type VoiceCaptureProblem = 
/** The player or the browser refused the permission. */
"blocked"
/** No microphone is plugged in, or the chosen one is gone. */
 | "no-device"
/** Anything else: the device is in use, the page is not secure, ... */
 | "failed";
export declare class VoiceCaptureError extends Error {
    problem: VoiceCaptureProblem;
    constructor(problem: VoiceCaptureProblem, message: string);
}
/** A source of microphone frames. */
export interface VoiceCapture {
    /**
     * Open the microphone and start handing 20 ms frames of mono samples at
     * 48 kHz to `onFrame`. Rejects with a {@link VoiceCaptureError}.
     */
    start(deviceId: string | null, onFrame: (samples: Float32Array) => void, onEnded: () => void): Promise<void>;
    /** Close the microphone. The browser's "in use" mark goes with it. */
    stop(): void;
    /** Start capturing if the browser is holding it until a click or a key. */
    resume?(): void;
}
export type VoiceCaptureFactory = () => VoiceCapture;
/** Whether this browser can open a microphone at all. */
export declare function isMicrophoneAvailable(): boolean;
/**
 * The microphones the browser will name. Labels are empty until the player
 * has granted the microphone once; those come back as "Microphone N".
 */
export declare function listVoiceInputDevices(): Promise<VoiceInputDevice[]>;
/**
 * The player's microphone, through the browser's own echo cancelling,
 * noise suppression and gain control, as 20 ms frames.
 */
export declare class MicrophoneCapture implements VoiceCapture {
    private stream;
    private context;
    private node;
    /** Counts starts, so a stop during a slow start cancels that start. */
    private generation;
    start(deviceId: string | null, onFrame: (samples: Float32Array) => void, onEnded: () => void): Promise<void>;
    resume(): void;
    stop(): void;
}
//# sourceMappingURL=capture.d.ts.map