import { type Tone } from "./tone";
export type FrameThresholds = {
    goodMs: number;
    fairMs: number;
    ceilingMs: number;
};
export declare const DEFAULT_FRAME_THRESHOLDS: FrameThresholds;
export declare const frameTone: (ms: number, thresholds: FrameThresholds) => Tone;
export declare const drawFrameGraph: (canvas: HTMLCanvasElement, frames: readonly number[], historySize: number, thresholds: FrameThresholds) => void;
//# sourceMappingURL=frame-graph.d.ts.map