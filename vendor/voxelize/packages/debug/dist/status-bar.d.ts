import { type FrameThresholds } from "./frame-graph";
import type { FrameSampler } from "./frame-sampler";
import type { Tone } from "./tone";
export type StatusSide = "left" | "right";
export type StatusAdornment = 
/** The frame-time bar graph, fed by the bar's own frame sampler. */
{
    kind: "spark";
} | {
    kind: "dot";
    tone: () => Tone;
} | {
    kind: "glyph";
    glyph: string;
}
/**
 * Any series drawn as bars between its own low and high, oldest first --
 * a heap floor, a queue depth. Redrawn when `revision` changes, so a
 * series that moves once a bucket costs one draw a bucket.
 */
 | {
    kind: "trend";
    series: () => readonly number[];
    capacity: () => number;
    revision: () => number;
    tone?: () => Tone;
    /** See {@link TrendGraphOptions.minSpanRatio}. */
    minSpanRatio?: number;
    /** The value still being measured; see {@link TrendGraphOptions.pending}. */
    pending?: () => number | null;
};
export type StatusItemOptions = {
    id: string;
    side?: StatusSide;
    label?: string;
    adornment?: StatusAdornment;
    get: () => string;
    tone?: () => Tone;
    title?: () => string;
    onClick?: () => void;
    /** Characters to hold open for the value. Without it a metric resizes its
     * own segment as its digit count changes, and since each side packs against
     * an edge, that shoves every neighbour along with it. Size it to the widest
     * reading the metric can plausibly produce. */
    valueWidthCh?: number;
};
export type StatusBarOptions = {
    sampler: FrameSampler;
    heightPx?: number;
    refreshIntervalMs?: number;
    frameThresholds?: FrameThresholds;
};
export declare const STATUS_BAR_HEIGHT_VARIABLE = "--vxd-statusbar-height";
export declare class StatusBar {
    readonly element: HTMLDivElement;
    readonly heightPx: number;
    private readonly sampler;
    private readonly frameThresholds;
    private readonly refreshIntervalMs;
    private readonly leftElement;
    private readonly rightElement;
    private readonly items;
    private lastRefreshAt;
    constructor(options: StatusBarOptions);
    item(options: StatusItemOptions): this;
    remove(id: string): this;
    update(): void;
    dispose(): void;
    private refreshItem;
    private readItem;
    private refreshDot;
    private refreshSpark;
}
//# sourceMappingURL=status-bar.d.ts.map