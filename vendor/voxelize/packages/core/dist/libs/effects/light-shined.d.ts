import { Color, Material, Object3D, Vector3 } from "three/webgpu";
import { World } from "../../core";
type IgnoredType = abstract new (...args: never[]) => object;
export type LightShinedOptions = {
    /**
     * The lerping factor of the brightness of each mesh. Defaults to `0.1`.
     */
    lerpFactor: number;
    /**
     * Cap on the composed light multiplier, applied after tone mapping. The
     * composition already runs through the chunk shader's ACES curve, which
     * tops out near `1.03`, so this only trims that asymptote: the materials
     * under this effect are unlit and untonemapped, and any multiplier past
     * `1` pushes their texture toward white. Defaults to `1`.
     */
    maxBrightness: number;
    /**
     * Frames between fresh light samples for a stationary object. Each sample
     * pays a sun raycast, a water-column walk, and a local-light query, while
     * the sampled color is only ever consumed through the per-frame
     * `lerpFactor` smoothing — a filter whose settling time is already several
     * frames long, so a stationary object cannot display the difference
     * between "sampled every frame" and "sampled every few frames". Objects
     * are phase-staggered so the samples spread across frames instead of
     * bunching. Defaults to `4`.
     */
    sampleIntervalFrames: number;
    /**
     * Movement in blocks past which an object is resampled immediately
     * instead of waiting out its interval: light data is voxel-grained, so a
     * fast mover can cross into differently-lit voxels between scheduled
     * samples. Defaults to `0.5`.
     */
    resampleDistance: number;
    /**
     * Skip a registered object whose ancestors do not end in a `Scene`. The
     * entity manager releases an entity by detaching its root, so an object
     * lit below that root (a character inside its entity) keeps a parent and
     * would otherwise be traversed, resampled and lerped every frame although
     * nothing draws it. Registering and removing in pairs is still the rule;
     * this only bounds the cost of a missed remove. Needs every lit object to
     * live under a real `Scene` (the world, an overlay scene), so it is off
     * by default. Defaults to `false`.
     */
    skipDetached: boolean;
};
/**
 * Mark a material as its own light source, so the voxel-light effects leave
 * it alone. A lamp lens, a screen, or a glowing sign must not be multiplied
 * by the light around it: that would put the emitter out in exactly the dark
 * it was lit for. Honored by {@link LightShined} and by the Arm's
 * held-object lighting and shadow shaders.
 */
export declare function markSelfIlluminated(material: Material): void;
export declare function isSelfIlluminated(material: Material): boolean;
/**
 * A class that allows mesh to dynamically change brightness based on the voxel light level at their position.
 *
 * By default, `VOXELIZE.NameTag` is ignored by this effect.
 *
 * # Example
 * ```ts
 * // Create a light shined effect manager.
 * const lightShined = new VOXELIZE.LightShined();
 *
 * // Add the effect to a mesh.
 * lightShined.add(character);
 *
 * // In the render loop, update the effect.
 * lightShined.update();
 * ```
 *
 * ![Example](/img/docs/light-shined.png)
 *
 * @category Effects
 */
export declare class LightShined {
    world: World;
    /**
     * Parameters to customize the effect.
     */
    options: LightShinedOptions;
    /**
     * A list of meshes that are effected by this effect.
     */
    list: Set<Object3D>;
    /**
     * A list of types that are ignored by this effect.
     */
    ignored: Set<IgnoredType>;
    private positionOverrides;
    private samples;
    private frameIndex;
    private nextSamplePhase;
    /**
     * The shined root a hooked node sets new materials up for. Weak, so a
     * dropped subtree is not kept alive by the effect.
     */
    private owners;
    /**
     * Every material this effect has set up: the shined root whose light
     * uniform it carries (null once that root is removed, so the entry does
     * not keep it alive and the next root to meet the material adopts it),
     * that uniform, and, for a copy, the material it was copied from.
     */
    private materialOwners;
    /** The materials set up for each root, released when it is removed. */
    private rootMaterials;
    /**
     * The copies made for each root, by the material copied, so every mesh
     * of one root shares one copy; disposed when the root is removed.
     */
    private ownedCopies;
    /**
     * Construct a light shined effect manager.
     *
     * @param world The world that the effect is applied to.
     * @param options Parameters to customize the effect.
     */
    constructor(world: World, options?: Partial<LightShinedOptions>);
    /**
     * Add an object to be affected by this effect.
     *
     * @param obj A THREE.JS object to be shined on.
     */
    add: (obj: Object3D) => void;
    /**
     * Remove an object from being affected by this effect
     *
     * @param obj The object to be removed from the effect.
     */
    remove: (obj: Object3D) => void;
    /**
     * Let go of every shined object: their subtree listeners, the light
     * uniforms and the copies made for them. Materials it set up that outlive
     * it keep a hook that holds nothing of the effect, and the next effect to
     * meet them lights them again.
     */
    dispose: () => void;
    /**
     * Update the light shined effect. This fetches the light level at the position of
     * each object and recursively updates the brightness of the object.
     *
     * This should be called in the render loop.
     */
    update: () => void;
    setPositionOverride: (obj: Object3D, position: Vector3) => void;
    clearPositionOverride: (obj: Object3D) => void;
    ignore: (...types: IgnoredType[]) => void;
    private setupMaterial;
    /**
     * The material `mesh` should draw with under `root`. A material carries
     * one light uniform, so one another shined root already set up (every
     * pot of one plant shares the cached block mesh's materials, for
     * instance) would show that root's light here, or a frozen value once
     * it is gone: this mesh gets a copy set up for `root`, one per root and
     * material however many of the root's meshes share it. A mesh inside the
     * owning root's own subtree keeps sharing, lit as part of it. A material
     * whose root was removed is adopted by the next root that meets it (its
     * uniform joins that root's), so churn does not pile up copies.
     */
    private claimMaterial;
    private adoptMaterial;
    private trackRootMaterial;
    private setupObjectAndChildren;
    private setupLightMaterials;
    /**
     * Listen on every node of a shined subtree for children added later
     * (equipment, hats, bubbles), so their materials are set up before their
     * first draw. One shared listener pair for every node; returns whether
     * the subtree holds a mesh, which is when the first update snaps the
     * light instead of easing into it.
     */
    private hookSubtree;
    private unhookSubtree;
    private onChildAdded;
    private onChildRemoved;
    private updateObject;
    private recursiveUpdate;
    /** The cached target color for an object, refreshed on its stagger phase,
     * on real movement, or on a material swap — never merely because another
     * frame elapsed. The per-frame smoothing in updateObject is what consumers
     * see; it keeps running against the cached target every frame. */
    private sampleLight;
    /**
     * The light an object standing at `position` is shaded with, composed
     * the way the chunk shader lights the block there (capped at
     * `maxBrightness`). The returned colour is reused: copy it to keep it.
     * Instanced entities light their instances from this.
     */
    lightAt: (position: Vector3) => Color;
    /**
     * Gather the chunk shader's inputs at a point — flood light, sun
     * exposure and shadow, the water column, the analytic lights in the cell
     * and their flood-ownership claim — and compose them exactly the way the
     * fragment program does (`composeEntityLight`), so the object and the
     * block it stands on agree on brightness under any sky.
     */
    private computeShaderBasedLight;
    private computeShadowFactor;
}
export {};
//# sourceMappingURL=light-shined.d.ts.map