import { CanvasTexture, Color, Group, Mesh, MeshBasicNodeMaterial, Side, Texture } from "three/webgpu";
import { type EntityShadowBody } from "../core/world/entity-shadow-uniforms";
/**
 * Parameters to create a canvas box.
 */
export type CanvasBoxOptions = {
    /**
     * The gap between the layers of the box. Defaults to `0`.
     */
    gap: number;
    /**
     * The number of layers of this box. Defaults to `1`.
     */
    layers: number;
    /**
     * THe width of the box. Defaults to `1`.
     */
    width: number;
    /**
     * The height of the box. Defaults to whatever `width` is.
     */
    height?: number;
    /**
     * The depth of the box. Defaults to whatever `width` is.
     */
    depth?: number;
    /**
     * The width segments of the box, which is the number of pixels of the canvases along the width.
     * Defaults to `8`.
     */
    widthSegments: number;
    /**
     * The height segments of the box, which is the number of pixels of the canvases along the height.
     * Defaults to whatever `widthSegments` is.
     */
    heightSegments?: number;
    /**
     * The depth segments of the box, which is the number of pixels of the canvases along the depth.
     * Defaults to whatever `widthSegments` is.
     */
    depthSegments?: number;
    /**
     * Texture pixels per world unit. When set, `widthSegments`,
     * `heightSegments` and `depthSegments` are derived from the box's
     * dimensions at this density (at least one texel each), so every face
     * has square texels whatever the box's proportions. Without it a
     * 0.3 x 0.14 x 0.06 box gets the same `widthSegments` along all three
     * axes and its texture is squashed on every non-square face. Prefer this
     * over hand-picked segment counts for anything that is not a cube.
     */
    texelsPerBlock?: number;
    /**
     * The side of the box to render. Defaults to `THREE.FrontSide`.
     */
    side: Side;
    /**
     * Whether or not should this canvas box be rendered as transparent. Defaults to `false`.
     */
    transparent?: boolean;
    /**
     * Whether this canvas box should receive shadows. Defaults to `false`.
     */
    receiveShadows?: boolean;
    /**
     * Draw each layer in one call instead of six. The six face canvases stay
     * the paintable source (`paint`, `materials` and every face canvas work as
     * before), and each paint is copied into one atlas texture the layer draws
     * with through a single material, at the same texel density, filtering and
     * shader hooks. Opt-in: a consumer that swaps a face material, or edits a
     * face canvas without `paint` (then call `BoxLayer.syncAtlas`), needs the
     * per-face path. Defaults to `false`.
     */
    mergeFaces?: boolean;
    /**
     * Draw every layer above the first cut out: its faces start clear, and a
     * texel left clear is discarded (alpha-tested, never blended), so the
     * layer below shows through it while the layer still sorts, shades and
     * takes shadow like an opaque box. For an outer shell that covers part of
     * a box (`layers` of 2 or more, `gap` apart): a hood round a face, a
     * sleeve over an arm. Paint it with `paint(side, art, layer)`; a face or
     * a whole layer nobody paints draws nothing. Defaults to `false`.
     */
    cutoutLayers?: boolean;
};
/**
 * A function to programmatically draw on a canvas.
 */
