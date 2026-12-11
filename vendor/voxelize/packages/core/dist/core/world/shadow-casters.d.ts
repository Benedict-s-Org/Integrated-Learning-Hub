import { Camera, Material, Object3D, Scene, Renderer } from "three/webgpu";
/**
 * Marks a camera that draws shadow depth (a sun cascade, a torch's face).
 * GPU-drawn terrain keeps a packed list of its own for such views, so the
 * main view's list outlives a cascade drawn between two frames of it.
 */
export declare function markShadowView<T extends Camera>(camera: T): T;
/** Whether `camera` was marked with {@link markShadowView}. */
export declare function isShadowView(camera: Camera): boolean;
export declare class BorrowedCasterScene {
    readonly scene: Scene<import("three").Object3DEventMap>;
    private readonly ownChildren;
    constructor();
    /**
     * Render `casters` with `camera` into the current render target. With an
     * override material, every material that allows overriding draws with it;
     * a material with `allowOverride === false` (an instanced pool's own
     * skinned depth material) keeps drawing itself. `refreshMatrices`
     * recomputes each caster's world matrices first, from its real parent,
     * which is what rendering the caster as its own root (or reparented into
     * a scratch scene that updates itself) used to do.
     */
    render(renderer: Renderer, camera: Camera, casters: Object3D[], overrideMaterial: Material | null, refreshMatrices?: boolean): void;
    /**
     * Build what {@link render} would draw `casters` with into the current
     * render target, for a load warmup. Not through the override itself:
     * three copies each caster's values (its position node, alpha test,
     * transparency) onto the one override material as it walks a pass, and a
     * compile builds the draws after the walk, when the override holds the
     * last caster's values, so every draw was keyed as that one. Each kind of
     * caster draws instead with a clone of the override carrying its values,
     * on a stand-in that shares its geometry and has no draw hook (a GPU
     * terrain bucket's culls its sections). Resolves once they are built.
     */
    compile(renderer: Renderer, camera: Camera, casters: Object3D[], overrideMaterial: Material, ownDepthPools?: Object3D[]): Promise<void>;
}
/**
 * Mark `object` as something no depth pass may ever draw, whatever it is
 * drawn with: the sky and the cloud deck occlude nothing, while a depth
 * pass draws every mesh under them as a solid. Honoured on the scene's
 * direct children (`CSMRenderer.hideNonCasters`), so any scene they are
 * added to keeps them out without registering them anywhere.
 */
export declare function markNeverCaster(object: Object3D): void;
export declare function isMarkedNeverCaster(object: Object3D): boolean;
/**
 * Whether a scene-level object is a see-through effect with no business in
 * a shadow map: every material it draws with is transparent and writes no
 * depth. Rain streaks, snow, splashes, lightning, shore foam, marine snow
 * and entity fire are all built this way, and a
 * surface that does not occlude the camera does not occlude the sun either.
 *
 * Depth passes draw with an override material, which ignores the effect's
 * own transparency and custom vertex shader, so these objects used to land
 * in every cascade as opaque bind-pose quads, lines and points — a draw per
 * cascade each for nothing, and rain streaks in the sun's depth. A material
 * can opt back in with `userData.castsShadow = true`.
 *
 * Only the scene's direct children are tested: chunk meshes (whose see-through
 * buckets decide shadows per block through `skipShadow`) live under chunk
 * groups, and entity parts under entity roots, so neither is ever caught.
 */
export declare function isNonCasterEffect(object: Object3D): boolean;
/**
 * One stand-in per kind of caster under `casters` (a vertex layout, an
 * object kind, the override values its material gives), each drawing with
 * a clone of `overrideMaterial` carrying those values: what a pass drawing
 * `casters` with that override builds pipelines for.
 */
export declare function overrideStandIns(casters: Object3D[], overrideMaterial: Material): {
    objects: Object3D[];
    dispose(): void;
};
/**
 * One stand-in per kind of pool mesh under `pools` drawing with its own
 * depth material (`customDepthMaterial`), as a shadow frame draws a pool:
 * swapped onto that material, which no override replaces.
 */
export declare function ownDepthStandIns(pools: Object3D[]): Object3D[];
//# sourceMappingURL=shadow-casters.d.ts.map