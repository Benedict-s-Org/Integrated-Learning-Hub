import type { FloatNode } from "./shading/types";
/**
 * The swell a resting fluid surface rides: three octaves of the chunk
 * shader's simplex noise over world x/z and the shader clock. The vertex
 * stage sums this table ({@link fluidWaveNode}), and
 * {@link fluidWaveOffset} sums the same octaves on the CPU, so something
 * floating on the water can ride the surface the player sees instead of
 * sinking into its crests. The shader clock follows the world's shared
 * clock, so every client draws, and floats on, the same swell.
 */
export declare const FLUID_WAVE: {
    /** Shader clock (ms) to wave time. */
    readonly timeScale: 0.0006;
    readonly octaves: readonly [{
        readonly frequency: 0.15;
        readonly driftX: 0.3;
        readonly driftZ: -0.2;
        readonly seed: 0;
        readonly amplitude: 0.08;
    }, {
        readonly frequency: 0.4;
        readonly driftX: -0.5;
        readonly driftZ: 0.4;
        readonly seed: 10;
        readonly amplitude: 0.04;
    }, {
        readonly frequency: 0.8;
        readonly driftX: 0.7;
        readonly driftZ: -0.5;
        readonly seed: 20;
        readonly amplitude: 0.02;
    }];
};
/**
 * The swell (blocks) at world `x`/`z` and shader clock `timeMs`, as a TSL
 * node: what the chunk vertex stage adds to a resting fluid surface, and
 * what anything drawn on the water (shore foam) rides to stay on it.
 */
export declare function fluidWaveNode(x: FloatNode, z: FloatNode, timeMs: FloatNode): FloatNode;
/** The chunk shader's 3D simplex noise (`simplexNoise3Node`), on the CPU. */
export declare function simplexNoise3(vx: number, vy: number, vz: number): number;
/**
 * How far (blocks) the swell lifts a resting fluid surface at world `x`/`z`
 * at shader clock `timeMs` (`chunkRenderer.uniforms.time`): what the vertex
 * stage adds to the surface's rest height.
 */
export declare function fluidWaveOffset(x: number, z: number, timeMs: number): number;
//# sourceMappingURL=fluid-waves.d.ts.map