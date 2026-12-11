import { Color, Group, Mesh, NodeMaterial, Vector3 } from "three/webgpu";
import { Coords2, Coords3 } from "../../types";
import { type SkyFogInputs } from "./shading/sky-fog";
import type { VolumetricCloudsSharedInputs } from "./shading/volumetric-clouds";
import type { FloatNode, Vec3Node } from "./shading/types";
/**
 * Parameters used to create a new {@link Clouds} instance.
 */
export type CloudsOptions = {
    /**
     * The scale of the noise used to generate the clouds. Defaults to `0.08`.
     */
    noiseScale: number;
    /**
     * The scale of the noise along the vertical axis. Defaults to `noiseScale`.
     *
     * Raise it above `noiseScale` for a shallow deck: a handful of layers span
     * almost no noise at the horizontal scale, so every column fills to the same
     * layer and the top comes out perfectly flat.
     */
    verticalNoiseScale?: number;
    /**
     * The number of cloud cells along each axis of the grid, `width` * `width` in
     * total. Defaults to `8`.
     */
    width: number;
    /**
     * The vertical count of how many cloud blocks are in a cloud cell. This is also
     * used to determine the overall count of cloud blocks of all the clouds. Defaults to `3`.
     */
    height: number;
    /**
     * The y-height at which the clouds are generated. Defaults to `256`.
     */
    cloudHeight: number;
    /**
     * The dimension of each cloud block. Defaults to `[20, 20, 20]`.
     */
    dimensions: Coords3;
    /**
     * The threshold at which noise values are considered to be "cloudy" and should generate a new
     * cloud block. Defaults to `0.05`.
     */
    threshold: number;
    /**
     * The lerp factor used to translate cloud blocks from their original position to their
     * new position. Defaults to `0.3`.
     */
    lerpFactor: number;
    /**
     * The speed at which the clouds drift along `-z`, in blocks per second of
     * the clock handed to {@link Clouds.update}. Defaults to `8`.
     */
    speedFactor: number;
    /**
     * The color of the clouds. Defaults to `#fff`.
     */
    color: string;
    /**
     * The opacity of the clouds. Defaults to `0.8`.
     */
    alpha: number;
    /**
     * Brightness of the vertical faces of a cloud block relative to its top,
     * `0..1`. Defaults to `0.86`.
     */
    sideShade: number;
    /**
     * Brightness of the underside of a cloud block relative to its top, `0..1`.
     * Defaults to `0.7`.
     */
    bottomShade: number;
    /**
     * Extra brightness given to faces pointing at the sun, as a fraction.
     * Defaults to `0.12`.
     */
    sunTint: number;
    /**
     * The seed used to generate the clouds. Defaults to `-1`, which draws a
     * random seed at construction. A `World` replaces that with the server's
     * world seed once INIT delivers it ({@link Clouds.setSeed}), so every
     * client of one world grows the same deck; name a seed here to override.
     */
    seed: number;
    /**
     * The horizontal count of how many cloud blocks are along each edge of a
     * cloud cell, `count` * `count` per cell. Defaults to `16`.
     *
     * The whole cloud sheet therefore spans `width` * `count` * `dimensions[0]`
     * blocks: it is `width`, not this, that adds cells.
     */
    count: number;
    /**
     * The number of octaves used to generate the noise. Defaults to `5`.
     */
    octaves: number;
    /**
     * The noise falloff factor used to generate the clouds. Defaults to `0.9`.
     */
    falloff: number;
    /**
     * The world's atmosphere the deck hazes into: its sky fog, the sky's
     * glow and the camera's water. The deck keeps its own fog range (it sits
     * far above the ground fog) and fogs by horizontal distance only. Clear
     * air without one.
     */
    atmosphere?: SkyFogInputs;
    /** Toward the light the flanks shade by; straight up without one. */
    sunDirection?: Vec3Node;
    /** The sun's colour and strength, for a volumetric deck's light. */
    sunColor?: Vec3Node;
    sunlightIntensity?: FloatNode;
    /**
     * The range the deck's far edge fades out over, in fog-scaled blocks
     * (the world's fog range); from the deck's radius without one.
     */
    endFadeNear?: FloatNode;
    endFadeFar?: FloatNode;
    endFadeNearRatio: number;
    endFadeFarRatio: number;
};
/**
 * A class that generates and manages clouds. Clouds are essentially a 2D grid of cells that contain further sub-grids of
 * cloud blocks. This 2D grid move altogether in the `+x` direction, and is generated at the start asynchronously using
 * web workers using simplex noise.
 *
 * When using {@link Clouds.update}, new clouds will be generated if the center of the grid
 * does not match the passed in position.
 *
 * ![Clouds](/img/docs/clouds.png)
 *
 * @noInheritDoc
 */
