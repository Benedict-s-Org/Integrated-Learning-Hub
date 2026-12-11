import { type FrameThresholds } from "./frame-graph";
import type { FrameSampler } from "./frame-sampler";
export type FpsMeterOptions = {
    sampler: FrameSampler;
    thresholds?: FrameThresholds;
};
export declare class FpsMeter {
    readonly element: HTMLElement;
    private readonly sampler;
    private readonly thresholds;
    private readonly canvas;
    private readonly fpsLabel;
    private readonly msLabel;
    private renderedRevision;
    constructor(options: FpsMeterOptions);
    update(): void;
    dispose(): void;
}
//# sourceMappingURL=fps-meter.d.ts.map