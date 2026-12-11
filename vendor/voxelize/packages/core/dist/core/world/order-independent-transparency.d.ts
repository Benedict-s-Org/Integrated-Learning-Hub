import { type Camera, type Material, type Object3D, type Renderer, RenderTarget, Scene, type Texture, Vector2, Vector4 } from "three/webgpu";
/**
 * The depth weight of a blended fragment, by its distance from the camera
 * in blocks: `scale / (1 + d / nearDistance + (d / farDistance)⁶)`,
 * clamped to `[min, max]`. Layers within `nearDistance` weigh about the
 * same, and past it a layer twice as far weighs about half, so the alpha
 * in the weight (more opaque layers count more) decides most of a mix, as
 * compositing back to front would: a clear pane at the camera does not wash
 * out the coloured glass behind it. Past `farDistance` the weight falls off
 * fast; the clamp keeps the half-float sums in range.
 */
export type OrderIndependentWeights = {
    scale: number;
    nearDistance: number;
    farDistance: number;
    min: number;
    max: number;
};
/**
 * Order-independent transparency (weighted blended): every blended surface
 * the world draws — glass, water, cutouts' translucent texels, particles,
 * sprites, effects — accumulates into one target in any order and is
 * composited once over the scene, so no draw order can paint one layer over
 * another that is in front of it. See `World.prepareTransparency`.
 */
export type OrderIndependentTransparencyOptions = {
    /**
     * The texel alpha at or above which a see-through block's texel is solid:
     * it draws with the cutouts and writes depth instead of blending.
     */
    solidTexelAlpha: number;
    weights: OrderIndependentWeights;
};
export declare const defaultOrderIndependentTransparencyOptions: OrderIndependentTransparencyOptions;
/**
 * The bands of the transparent list while the scene renders with blended
 * layers accumulated. Anything at a negative render order (the sky, its
 * clouds) or at {@link OIT_CLOSE_RENDER_ORDER} and above (selection boxes,
 * labels) keeps its own order and draws normally around the bands.
 */
/** Transparent materials that write depth: cutouts, solid texels, masks. */
export declare const OIT_DEPTH_WRITING_RENDER_ORDER = -0.75;
/** Switches the scene's target to the accumulation target. */
export declare const OIT_OPEN_RENDER_ORDER = -0.5;
/** Every blended material, accumulated in whatever order the list has. */
export declare const OIT_BLENDED_RENDER_ORDER = 0;
/**
 * With a separating surface in view (see `OrderIndependentSeparator`):
 * composites what lies behind it, then draws the blended band again for
 * the surface and what lies in front of it.
 */
export declare const OIT_SPLIT_RENDER_ORDER = 999998;
/** Switches back and composites the accumulation over the scene. */
export declare const OIT_CLOSE_RENDER_ORDER = 999999;
/**
 * Transparent materials that cannot accumulate (additive light, which needs
 * no order, and blend modes the accumulation cannot express) draw here,
 * over the composite.
 */
export declare const OIT_AFTER_RENDER_ORDER = 999999.5;
/** Set `material.userData[ORDER_INDEPENDENT_KEY] = false` to keep a material out. */
export declare const ORDER_INDEPENDENT_KEY = "orderIndependent";
/** How a blended material's colour reaches the accumulation. */
export type BlendedKind = "straight" | "premultiplied";
/**
 * A surface whose far side is only ever seen through it, the way water
 * refracts what lies beyond it: per pixel, every blended fragment behind
 * its nearest face (by `depth`) is composited into the scene first, so the
 * surface can read it, and the face itself and everything in front of it
 * accumulate afterwards. The surface needs no rule of its own: its nearest
 * face lies at that depth, and any face of it farther back is behind it
 * like anything else, so water seen through water is refracted too.
 */
export type OrderIndependentSeparator = {
    /** This frame's depth of the nearest separating face, or null with none in view. */
    depth: () => Texture | null;
    /** How far behind that face, in blocks, a fragment has to be to count as behind it. */
    bias: number;
};
/** Which fragments of a blended material a pass keeps. */
export declare const OIT_PHASE_ALL = 0;
export declare const OIT_PHASE_BEHIND = 1;
export declare const OIT_PHASE_FRONT = 2;
export { OIT_PHASE_IDLE } from "./oit-covering";
export { coveringAlpha, OIT_COVERING_ALPHA } from "./oit-covering";
/**
 * Whether a material can accumulate, and how: it blends (normal blending,
 * or custom blending equal to it, straight or premultiplied), writes colour
 * and no depth, and is a node material whose output the accumulation's
 * encoder reads (three hands a `fragmentNode` material no render-target
 * outputs, so one cannot accumulate).
 */
