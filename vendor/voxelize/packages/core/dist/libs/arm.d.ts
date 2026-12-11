import * as THREE from "three/webgpu";
import { Inputs } from "../core/inputs";
import { CanvasBox } from "./canvas-box";
export type ArmOptions = {
    armObject?: THREE.Object3D;
    armObjectOptions: ArmObjectOptions;
    blockObjectOptions?: ArmObjectOptions;
    armColor?: string | THREE.Color;
    armTexture?: THREE.Texture;
    /**
     * Paints the bare arm each time it is built, in place of `armColor` and
     * `armTexture`. The arm's box is rebuilt whenever a held object is put
     * away, so art painted once from outside is lost at the next swap; a
     * painter is asked again every time. The box points its top at the view:
     * its `top` face is the hand's end.
     *
     * @example
     * new Arm({
     *   armPainter: (arm) => {
     *     arm.paint("all", new THREE.Color("#548ca8"));
     *     arm.paint("top", new THREE.Color("#96baff"));
     *   },
     * });
     */
    armPainter?: (arm: CanvasBox) => void;
    customObjectOptions?: Record<string, ArmObjectOptions>;
    receiveShadows?: boolean;
    receiveHeldObjectShadows?: boolean;
    minOccluderDepth?: number;
    /**
     * How far the viewmodel reaches into the world, as a share of the
     * distance it is drawn at: placed with {@link Arm.updateShadowBody},
     * its shadows are looked up at that scale about the eye, so a block drawn
     * two blocks down the screen is shaded where a hand would hold it.
     */
    shadowReach?: number;
    /**
     * How far whatever the arm holds sinks below its rest, in the arm's
     * units, while {@link Arm.recovery} is 0: a game whose swings land harder
     * for waiting shows the hand coming back. It rises with the recovery,
     * late (by the cube of it), so it is up only once the next swing is
     * full. 0, the default, never sinks.
     */
    recoveryDip?: number;
};
/**
 * A slow breathing sway the held object makes while it is at rest: neither
 * swinging nor being swapped. It is laid on top of the rest pose each frame
 * and taken off again before the next, so it never accumulates, and it
 * keeps real time, so every frame rate sees the same sway.
 */