export type ArtFunction = (context: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void;
/**
 * The sides of a canvas box.
 *
 * `"all"` means all six sides, and `"sides"` means all the sides except the top and bottom.
 */
export type BoxSides = "back" | "front" | "top" | "bottom" | "left" | "right" | "sides" | "all";
/**
 * The alpha below which a cut-out layer's texel is discarded
 * (`CanvasBoxOptions.cutoutLayers`). Faces are painted clear or solid, so
 * the midpoint keeps a mipped edge where the paint put it.
 */
export declare const CANVAS_BOX_CUTOUT_ALPHA = 0.5;
/**
 * Segment (texel) counts for a box painted at `texelsPerBlock` pixels per
 * world unit: each axis gets as many texels as its length asks for, at
 * least one, so every face has square texels whatever the box's
 * proportions. This is what `CanvasBoxOptions.texelsPerBlock` resolves to.
 */
export declare function canvasBoxSegments(dims: {
    width: number;
    height: number;
    depth: number;
}, texelsPerBlock: number): {
    widthSegments: number;
    heightSegments: number;
    depthSegments: number;
};
/**
 * The six default faces of a canvas box.
 */
export declare const BOX_SIDES: BoxSides[];
type BoxFace = "back" | "front" | "top" | "bottom" | "left" | "right";
/**
 * The face each `BoxGeometry` group draws, by group index (px, nx, py, ny,
 * pz, nz): the order of a layer's per-face material array.
 */
export declare const CANVAS_BOX_GROUP_FACES: readonly BoxFace[];
/**
 * Texels of the face's own repeat kept round each face in a merged layer's
 * atlas. Face origins and cell edges land on multiples of it too, so for a
 * face whose size is a multiple of eight the first three mip levels hold
 * exactly the texels its own wrapping texture's mips did.
 */
export declare const CANVAS_BOX_ATLAS_GUTTER = 8;
/** One face's place in a merged layer's atlas, in atlas pixels. */
export type CanvasBoxAtlasRect = {
    /** The face canvas's top-left corner. */
    x: number;
    y: number;
    width: number;
    height: number;
    /** The face's cell: the face plus the edge copies around it. */
    cellX: number;
    cellWidth: number;
};
export type CanvasBoxAtlasLayout = {
    width: number;
    height: number;
    rects: Record<BoxFace, CanvasBoxAtlasRect>;
};
/**
 * Lay a layer's six face canvases out in one row: each face sits in a cell
 * whose every texel is the face or its repeat, so the atlas has no empty
 * texel for a distant mip level to average in.
 */
export declare function canvasBoxAtlasLayout(sizes: Record<BoxFace, {
    width: number;
    height: number;
}>): CanvasBoxAtlasLayout;
/**
 * Point each `BoxGeometry` group's UVs at its face's rect in the atlas, so a
 * fragment samples the same face texel it did from the face's own texture
 * (both upload flipped: the canvas top is v = 1). `source` is the geometry's
 * original per-face UV array; `target` receives the atlas UVs.
 */
export declare function remapCanvasBoxUVs(source: ArrayLike<number>, target: {
    [index: number]: number;
}, index: ArrayLike<number> | null, groups: readonly {
    start: number;
    count: number;
    materialIndex?: number;
}[], layout: CanvasBoxAtlasLayout): void;
/**
 * A layer of a canvas box. This is a group of six canvases that are rendered as a single mesh.
 *
 * @noInheritDoc
 */
export declare class BoxLayer extends Mesh {
    /**
     * The materials of the six faces of this box layer.
     */
    materials: Map<string, MeshBasicNodeMaterial>;
    /**
     * The body this layer's faces are shaded as part of (only set if
     * receiveShadows is true): its own until {@link setShadowBody} points it
     * at the body it belongs to (a character's).
     */
    shadowBody: EntityShadowBody | null;
    /**
     * The width of the box layer.
     */
    width: number;
    /**
     * The height of the box layer.
     */
    height: number;
    /**
     * The depth of the box layer.
     */
    depth: number;
    /**
     * The width segments of the box layer.
     */
    widthSegments: number;
    /**
     * The height segments of the box layer.
     */
    heightSegments: number;
    /**
     * The depth segments of the box layer.
     */
    depthSegments: number;
    /**
     * The side of the box layer to render.
     */
    private side;
    /**
     * Whether or not should this canvas box be rendered as transparent.
     */
    private transparent;
    /**
     * Whether or not should this canvas box receive shadows.
     */
    private receiveShadows;
    /**
     * Whether clear texels of this layer are discarded
     * (`CanvasBoxOptions.cutoutLayers`).
     */
    readonly isCutout: boolean;
    /**
     * The one atlas this layer draws with when its faces are merged
     * (`CanvasBoxOptions.mergeFaces`), else `null` and the layer draws each
     * face with its own material.
     */
    atlas: {
        canvas: HTMLCanvasElement;
        texture: CanvasTexture;
        material: MeshBasicNodeMaterial;
        layout: CanvasBoxAtlasLayout | null;
    } | null;
    /** The geometry whose UVs point into the atlas, and its per-face UVs. */
    private atlasGeometry;
    private faceUVs;
    private atlasSignature;
    /**
     * Create a six-sided canvas box layer.
     *
     * @param width The width of the box layer.
     * @param height The height of the box layer.
     * @param depth The depth of the box layer.
     * @param widthSegments The width segments of the box layer.
     * @param heightSegments The height segments of the box layer.
     * @param depthSegments The depth segments of the box layer.
     * @param side The side of the box layer to render.
     * @param transparent Whether or not should this canvas box be rendered as transparent.
     * @param receiveShadows Whether or not should this canvas box receive shadows.
     * @param mergeFaces Whether to draw the six faces in one call through an atlas.
     * @param isCutout Whether clear texels are discarded instead of drawn.
     */
    constructor(width: number, height: number, depth: number, widthSegments: number, heightSegments: number, depthSegments: number, side: Side, transparent: boolean, receiveShadows?: boolean, mergeFaces?: boolean, isCutout?: boolean);
    /**
     * Bring a merged layer's atlas up to date with its face canvases: relay
     * the atlas out and re-point the UVs when a face canvas was resized or the
     * geometry replaced, then copy the given faces (every face after a
     * relayout) into it. `paint` calls this; call it after editing a face
     * canvas directly. A no-op on a per-face layer.
     */
    syncAtlas: (faces?: readonly BoxSides[]) => void;
    /**
     * Lays a merged layer's atlas out for its face canvases as they are sized
     * now and points the geometry's UVs into it, when either changed since it
     * was last laid out. Returns whether it was: every face then needs copying
     * in again.
     */
    private layOutAtlas;
    /**
     * Add art to the canvas(s) of this box layer.
     
     * @param side The side(s) of the box layer to draw on.
     * @param art The art or art function to draw on the box layer's side.
     */
    paint: (side: BoxSides[] | BoxSides, art: ArtFunction | Color | Texture) => void;
    /**
     * Free this layer's GPU resources: its geometry, and each face's canvas
     * texture and material (and a merged layer's atlas). The canvases
     * themselves are left intact, so a consumer that still borrows a face (a
     * portrait) re-uploads it instead of drawing garbage. Call once the layer
     * has left the scene for good.
     */
    dispose(): void;
    /**
     * Shades this layer's faces (and its merged atlas) as part of `body`.
     * No-op for a layer that does not receive shadows.
     */
    setShadowBody(body: EntityShadowBody): void;
    /**
     * Create a canvas material for a given side of the box layer.
     */
    private createCanvasMaterial;
    /**
     * The material a face (or a merged layer's atlas) draws with: unlit,
     * nearest-magnified, with this layer's shadow; the world's fog node fogs
     * it (the camera's water included) like every other world material.
     */
    private createMaterial;
    /**
     * Get the width and height of a given side of the box layer.
     */
    private getDimensionFromSide;
}
/**
 * A canvas box is a group of `BoxLayer`s that are rendered as a single mesh.
 * Each box layer is a group of six canvases that are also rendered as a single mesh.
 * You can then paint on each canvas individually by calling `box.paint()`.
 *
 * # Example
 * ```ts
 * const box = new VOXELIZE.CanvasBox();
 *
 * box.paint("all", (ctx, canvas) => {
 *   ctx.fillStyle = "red";
 *   ctx.fillRect(0, 0, canvas.width, canvas.height);
 * });
 * ```
 *
 * ![Bobby from King of the Hill](/img/docs/bobby-canvas-box.png)
 *
 * # Rotation Conventions
 * - `rotation.x`: Positive tilts backward (front face goes up), negative tilts forward
 * - `rotation.y`: Positive rotates left (counter-clockwise from above), negative rotates right
 * - `rotation.z`: Positive rolls counter-clockwise (from front view), negative rolls clockwise
 *
 * @noInheritDoc
 */
export declare class CanvasBox extends Group {
    /**
     * Parameters for creating a canvas box.
     */
    options: CanvasBoxOptions;
    /**
     * The inner layers of the canvas box.
     */
    boxLayers: BoxLayer[];
    /**
     * The width of the canvas box.
     */
    width: number;
    /**
     * The height of the canvas box.
     */
    height: number;
    /**
     * The depth of the canvas box.
     */
    depth: number;
    /**
     * Create a new canvas box.
     *
     * @param options The options for creating a canvas box.
     */
    constructor(options?: Partial<CanvasBoxOptions>);
    /**
     * The body this canvas box is shaded as part of (its first layer's).
     * Null if receiveShadows is false.
     */
    get shadowBody(): EntityShadowBody | null;
    /** Shades every layer as part of `body` (a character's). */
    setShadowBody(body: EntityShadowBody): void;
    /**
     * Add art to the canvas(s) of this box layer.
     *
     * @param side The side(s) of the box layer to draw on.
     * @param art The art or art function to draw on the box layer's side.
     * @param layer The layer to draw on.
     */
    paint: (side: BoxSides[] | BoxSides, art: ArtFunction | Color | Texture, layer?: number) => void;
    /**
     * Free every layer's geometry, face textures and materials. Call once the
     * box has left the scene for good.
     */
    dispose(): void;
    /**
     * The first layer of the canvas box.
     */
    get boxMaterials(): Map<string, MeshBasicNodeMaterial>;
    private makeBoxes;
}
/**
 * A preset of art functions to draw on canvas boxes.
 */
export declare const artFunctions: {
    drawCrown: ArtFunction;
    drawSun: (sunRadius?: number, sunColor?: string) => (context: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void;
    drawMoon: (moonRadius?: number, moonColor?: string, phase?: number) => (context: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void;
    drawStars: (starCount?: number, starColors?: string[], seed?: number) => (context: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void;
};
export {};
//# sourceMappingURL=canvas-box.d.ts.map