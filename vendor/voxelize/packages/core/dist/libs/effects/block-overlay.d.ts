import { Color, type PerspectiveCamera } from "three/webgpu";
import { World } from "../../core/world";
import type { Vec4Node } from "../../core/world/shading/types";
/**
 * The block overlay effect is used to add a color blend whenever the camera is inside certain types of blocks.
 *
 * A screen effect: `apply` takes the frame's colour node and returns it with
 * the overlay mixed in; call `update` once a frame.
 *
 * # Example
 * ```ts
 * const overlay = new VOXELIZE.BlockOverlayEffect(world, camera);
 * overlay.addOverlay("water", new THREE.Color("#5F9DF7"), 0.05);
 * // An effect of a `@voxelize/postprocessing` effect pass:
 * class Overlay extends Effect {
 *   fragment({ color }) { return overlay.apply(color); }
 *   update() { overlay.update(); }
 * }
 * ```
 *
 * ![Block overlay effect](/img/docs/overlay.png)
 *
 * @noInheritDoc
 * @category Effects
 */
export declare class BlockOverlayEffect {
    world: World;
    camera: PerspectiveCamera;
    readonly uniforms: {
        overlay: import("../..").ValueUniform<Color>;
        opacity: import("../..").ValueUniform<0>;
    };
    /**
     * A map of block IDs to overlay colors.
     */
    private overlays;
    /**
     * The old voxel ID that the camera was in.
     */
    private oldId;
    /**
     * Create a new block overlay effect.
     *
     * @param world The world that the effect is in.
     * @param camera The camera that the effect is applied to.
     */
    constructor(world: World, camera: PerspectiveCamera);
    /** The frame's colour with the overlay of the block the camera is in. */
    apply(color: Vec4Node): Vec4Node;
    /**
     * Add a new overlay to a certain voxel type.
     *
     * @param idOrName The block ID or name to add an overlay for.
     * @param color The color of the overlay.
     * @param opacity The opacity of the overlay.
     */
    addOverlay: (idOrName: number | string, color: Color, opacity: number) => void;
    /**
     * Call once a frame: follows the block the camera is in.
     */
    update: () => void;
    /**
     * Get the opacity of the overlay.
     */
    private get opacity();
    /**
     * Set the opacity of the overlay.
     */
    private set opacity(value);
    /**
     * Get the current overlay color.
     */
    private get overlay();
    /**
     * Set the current overlay color.
     */
    private set overlay(value);
}
//# sourceMappingURL=block-overlay.d.ts.map