export type ArmIdleSway = {
    /** The point it sways about, in the arm's frame: where it is held. */
    pivot: THREE.Vector3;
    /** Seconds per breath. */
    breathSeconds: number;
    /** How far it rises at the top of a breath. */
    breathLift: number;
    /** How far it tips back toward the eye at the top of a breath, radians. */
    breathTilt: number;
    /**
     * Seconds per drift from one side to the other and back. Not a multiple
     * of a breath, so the two never settle into one short loop.
     */
    driftSeconds: number;
    /** How far it drifts to either side. */
    driftReach: number;
    /** How far it rolls into the drift, radians. */
    driftRoll: number;
    /** Seconds it takes to come in once the object is at rest. */
    fadeInSeconds: number;
    /** Seconds it takes to leave when a swing starts. */
    fadeOutSeconds: number;
};
export type ArmObjectOptions = {
    position: THREE.Vector3;
    quaternion: THREE.Quaternion;
    swingPositions?: THREE.Vector3[];
    swingQuaternions?: THREE.Quaternion[];
    swingTimes?: number[];
    /**
     * How far through a swing (0 to 1) it has to be before another swing
     * request restarts it. Earlier requests are dropped, and not sent to
     * peers, so a strike that has started always lands. 0, the default,
     * restarts on every request.
     */
    swingRestartAfter?: number;
    /**
     * Seconds a restarted swing takes to ease out of the pose it interrupted
     * instead of snapping to its first key. 0, the default, snaps.
     */
    swingRestartBlend?: number;
    /** A breathing sway while the object is at rest. None by default. */
    idleSway?: ArmIdleSway;
    /**
     * The field of view, in degrees, the object is posed for. While it is
     * held, the arm keeps it the size and place on screen it has at that
     * field of view, whatever {@link Arm.viewCamera} is drawn at, so a pose
     * tuned once holds when a player widens or narrows the view. Unset, the
     * object follows the camera's field of view like the world does.
     */
    fixedFov?: number;
};
export declare class Arm extends THREE.Group {
    options: ArmOptions;
    private mixer;
    private armSwingClip;
    private blockSwingClip;
    private swingAnimation;
    private customSwingClips;
    /**
     * An internal clock instance for calculating delta time.
     */
    private timer;
    private isTransitioning;
    private transitionStartTime;
    private transitionDuration;
    private transitionDirection;
    private pendingArmObject;
    private pendingCustomType;
    private initialArmY;
    private targetArmY;
    private currentArmObject;
    /** The options of what the arm holds now: its rest, swing and sway. */
    private currentObjectOptions;
    private readonly restartFromPosition;
    private readonly restartFromQuaternion;
    private restartBlendLeft;
    private restartBlendSeconds;
    /** Whether {@link holdSwingAt} has the swing pinned at one moment. */
    private isSwingHeld;
    private swayClock;
    private swayWeight;
    private swayedObject;
    private readonly swayTurn;
    private readonly swayShift;
    private readonly swayPivot;
    /**
     * How far the holder has come back since their last swing, 0 to 1. The
     * game sets it every frame; while it is under 1 the held object sinks by
     * {@link ArmOptions.recoveryDip}.
     */
    recovery: number;
    private dippedObject;
    private dipShift;
    /**
     * The body the arm and whatever it holds are shaded as: where the
     * viewmodel is held in the world and what of the player's own body it
     * ignores ({@link updateShadowBody}).
     */
    readonly shadowBody: import("..").EntityShadowBody;
    /**
     * The arm's own copy of each material a held object arrives with, set up
     * once. A held object usually shares its materials with every other copy
     * of the same thing (an item's cached mesh is cloned into each hand with
     * one material), so the arm never sets up a material it is handed.
     */
    private heldMaterials;
    private ownHeldMaterials;
    /**
     * The listener on each source material that frees its held copy when the
     * source goes, kept so {@link dispose} can take it off again: a source
     * shared page-wide (item art kept across a world switch) otherwise held
     * this arm, and the world it reads, for the rest of the page.
     */
    private heldMaterialListeners;
    private shadowSelfBounds;
    /** No bounds: radius 0 (a Vector4 starts at w = 1, a unit sphere). */
    private readonly noShadowSelfBounds;
    heldLightColor: THREE.Color;
    /**
     * The camera the arm's scene is drawn with, which an object posed for a
     * {@link ArmObjectOptions.fixedFov} is held against.
     */
    viewCamera: THREE.PerspectiveCamera | null;
    /**
     * Whether a left click plays the default arm swing. Consumers that own the
     * left click and drive their own held-object animation (e.g. a gun with its
     * own recoil) can disable this so the melee swing does not fight and rotate
     * their viewmodel. Explicit {@link doSwing} calls are unaffected.
     */
    isClickSwingEnabled: boolean;
    emitSwingEvent: () => void;
    constructor(options?: Partial<ArmOptions>);
    /**
     * Places the arm's and the held object's shadows for this frame.
     *
     * @param viewToWorld Where the viewmodel's scene sits in the world: the eye
     * camera's world matrix times the viewmodel camera's inverse. The
     * viewmodel is then shaded where it would be held, at
     * {@link ArmOptions.shadowReach} of the distance it is drawn at, and
     * nothing inside the body it belongs to ({@link setShadowSelfBounds})
     * shades any of its faces. A vector instead offsets the viewmodel's own,
     * unrotated frame into the world.
     */
    updateShadowBody(viewToWorld?: THREE.Matrix4 | THREE.Vector3): void;
    /**
     * The body the viewmodel belongs to, as its world-space bounding sphere
     * (`Character.shadowSelfBounds`), shared by reference so the body keeps it
     * current. With a placed viewmodel nothing inside it shades the arm or
     * the held object, which lets the body cast its own shadow from just
     * behind the eye. `null` for none.
     */
    setShadowSelfBounds(bounds: THREE.Vector4 | null): void;
    /**
     * Connect the arm to the given input manager. This will allow the arm to listen to left
     * and right clicks to play arm animations. This function returns a function that when called
     * unbinds the arm's keyboard inputs.
     *
     * @param inputs The {@link Inputs} instance to bind the arm's keyboard inputs to.
     * @param namespace The namespace to bind the arm's keyboard inputs to.
     */
    connect: (inputs: Inputs, namespace?: string) => () => void;
    /**
     * Set a new object for the arm. If `animate` is true, the transition will be animated.
     *
     * @param object New object for the arm
     * @param animate Whether to animate the transition
     */
    setArmObject: (object: THREE.Object3D | undefined, animate: boolean, customType?: string) => void;
    /**
     * Let the object in hand go. The bare arm is the arm's own, so its
     * canvases and materials go with it. A held object wears the arm's cached
     * copies of shared materials (kept for the next equip) and often shares
     * its geometry with the world's block meshes, so only the renderer's state
     * for it is released (`releaseObject`): dropped without that, every swap
     * left the outgoing object alive behind its render objects.
     */
    private dropCurrent;
    private setArm;
    private setBlock;
    private setCustomObject;
    /** Point every mesh of a held object at the arm's own copy of its material. */
    private adoptHeldMaterials;
    private heldMaterialFor;
    /**
     * Let go of what the arm made for held items: their materials, and the
     * listeners it put on the materials they were made from.
     */
    dispose: () => void;
    /** The held items' light colour, one node every held material reads. */
    private heldLightNode;
    /**
     * The held output over each base output node (null: three's own), lit or
     * lit and shadowed: one node per base, so held items whose materials
     * share an output share one graph and a new item builds none.
     */
    private readonly heldOutputs;
    private heldOutput;
    /** A held item lit by the light at the arm (no shadow). */
    private setUpHeldLighting;
    /** A held item lit by the light at the arm, under the sun's shadow. */
    private setUpHeldShadow;
    private shouldReceiveArmShadows;
    private shouldReceiveHeldObjectShadows;
    /**
     *
     * Update the arm's animation. Note that when a arm is attached to a control,
     * `update` is called automatically within the control's update loop.
     */
    update(): void;
    /**
     * Scale the arm across the view, about its axis, so an object posed for a
     * fixed field of view projects as it would there: a point drawn at
     * `x / -z` lands where it would at `fixedFov` once x and y are scaled by
     * the ratio of the two fields' tangents. Depth is left alone, so nothing
     * comes nearer the eye.
     */
    private holdFixedFov;
    /**
     * Swing what the arm holds and send the swing to the network, so peers
     * swing too. A request the swing in progress is not ready for (see
     * {@link ArmObjectOptions.swingRestartAfter}) does neither, so peers see
     * exactly the swings the holder sees. Returns whether a swing started.
     */
    doSwing: () => boolean;
    /**
     * How far through its swing the held object is, 0 to 1, or null when it
     * is not swinging.
     */
    get swingProgress(): number | null;
    /**
     * Pin the held object's swing `seconds` into it, or release it with
     * `null`. A pinned swing shows that one frame, with no sway, until it is
     * released and the object is back at rest. For stills of a swing and the
     * tests that check one; play never needs it.
     */
    holdSwingAt: (seconds: number | null) => void;
    /**
     * Paint the arm with a texture or color. Only works when showing the empty arm (no held object).
     */
    paintArm: (texture: THREE.Texture | THREE.Color) => void;
    /**
     * Play the "swing" animation, unless the swing in progress is not yet
     * {@link ArmObjectOptions.swingRestartAfter} of the way through. Returns
     * whether a swing started.
     */
    private playSwingAnimation;
    /** Ease a restarted swing out of the pose it interrupted. */
    private easeSwingRestart;
    /**
     * Lay this frame's idle sway on the held object: it fades in while the
     * object is at rest and out while it swings or is swapped, on a clock
     * that keeps real time.
     */
    private layIdleSway;
    /**
     * Lay this frame's recovery dip on the held object, over its sway: none
     * while a swing is pinned for a still, so the still shows the pose.
     */
    private layRecoveryDip;
    /** Take last frame's recovery dip back off the object it was laid on. */
    private liftRecoveryDip;
    /** Take last frame's idle sway back off the object it was laid on. */
    private liftIdleSway;
}
//# sourceMappingURL=arm.d.ts.map