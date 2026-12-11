import { Material, Object3D } from "three/webgpu";
export declare const TRANSPARENT_RENDER_ORDER = 100000;
export declare const TRANSPARENT_FLUID_RENDER_ORDER = 100001;
/**
 * The part of a blended see-through mesh (glass) in front of the water
 * draws here, after the water and the see-through effects in the camera's
 * medium: water composites a copy of everything drawn before it, so a pane
 * drawn first is painted over by the pool behind it. The part behind the
 * nearest water face stays at {@link TRANSPARENT_RENDER_ORDER}, where that
 * copy sees it; which part is which is decided per pixel (`WaterDepthPass`).
 * Layers a host draws at whole steps above
 * {@link TRANSPARENT_FLUID_RENDER_ORDER} (rain) still draw after both.
 */
export declare const TRANSPARENT_OVER_FLUID_RENDER_ORDER: number;
/**
 * See-through chunk meshes that write depth (alpha-tested cutouts such as
 * foliage) draw before everything blended. A cutout hides what is behind its
 * painted texels either way, and its depth then hides a blended layer behind
 * it, where drawn after it the cutout would paint over one in front of it.
 */
export declare const TRANSPARENT_CUTOUT_RENDER_ORDER: number;
export declare const OPAQUE_RENDER_ORDER = 100;
/** The render order of a see-through chunk mesh. */
export declare const transparentChunkRenderOrder: (isFluid: boolean, depthWrite: boolean) => number;
/** The medium a see-through effect sits in, as far as water is concerned. */
export type TransparentMedium = "air" | "water";
/**
 * The `userData` key a see-through object names its {@link TransparentMedium}
 * under (`@voxelize/particles` writes the same key on its soft layers).
 */
export declare const TRANSPARENT_MEDIUM_KEY = "transparentMedium";
/**
 * What {@link TRANSPARENT_SORT} asks about water: the camera's medium, and
 * the medium at a point. A `World` answers both.
 */
export interface TransparentMediumSource {
    isCameraSubmerged(): boolean;
    transparentMediumAt(x: number, y: number, z: number): TransparentMedium;
    /**
     * While the source draws its blended layers order-independently, the band
     * an item draws in (`OrderIndependentTransparency.bandOf`); undefined
     * leaves it to its render order and medium.
     */
    orderIndependentBandOf?(object: Object3D, material: Material | undefined): number | undefined;
}
/**
 * Where a see-through effect draws: anything transparent that writes no
 * depth and has no band of its own (particles, sprites, foam, weather). It
 * draws after the cutouts, whose depth hides it behind a canopy instead of
 * the canopy painting over it in front of one, and on the side of the water
 * its medium puts it. In the camera's medium it stands in front of any water
 * it overlaps, so it draws after the water, just before the panes in front
 * of the water (which cover it as a tinted layer); in the other medium it is
 * seen through the surface and draws before the water, just after the panes
 * seen through it, where the refraction copy holds it.
 */
export declare const transparentEffectRenderOrder: (isInCameraMedium: boolean) => number;
/**
 * A transparent render item as the renderer hands it to the sort. A structural
 * superset of three's `RenderItem` (whose fields are all nullable), so the
 * comparator {@link TRANSPARENT_SORT} returns installs straight into
 * `renderer.setTransparentSort` with no cast at the call site. Every item the
 * renderer sorts carries the fields this reads.
 */
interface TransparentSortItem {
    object?: Object3D | null;
    material?: Material | null;
    renderOrder?: number | null;
    groupOrder?: number | null;
    z?: number | null;
    id?: number | null;
}
/**
 * The transparent sort for `renderer.setTransparentSort`: render order
 * first (see-through effects placed by their medium, see
 * {@link transparentEffectRenderOrder}, or every item by its band when the
 * source draws order-independently), then back to front. Without `media`
 * every effect is taken to share the camera's air.
 */
export declare const TRANSPARENT_SORT: (camera: Object3D, media?: TransparentMediumSource) => (a: TransparentSortItem, b: TransparentSortItem) => number;
/**
 * Literally do nothing.
 *
 * @hidden
 */
export declare const noop: () => void;
export type CameraPerspective = "px" | "nx" | "py" | "ny" | "pz" | "nz" | "pxy" | "nxy" | "pxz" | "nxz" | "pyz" | "nyz" | "pxyz" | "nxyz";
export {};
//# sourceMappingURL=common.d.ts.map