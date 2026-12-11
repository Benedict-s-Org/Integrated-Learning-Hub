import { type Tone } from "./tone";
export type TrendGraphOptions = {
    /** Points the series holds when full. Bars are spaced for a full window so
     * a young series grows in from the left instead of stretching to fit. */
    capacity: number;
    /**
     * Smallest value span the height is scaled over, as a fraction of the
     * largest value. Without a floor a series that is flat to within a few
     * megabytes fills the whole graph with its own noise and every flat heap
     * reads as a mountain range; with 0.1, a rise has to be a tenth of the
     * value to reach the top, and the noise stays a ripple along the bottom.
     */
    minSpanRatio?: number;
    tone?: Tone;
    /**
     * A value still being measured, drawn dimmer in the slot after the series.
     * The bucket in progress: it shows the graph is alive from its first
     * sample, minutes before the first completed point lands.
     */
    pending?: number | null;
};
/**
 * A series drawn as bars scaled between its lowest and highest value, oldest
 * on the left. The one shape it exists to show is a floor that climbs from
 * left to right: bars stepping up across the window.
 *
 * Every slot the window will hold gets a faint stub along the baseline,
 * so an empty or half-full graph reads as a graph with empty slots and not
 * as a gap in the bar.
 */
export declare const drawTrendGraph: (canvas: HTMLCanvasElement, series: readonly number[], options: TrendGraphOptions) => void;
//# sourceMappingURL=trend-graph.d.ts.map