export declare function blendedKindOf(material: Material): BlendedKind | null;
/** Why a render of the scene drew its blended layers in list order. */
export type OrderIndependentSkipReason = "canvas" | "no-depth-texture" | "multisampled" | "not-perspective" | "special-depth";
export type OrderIndependentStats = {
    /** Renders that accumulated their blended layers. */
    opened: number;
    /** Renders with the armed camera that could not, by reason. */
    skipped: Partial<Record<OrderIndependentSkipReason, number>>;
    /** Materials found able to accumulate. */
    adopted: number;
    /** Blended materials that cannot accumulate and draw over the composite. */
    drawnAfter: string[];
};
/**
 * Weighted blended order-independent transparency for one scene, as a
 * frame of passes ({@link render}):
 *
 * 1. The scene, without its blended band: three's lists draw as always,
 *    but each blended draw (and each draw that must come after them) is
 *    kept instead of drawn.
 * 2. The kept blended draws, into an accumulation target that shares the
 *    scene's depth (tested, not written), each material's own colour
 *    turned into the weighted sums by a render-target output (`mrt`) the
 *    renderer lays over every material. With a separating surface in view
 *    the band draws twice: first what lies behind the surface, composited,
 *    then the surface and what lies in front of it.
 * 3. The composite over the scene.
 * 4. The draws that come after the blended layers (additive light,
 *    overlays, labels).
 *
 * The kept draws replay through one marker object's draw, so no pass
 * walks the scene again. Adopted materials draw their ordinary colour in
 * every other render (a shadow cascade, an inventory scene): only the
 * accumulation passes carry the encoder.
 */
