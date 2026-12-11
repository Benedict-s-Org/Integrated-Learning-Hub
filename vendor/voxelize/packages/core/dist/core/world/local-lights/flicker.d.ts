/**
 * How a flickering local light breathes and shivers, shared by the light
 * shader (`shading/local-lights.ts`) and its CPU mirror
 * (`LightClusterGrid.sampleIrradiance`), so an entity beside a torch dims in
 * step with the wall behind it.
 *
 * A flame is not a sine. Its brightness is three incommensurate partials (no
 * repeat the eye can lock onto), weighted to the slowest, and now and then,
 * when two slow envelopes line up, it bows: a soft, deeper dip over about a
 * second that settles back. Nothing in it is fast: every partial stays under
 * ~6 Hz at a torch's speed, because a whole room pulsing quicker than that
 * reads as a strobe, not a flame. Its light also sways a few centimetres and
 * sinks a little as it dims, so the walls right next to it shimmer while the
 * far ones only breathe. All of it scales with the profile's amplitude and
 * runs on the profile's speed.
 *
 * Phases come from `flickerPhaseAt`: every client sees the same torch at the
 * same point of its flicker.
 */
/** [frequency ratio, phase multiplier, weight] of the brightness partials. */
export declare const FLICKER_PARTIALS: readonly (readonly [number, number, number])[];
/** The two slow envelopes whose product, near its peak, gutters the flame. */
export declare const FLICKER_GUTTER_ENVELOPES: readonly (readonly [number, number])[];
/** Envelope product where a bow starts, and where it is at full depth. */
export declare const FLICKER_GUTTER_EDGES: readonly [0.55, 0.95];
/** How much deeper than the breathing a full bow dims, in amplitudes. */
export declare const FLICKER_GUTTER_DEPTH = 0.6;
/** Blocks the light sways per unit of amplitude (a 0.1 torch: 8 cm). */
export declare const FLICKER_SHIVER_PER_AMPLITUDE = 0.8;
/** Horizontal sway: [frequency ratio, phase multiplier] for x, then z. */
export declare const FLICKER_SHIVER_X: readonly [0.83, 2.3];
export declare const FLICKER_SHIVER_Z: readonly [1.21, 0.9];
/** How far the light sinks as it dims, as a share of the sway radius. */
export declare const FLICKER_SHIVER_SINK = 0.6;
/**
 * One flickering light at `seconds`: writes [intensity scale, dx, dy, dz]
 * into `out` (the scale multiplies the light, the offset moves its origin
 * for shading only; shadow maps keep the real origin).
 */
export declare function sampleFlicker(speed: number, amplitude: number, phase: number, seconds: number, out: Float32Array | number[]): void;
//# sourceMappingURL=flicker.d.ts.map