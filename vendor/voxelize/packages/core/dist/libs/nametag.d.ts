import { Camera, Scene } from "three/webgpu";
import { SpriteText } from "./sprite-text";
/**
 * How a name tag behaves with distance from the camera, in world units.
 */
export type NameTagDistance = {
    /**
     * Up to this distance the tag shows at full opacity.
     */
    fadeStart: number;
    /**
     * By this distance the tag has faded out completely, and past it the tag
     * is not drawn at all, so a crowd of far tags costs no draw calls.
     * `Infinity` keeps the tag at every distance.
     */
    fadeEnd: number;
    /**
     * Within this distance the tag draws over everything, so it stays
     * readable through thin cover and never flickers behind it. Past it the
     * tag is depth tested like the world around it, so terrain between the
     * camera and a far tag hides it instead of letting it show through.
     * `Infinity` never depth tests.
     */
    seeThroughDistance: number;
};
/**
 * Parameters to create a name tag.
 */
export type NameTagOptions = Partial<NameTagDistance> & {
    /**
     * The font face to create the name tag. Defaults to `"monospace"`.
     */
    fontFace?: string;
    /**
     * The font size to create the name tag. Defaults to `0.1`.
     */
    fontSize?: number;
    /**
     * The y-offset of the nametag moved upwards. Defaults to `0`.
     */
    yOffset?: number;
    /**
     * The color of the name tag. Defaults to `0xffffff`.
     */
    color?: string;
    /**
     * The background color of the name tag. Defaults to `0x00000077`.
     */
    backgroundColor?: string;
};
/**
 * How opaque a name tag is at `distance` from the camera: 1 up to
 * `fadeStart`, 0 from `fadeEnd` on, and eased in between (smoothstep), so a
 * tag neither pops out nor lingers as a faint smear at the edge.
 */
export declare function nameTagFade(distance: number, fadeStart: number, fadeEnd: number): number;
/**
 * A class that allows you to create a name tag mesh. This name tag mesh also supports colored text
 * using the {@link ColorText} syntax. Name tags can be treated like any other mesh.
 *
 * A name tag is a label, not world geometry: it does not take the scene's
 * fog (`material.fog` is off), and it fades out with camera distance
 * ({@link NameTagDistance}) instead. It is a world-sized sprite, so on
 * screen it shrinks with distance like everything else until the fade
 * retires it.
 *
 * ![Name tag](/img/docs/nametag.png)
 *
 * @noInheritDoc
 */
export declare class NameTag extends SpriteText {
    /**
     * The distance behaviour a tag uses wherever its own options leave a
     * field unset. Read on every draw, so an app can set it once at startup,
     * before or after its first tags exist. The engine default keeps every
     * tag at every distance, drawn over everything.
     */
    static distanceDefaults: NameTagDistance;
    /**
     * Global switch for the distance behaviour. Off, tags behave as they did
     * before distance fading existed: drawn at every distance, over
     * everything, and taking the scene's fog like the world around them. The
     * fade, the cull and the depth test read it on every draw; the fog is
     * set when a tag is made. For side-by-side comparisons.
     */
    static distanceFade: boolean;
    /** This tag's own fade start; unset uses {@link NameTag.distanceDefaults}. */
    fadeStart?: number;
    /** This tag's own fade end; unset uses {@link NameTag.distanceDefaults}. */
    fadeEnd?: number;
    /** This tag's own see-through range; unset uses {@link NameTag.distanceDefaults}. */
    seeThroughDistance?: number;
    private baseOpacity;
    /** The camera of this tag's latest draw, which the wake check measures from. */
    private viewer;
    /** The layers mask put aside while the tag is past its fade end. */
    private parkedLayers;
    private isParked;
    constructor(text: string, options?: Partial<NameTagOptions>);
    /**
     * How opaque the owner wants the tag (a label fading out with its owner).
     * The distance fade multiplies it on every draw, so set this rather than
     * `material.opacity`, which the fade rewrites.
     */
    get opacity(): number;
    set opacity(opacity: number);
    /**
     * Fade, depth test and retire the tag for the camera about to draw it.
     * Three calls this only for tags it draws, so the per-frame cost follows
     * the tags on screen, and it allocates nothing.
     */
    onBeforeRender(_renderer: unknown, _scene: Scene, camera: Camera): void;
    /**
     * A retired tag is never drawn, so it cannot see the camera come back in
     * range from its draw hook. The scene's matrix pass reaches it every frame
     * regardless, and that is where it rejoins: one distance check, and only
     * for retired tags.
     */
    updateMatrixWorld(force?: boolean): void;
    private distanceSquaredTo;
    private park;
    private unpark;
}
//# sourceMappingURL=nametag.d.ts.map