export declare class OrderIndependentTransparency {
    /** The scene whose renders accumulate. */
    private readonly scene;
    private readonly hooks;
    readonly uniforms: {
        /**
         * OIT_PHASE_*: which side of the separating surface a pass keeps. It
         * changes between the passes of one render, so it lives in the
         * render's shared group and moves it on (`setPhase`): one small write
         * a pass. In an object's own group every blended draw rewrote its
         * buffer twice a frame, ~350 writes over a lake.
         */
        phase: import("./shading").ValueUniform<-1>;
        /** (scale, near distance, far distance, unused) of the depth weight. */
        weight: import("./shading").ValueUniform<Vector4>;
        /** The depth weight's clamp. */
        weightRange: import("./shading").ValueUniform<Vector2>;
        separatorDepth: import("three/webgpu").TextureNode<"vec4">;
        separatorBias: import("./shading").ValueUniform<0>;
    };
    readonly stats: OrderIndependentStats;
    private readonly kinds;
    private readonly composite;
    private readonly compositeMaterial;
    private readonly compositeInputs;
    private readonly encoder;
    private accumulation;
    /** The accumulation that has had its first render (`readyAccumulation`). */
    private renderedInto;
    private readonly reportedSkips;
    private isAccumulating;
    /** Whether an object is in the scene, asked once per frame. */
    private readonly membership;
    private frame;
    /** The scene pass's kept draws, reused frame to frame. */
    private readonly blended;
    private readonly after;
    private blendedCount;
    private afterCount;
    /** The last draw kept of each object this frame, to drop a double pass's second. */
    private readonly lastKept;
    /** The object whose draw replays a list of kept draws. */
    private readonly marker;
    private readonly markerScene;
    /** Kept draws with their transmittance forks, for `drawTransmittance`. */
    private readonly transmitting;
    private transmittance;
    /** Kept draws with their volume thickness forks, for `drawVolumeThickness`. */
    private readonly thickening;
    /** Whether the glass layer drew this frame (the volumes add into it). */
    private isTransmittanceDrawn;
    constructor(
    /** The scene whose renders accumulate. */
    scene: Object3D, options: OrderIndependentTransparencyOptions, hooks?: {
        /**
         * The scene's colour as blended layers are about to draw over it:
         * once as the accumulation opens, and again after a split, when it
         * also holds what lies behind the separating surface.
         */
        onOpen?: (renderer: Renderer, target: RenderTarget) => void;
        /**
         * Right before the closing composite, with the scene's target bound:
         * whatever lies behind the blended layers and could not draw before
         * them (a deck of cloud marched after the scene) draws here, under
         * them. `layers` is the weight target: per pixel, the layers'
         * weighted alpha (r) and that times their view depth (g).
         */
        beforeComposite?: (renderer: Renderer, camera: Camera, layers: Texture) => void;
        /**
         * Between renders, with the scene's target bound, before the draws
         * kept for after the blended layers (their composite is done, or
         * there were none): a draw among them that needs a pass of its own
         * first, into another target, makes it here.
         */
        beforeAfter?: (renderer: Renderer, camera: Camera) => void;
        separator?: OrderIndependentSeparator;
        /**
         * Glass seen through glass. A blended material's transmittance fork
         * (null for anything that does not filter what lies behind it): where
         * a frame's kept draws have any, they draw again with their forks,
         * before the accumulation, into a layer that multiplies what each lets
         * through, tested against the scene's depth. A yellow pane behind a
         * blue one leaves green there. {@link onTransmittance} gets that
         * layer, or null for a frame without one.
         */
        transmittanceOf?: (material: Material) => Material | null;
        onTransmittance?: (layer: Texture | null) => void;
        /**
         * A solid drawn as glass (ice). A blended material's thickness fork
         * (null for anything that is not a volume): where a frame's kept
         * draws have any and the glass layer drew, they draw again with their
         * forks into that layer's alpha (each face adding its signed way to
         * the scene), so per pixel it holds the view's path through the
         * solids.
         * {@link onVolumeThickness} hears whether it did.
         */
        volumeThicknessOf?: (material: Material) => Material | null;
        onVolumeThickness?: (isDrawn: boolean) => void;
    });
    /** Whether this frame's blended layers are accumulating right now. */
    get isOpen(): boolean;
    setWeights(weights: OrderIndependentWeights): void;
    /**
     * Whether `material` draws in the blended band. The answer is kept per
     * material; nothing about the material changes.
     */
    adopt(material: Material): boolean;
    /** {@link adopt}, for a warmup. */
    adoptBeforeCompile(material: Material): boolean;
    /**
     * The band of a transparent item of this scene (see
     * {@link OIT_BLENDED_RENDER_ORDER}), or undefined to place it by its own
     * render order: an item of another scene, the sky, an overlay.
     */
    bandOf(object: Object3D, material: Material | undefined): number | undefined;
    /**
     * Draws `scene` from `camera` into `target` (which must hold a depth
     * texture), its blended layers order-independent. A target that cannot
     * share its depth draws them in list order, and says why once.
     */
    render(renderer: Renderer, scene: Scene, camera: Camera, target: RenderTarget): void;
    /**
     * Where the accumulation draws for a scene drawn into `target`: its
     * targets and the outputs it lays over every material. For a warmup that
     * builds the blended pipelines before their first frame.
     */
    accumulationPass(target: RenderTarget): {
        target: RenderTarget<Texture<unknown, import("three").TextureEventMap>, import("three").RenderTargetEventMap>;
        mrt: import("three/webgpu").MRTNode;
    };
    private isInScene;
    dispose(): void;
    /**
     * The render-target outputs laid over every material in an accumulation
     * pass: the material's own colour (three's `output`) turned into the
     * weighted sums. Premultiplied colour times the weight into the first
     * target, whose alpha accumulates coverage (`1 - Π(1 - a)`) through its
     * blend state; alpha times the weight into the second's red, and that
     * times the fragment's view depth into its green, so a pass after the
     * band can tell where the layers it composited stand. A pass split at
     * the separating surface first drops the fragments on the side it does
     * not keep.
     */
    private createEncoder;
    /** Moves the pass phase, uploading the render group once if it changed. */
    private setPhase;
    /** One accumulation pass of the kept blended draws. */
    private accumulate;
    /** Draws the accumulation over the scene target. */
    private compose;
    /**
     * Draws `count` kept draws, in the order the scene pass kept them, from
     * inside the marker's draw: the renderer is mid-render there, so each
     * draw is three's own, with the scene, lights and clipping it was kept
     * with.
     */
    private replay;
    /** Lets go of the kept draws' objects past `count`, and the rest's refs. */
    private release;
    /**
     * Makes the accumulation target for `target` and gives a new one its
     * first render, with the scene still to draw.
     *
     * three clears the depth of a render target the first time it renders
     * into it with the depth auto-clear off, so that a new target starts from
     * far depth. The accumulation's depth is the scene's own, and a new
     * accumulation is made at every size: first rendered into once the scene
     * had drawn, that clear wiped the depth the scene had just written, and
     * for one frame at each new size (every frame of a window being dragged)
     * the blended layers drew over whatever stood in front of them: water
     * and glass through a hillside, a tank through its floor. Rendered into
     * here instead, an empty pass that clears, the clear lands on a depth
     * nothing has drawn into yet.
     */
    private readyAccumulation;
    private accumulationFor;
    /**
     * The kept draws that filter what lies behind them, again, with their
     * transmittance forks (`transmittanceOf`): into a layer cleared to all
     * light through, on the scene's own depth (tested, never written), so the
     * forks multiply per pixel what the panes in front of the scene let
     * through. Skipped, and reported as null, in a frame with none.
     */
    private drawTransmittance;
    /** The transmittance layer, on `target`'s depth, sized as it is. */
    private transmittanceFor;
    /**
     * The kept draws that are volumes (`volumeThicknessOf`), again, with
     * their thickness forks: into the alpha of the glass layer the panes'
     * transmittance just drew (on the scene's depth, tested, never written),
     * each face adding its signed way to the scene, so per pixel the layer
     * holds the view's path through the solids in front of the scene.
     * Skipped in a frame with none, or without the layer.
     */
    private drawVolumeThickness;
    /** Frees the transmittance layer, never the depth texture it borrows. */
    private releaseTransmittance;
    /** Frees the accumulation target but never the depth texture it borrows. */
    private releaseAccumulation;
    private skip;
}
//# sourceMappingURL=order-independent-transparency.d.ts.map