export declare class Clouds extends Group {
    /**
     * Parameters used to create a new {@link Clouds} instance.
     */
    options: CloudsOptions;
    /**
     * Whether or not are the clouds done generating.
     */
    isInitialized: boolean;
    /**
     * The shard shader material used to render the clouds.
     */
    material: NodeMaterial;
    /** The deck's live look, tunable without a rebuild. */
    readonly uniforms: ReturnType<typeof createCloudUniforms>;
    /**
     * What a volumetric deck shares with this one, so both light and haze
     * alike: the atmosphere at the deck's fog range, its look and the sun.
     */
    readonly shared: VolumetricCloudsSharedInputs;
    /**
     * The authored cloud colour, kept because the day/night cycle overwrites the
     * live uniform every frame and would otherwise have nothing to scale from.
     */
    baseColorHSL: {
        h: number;
        s: number;
        l: number;
    };
    /**
     * A 2D array of cloud meshes. The first dimension is the x-axis, and the second dimension is the z-axis.
     */
    meshes: Mesh[][];
    /**
     * The x-offset of the clouds since initialization. This is determined by diffing the `locatedCell` and the
     * position passed into {@link Clouds.update}.
     */
    xOffset: number;
    /**
     * The z-offset of the clouds since initialization. This is determined by diffing the `locatedCell` and the
     * position passed into {@link Clouds.update}.
     */
    zOffset: number;
    /**
     * The cell that this cloud is currently centered around.
     */
    locatedCell: Coords2;
    /**
     * Where the drift wants the deck this frame; the group eases toward it.
     */
    private driftTarget;
    /**
     * The worker pool used to generate the clouds.
     */
    private pool;
    /**
     * A inner THREE.JS clock used to determine the time delta between frames.
     */
    private timer;
    /**
     * Cell generation runs serially through this chain: a reset that lands
     * while the first build is still awaiting its workers must wait for it,
     * or both builds push rows into `meshes` and the grid comes out doubled.
     */
    private generation;
    /** One reconcile waits in the chain at a time; it reads the latest cell. */
    private isReconcileQueued;
    private isDisposed;
    /**
     * Create a new {@link Clouds} instance, initializing it asynchronously automatically.
     *
     * @param options Parameters used to create a new {@link Clouds} instance.
     */
    constructor(options?: Partial<CloudsOptions>);
    /**
     * Regrow the deck around the current cell, after any grid work already in
     * flight has finished.
     */
    reset: () => Promise<void>;
    /**
     * Regrow the deck from a new seed. A `World` calls this with the server's
     * world seed once INIT delivers it, so all of its clients see one deck.
     */
    setSeed: (seed: number) => Promise<void>;
    dispose: () => void;
    /**
     * Move the clouds to centering around the passed in position. If there aren't enough cloud
     * cells at any side, new clouds are generated.
     *
     * @param position The new position that this cloud should be centered around.
     * @param driftClock Seconds on a clock every viewer of this deck shares
     * (`World.sharedClock`). Given, the deck's drift is a pure function of it,
     * so two clients looking up see the same cloud in the same place; without
     * it the deck drifts by this instance's own frame time.
     */
    update: (position: Vector3, driftClock?: number) => void;
    /**
     * Initialize the clouds asynchronously.
     */
    private initialize;
    /**
     * Every mutation of the grid runs through here, one after another. A
     * shift still awaiting its worker when a rebuild lands would otherwise
     * push its row into the fresh grid, and two builds racing would double it.
     */
    private enqueueGridWork;
    /**
     * Bring the grid to the located cell. The displacement is judged when the
     * work runs, not when it was queued: a shift queued behind a rebuild that
     * already grew the grid at the new cell would move it one cell too far.
     */
    private reconcileGrid;
    /**
     * Discard every cell and grow the grid again around the current cell.
     */
    private rebuild;
    /**
     * Grow every cell of the grid around the current cell.
     */
    private buildCells;
    /**
     * Generate a new cloud row in the `+/- x` direction.
     */
    private shiftX;
    /**
     * Generate a new cloud row in the `+/- z` direction.
     */
    private shiftZ;
    /**
     * Generate a new cloud cell's mesh.
     *
     * @param x The x position of the cell.
     * @param z The z position of the cell.
     * @param mesh The mesh to update.
     * @returns The mesh that was generated.
     */
    private makeCell;
}
/** The deck's live look: colour, opacity, face shades, fog scale. */
declare function createCloudUniforms(color: string, alpha: number, options: CloudsOptions): {
    cloudColor: import("./shading").ValueUniform<Color>;
    cloudAlpha: import("./shading").ValueUniform<number>;
    sideShade: import("./shading").ValueUniform<number>;
    bottomShade: import("./shading").ValueUniform<number>;
    sunTint: import("./shading").ValueUniform<number>;
    /** The deck's fog distance divided by this: it hazes far later than the ground. */
    fogDistanceScale: import("./shading").ValueUniform<8>;
    /** The deck's own fog range, in scaled blocks. */
    fogNear: import("./shading").ValueUniform<500>;
    fogFar: import("./shading").ValueUniform<1000>;
};
export {};
//# sourceMappingURL=clouds.d.ts.map