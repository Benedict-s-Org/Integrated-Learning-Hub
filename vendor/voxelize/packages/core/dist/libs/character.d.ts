import { Color, Group, Object3D, Quaternion, Vector3, Vector4 } from "three/webgpu";
import { type EntityShadowBody } from "../core/world/entity-shadow-uniforms";
import { CanvasBox, CanvasBoxOptions } from "./canvas-box";
import { HeadLedBodyOptions } from "./head-led-body";
import { NameTag, NameTagOptions } from "./nametag";
/**
 * Parameters to create a character's head.
 * Defaults to:
 * ```ts
 * {
 *   gap: 0.1 * CHARACTER_SCALE,
 *   layers: 1,
 *   side: THREE.DoubleSide,
 *   width: 0.5 * CHARACTER_SCALE,
 *   widthSegments: 16,
 *   height: 0.25 * CHARACTER_SCALE,
 *   heightSegments: 8,
 *   depth: 0.5 * CHARACTER_SCALE,
 *   depthSegments: 16,
 *   neckGap: 0.05 * CHARACTER_SCALE,
 * }
 * ```
 * where `CHARACTER_SCALE` is 0.9.
 */
type ColorCanvasBoxOptions = CanvasBoxOptions & {
    color: Color | string;
};
export type HeadOptions = ColorCanvasBoxOptions & {
    /**
     * The distance between the head and the body.
     */
    neckGap?: number;
    faceColor: Color | string;
};
/**
 * Parameters to create a character's body.
 * Defaults to:
 * ```ts
 * {
 *   gap: 0.1 * CHARACTER_SCALE,
 *   layers: 1,
 *   side: THREE.DoubleSide,
 *   width: 1 * CHARACTER_SCALE,
 *   widthSegments: 16,
 * }
 * ```
 * where `CHARACTER_SCALE` is 0.9.
 */
export type BodyOptions = ColorCanvasBoxOptions;
/**
 * Parameters to create the legs of a character.
 * Defaults to:
 * ```ts
 * {
 *   gap: 0.1 * CHARACTER_SCALE,
 *   layers: 1,
 *   side: THREE.DoubleSide,
 *   width: 0.25 * CHARACTER_SCALE,
 *   widthSegments: 3,
 *   height: 0.25 * CHARACTER_SCALE,
 *   heightSegments: 3,
 *   depth: 0.25 * CHARACTER_SCALE,
 *   depthSegments: 3,
 *   betweenLegsGap: 0.2 * CHARACTER_SCALE,
 * }
 * ```
 * where `CHARACTER_SCALE` is 0.9.
 */
export type LegOptions = ColorCanvasBoxOptions & {
    /**
     * The gap between the legs.
     */
    betweenLegsGap?: number;
};
/**
 * Parameters to create a character's arms.
 * Defaults to:
 * ```ts
 * {
 *   gap: 0.1 * CHARACTER_SCALE,
 *   layers: 1,
 *   side: THREE.DoubleSide,
 *   width: 0.25 * CHARACTER_SCALE,
 *   widthSegments: 8,
 *   height: 0.5 * CHARACTER_SCALE,
 *   heightSegments: 16,
 *   depth: 0.25 * CHARACTER_SCALE,
 *   depthSegments: 8,
 *   shoulderGap: 0.05 * CHARACTER_SCALE,
 *   shoulderDrop: 0.25 * CHARACTER_SCALE,
 * }
 * ```
 */
export type ArmsOptions = ColorCanvasBoxOptions & {
    /**
     * The distance from the top of the body to the top of the arms.
     */
    shoulderDrop?: number;
    /**
     * The distance between the body and each arm.
     */
    shoulderGap?: number;
};
/**
 * Parameters to create a character.
 */
export type CharacterOptions = {
    /**
     * The lerp factor of the swinging motion of the arms and legs. Defaults to `0.8`.
     */
    swingLerp?: number;
    /**
     * The speed at which the arms swing when the character is moving. Defaults to `1.4`.
     */
    walkingSpeed?: number;
    /**
     * How much the body shifts its weight from foot to foot as it walks: a
     * small roll over the planted foot and a dip as the feet pass their
     * widest, read off the legs so it follows any gait. `1` is a natural walk,
     * `0` turns it off. Defaults to `1`.
     */
    walkSway?: number;
    /**
     * The speed at which the arms stroke when the character is swimming. Defaults to `1.8`.
     */
    swimmingSpeed?: number;
    /**
     * The speed at which the arms swing when the character is idle. Defaults to `0.06`.
     */
    idleArmSwing?: number;
    /**
     * The lerp factor of the character's position change, expressed per frame
     * at 60 FPS and renormalized to the real frame delta. Defaults to `0.7`.
     */
    positionLerp?: number;
    /**
     * The lerp factor of the character's rotation change, expressed per frame
     * at 60 FPS and renormalized to the real frame delta. Defaults to `0.2`.
     */
    rotationLerp?: number;
    /**
     * Lerp factor when entering the swimming pose. Defaults to `0.12`.
     */
    swimEnterLerp?: number;
    /**
     * Lerp factor when exiting the swimming pose. Defaults to `0.05`.
     */
    swimExitLerp?: number;
    nameTagOptions?: Partial<NameTagOptions>;
    /**
     * Let the head lead the body ({@link HeadLedBody}): a standing body holds
     * its heading while the look stays within `reach` of it, and a walking
     * body faces where it travels, so a watcher turns its head before it
     * turns its body. Off by default: head and body share every direction.
     */
    headLedBody?: HeadLedBodyOptions;
    /**
     * Whether the boxes get the default colours (`paintDefaultColors`) as they
     * are built. Defaults to `true`. A character that is repainted right away,
     * or whose boxes only stand as the frame of a mesh drawn in their place,
     * passes `false`: painting gives each face canvas a 2D context, and the
     * browser finalizes contexts one by one when the character is collected
     * (a crowd streaming in and out cost whole-second garbage collections).
     */
    isPaintedOnBuild?: boolean;
    /**
     * Parameters to create the character's head.
     */
    head?: Partial<HeadOptions>;
    /**
     * Parameters to create the character's body.
     */
    body?: Partial<BodyOptions>;
    /**
     * Parameters to create the character's legs.
     */
    legs?: Partial<LegOptions>;
    /**
     * Parameters to create the character's arms.
     */
    arms?: Partial<ArmsOptions>;
    /**
     * Whether this character should receive shadows. Defaults to `false`.
     */
    receiveShadows?: boolean;
    /**
     * Slack in blocks around the body's bounding sphere
     * ({@link Character.shadowSelfBounds}) for the shadow-map filter's reach
     * and a frame of motion. Defaults to `0.1`.
     */
    shadowSelfBoundsMargin?: number;
    /**
     * Draw each body part in one call instead of six (`CanvasBoxOptions.mergeFaces`).
     * Painting is unchanged; a consumer that swaps or re-reads the parts'
     * per-face materials as draw state needs the per-face path. Defaults to
     * `false`.
     */
    mergeBoxFaces?: boolean;
};
export declare const defaultCharacterOptions: CharacterOptions;
export declare const defaultHeadOptions: HeadOptions;
export declare const defaultBodyOptions: BodyOptions;
export declare const defaultArmsOptions: ArmsOptions;
export declare const defaultLegsOptions: LegOptions;
/**
 * The default Voxelize character. This can be used in `Peers.createPeer` to apply characters onto
 * multiplayer peers. This can also be **attached** to a `RigidControls` instance to have a character
 * follow the controls.
 *
 * When `character.set` is called, the character's head will be lerp to the new rotation first, then the
 * body will be lerp to the new rotation. This is to create a more natural looking of character rotation.
 *
 * # Example
 * ```ts
 * const character = new VOXELIZE.Character();
 *
 * // Set the nametag content.
 * character.username = "<placeholder>";
 *
 * // Load a texture to paint on the face.
 * world.loader.addTexture(FunnyImageSrc, (texture) => {
 *   character.head.paint("front", texture);
 * })
 *
 * // Attach the character to a rigid controls.
 * controls.attachCharacter(character);
 * ```
 *
 * ![Character](/img/docs/character.png)
 *
 * @noInheritDoc
 */
export declare class Character extends Group {
    /**
     * Parameters to create a Voxelize character.
     */
    options: CharacterOptions;
    /**
     * The sub-mesh holding the character's head.
     */
    headGroup: Group;
    /**
     * The sub-mesh holding the character's body.
     */
    bodyGroup: Group;
    /**
     * The sub-mesh holding the character's left arm.
     */
    leftArmGroup: Group;
    /**
     * The sub-mesh holding the character's right arm.
     */
    rightArmGroup: Group;
    /**
     * The sub-mesh holding the character's left leg.
     */
    leftLegGroup: Group;
    /**
     * The sub-mesh holding the character's right leg.
     */
    rightLegGroup: Group;
    /**
     * The actual head mesh as a paint-able `CanvasBox`.
     */
    head: CanvasBox;
    /**
     * The actual body mesh as a paint-able `CanvasBox`.
     */
    body: CanvasBox;
    /**
     * The actual left arm mesh as a paint-able `CanvasBox`.
     */
    leftArm: CanvasBox;
    /**
     * The actual right arm mesh as a paint-able `CanvasBox`.
     */
    rightArm: CanvasBox;
    /**
     * The actual left leg mesh as a paint-able `CanvasBox`.
     */
    leftLeg: CanvasBox;
    /**
     * The actual right leg mesh as a paint-able `CanvasBox`.
     */
    rightLeg: CanvasBox;
    /**
     * The nametag of the character that floats right above the head.
     */
    nametag: NameTag;
    /**
     * The speed where the character has detected movements at. When speed is 0, the
     * arms swing slowly in idle mode, and when speed is greater than 0, the arms swing
     * faster depending on the passed-in options.
     */
    speed: number;
    /**
     * The new position of the character. This is used to lerp the character's position
     */
    newPosition: Vector3;
    /**
     * The new body direction of the character. This is used to lerp the character's body rotation.
     */
    newBodyDirection: Quaternion;
    private _swimBodyDirection;
    private _headLed;
    /** The yaw of the last horizontal direction `set` streamed. */
    private _lookYaw;
    /**
     * The new head direction of the character. This is used to lerp the character's head rotation.
     */
    newDirection: Quaternion;
    /**
     * Somewhere to store whatever you want.
     */
    extraData: any;
    private _isSitting;
    private _isCrouching;
    private _isSwimming;
    private _swimBlend;
    private _walkSway;
    private _walkSwayRoll;
    private _walkSwayBodyShift;
    private _walkSwayHeadShift;
    private _isWalkSwayApplied;
    private _swimCycle;
    private _headLocalQuat;
    private _swimLookDirection;
    private _isRideAttitudeActive;
    private _rideAttitude;
    private _rideAttitudeFreshFrames;
    private _ridePivotDrop;
    private _rideSeatDisplacement;
    /**
     * The render-only translation produced by hinging the ride attitude at
     * the seat. It is baked into `position` while riding, so consumers that
     * derive anchors from `position` (e.g. mount attachment) should subtract
     * it to recover the raw tracked position.
     */
    readonly rideOffset: Vector3;
    /**
     * The body's bounding sphere in world space (centre xyz, radius w): the
     * bounds of {@link shadowBody}, so no face is shaded by the body it
     * belongs to while anything beyond the body still shades it. Kept current
     * by {@link update}.
     */
    readonly shadowSelfBounds: Vector4;
    /**
     * The body every part is shaded as part of. An accessory with a shadowed
     * material of its own (armour, a hat) points its material at it too
     * (`setShadowBody`), so it is shaded like the body it is worn on.
     */
    readonly shadowBody: EntityShadowBody;
    /**
     * How far the farthest mesh under the parts reaches from the centre of
     * {@link shadowSelfBounds}, in the body's own unscaled frame, as measured
     * by {@link fitShadowSelfBounds}; 0 until then.
     */
    private shadowSelfReach;
    /**
     * A listener called when a character starts moving.
     */
    onMove: () => void;
    /**
     * A listener called when a character stops moving.
     */
    onIdle: () => void;
    private mixer;
    private armSwingClip;
    private armSwingAnimation;
    /**
     * An internal clock instance for calculating delta time.
     */
    private timer;
    /**
     * Create a new Voxelize character.
     *
     * @param options Parameters to create a Voxelize character.
     */
    constructor(options?: Partial<CharacterOptions>);
    /**
     * Update the character's animation and rotation. After `set` is called, `update` must be called to
     * actually lerp to the new position and rotation. Note that when a character is attached to a control,
     * `update` is called automatically within the control's update loop.
     */
    update(): void;
    snapToTarget(): void;
    /**
     * Set the character's position and direction that its body is situated at and the head is looking
     * at. This uses `MathUtils.directionToQuaternion` to slerp the head's rotation to the new direction.
     *
     * The `update` needs to be called to actually lerp to the new position and rotation.
     *
     * @param position The new position of the character.
     * @param direction The new direction of the character.
     */
    set(position: number[], direction: number[]): void;
    private updateBodyDirection;
    /**
     * Under `headLedBody`, turn the body to face the look now (it slerps
     * there), as a body squares up to strike. Does nothing otherwise.
     */
    squareBodyToLook: () => void;
    /** Turn the body after its look (`headLedBody`), ahead of the slerp. */
    private leadBodyWithHead;
    /**
     * Change the content of the user's nametag. If the nametag is empty, nothing will be rendered.
     */
    set username(username: string);
    /**
     * Get the content of the nametag of the character.
     */
    get username(): string;
    /**
     * Get the height at which the eye of the character is situated at.
     */
    get eyeHeight(): number;
    /**
     * Get the total height of the character, in other words, the sum of the heights of
     * the head, body, and legs.
     */
    get totalHeight(): number;
    set bodyColor(color: string | Color);
    get bodyColor(): string | Color;
    set armColor(color: string | Color);
    get armColor(): string | Color;
    /**
     * Recompute {@link shadowSelfBounds} from the current pose: a sphere about
     * the middle of the body that holds every part however the arms swing,
     * carried, turned and scaled with the root (a swimmer lies along it, a
     * fallen body rolls with it).
     */
    refreshShadowSelfBounds(): void;
    /**
     * Grow {@link shadowSelfBounds} to hold every mesh under the parts as
     * posed now: for a body whose attachments reach past its anatomical boxes
     * (splayed legs, a tail, a crest). Call once the body is built; the reach
     * is measured in the body's own frame, so it turns and scales with it.
     */
    fitShadowSelfBounds(): void;
    private shadowParts;
    set legColor(color: string | Color);
    get legColor(): string | Color;
    /** Paint every box its colour from the options (see `isPaintedOnBuild`). */
    paintDefaultColors(): void;
    set headColor(color: string | Color);
    get headColor(): string | Color;
    set faceColor(color: string | Color);
    get faceColor(): string | Color;
    get isSitting(): boolean;
    setSitting(sitting: boolean): void;
    /**
     * Drive the character's whole-body lean from the mount it is riding, so
     * the rider stays perpendicular to the mount's back instead of bolt
     * upright. The rotation hinges at the seat, `pivotDrop` below the
     * character's origin, keeping the rider planted while the torso pitches
     * and rolls. The head keeps tracking the look direction in world space.
     *
     * Push this every frame while riding; the body eases back upright once
     * pushes stop.
     *
     * @param attitude The world-space tilt of the mount (yaw-conjugated, i.e.
     *   without the mount's heading baked in).
     * @param pivotDrop Distance from the character's origin down to the seat.
     * @param seatDisplacement World-space offset from the physics-derived seat
     *   to the mount's rendered seat (rotation of the saddle about the mount's
     *   center, render-only bobbing, etc.), so the rider stays glued to the
     *   rendered mesh rather than floating at the raw seat point.
     */
    setRideAttitude(attitude: Quaternion, pivotDrop: number, seatDisplacement?: Vector3): void;
    get isCrouching(): boolean;
    setCrouching(crouching: boolean): void;
    setSwimming(swimming: boolean): void;
    get isSwimming(): boolean;
    /**
     * Create the character's model programmatically.
     */
    private createModel;
    /**
     * Calculate the delta between the current position and the new position to determine if the character
     * is moving or not.
     */
    private calculateDelta;
    private computeHeadLocalQuat;
    /**
     * Lerp all character's body parts to the new position and new rotation.
     * The option factors are defined per frame at {@link LERP_REFERENCE_FPS}
     * and renormalized to `delta`, so convergence speed is frame-rate
     * independent.
     */
    private lerpAll;
    private lerpFactorForDelta;
    /**
     * Hinge the root rotation at the seat instead of the character origin:
     * the root rotates the mesh about the origin (the eye), which would swing
     * the seat by `R * p - p` (with `p` the local seat below the origin), so
     * shifting by the opposite, `p - R * p`, keeps the seat contact planted
     * while the head leans away from it. The mount's seat displacement rides
     * on top so the character follows the rendered saddle exactly.
     */
    private applyRideAttitudePivot;
    /**
     * Take last frame's weight shift back off the body, so the lerps below run
     * on the engine's own state, and read the stride the legs ended that frame
     * in (whoever posed them).
     */
    private liftWalkSway;
    /**
     * Lay this frame's weight shift over the settled pose: the body tips a
     * touch at the hips and dips with the stride, staying over its feet, and
     * the head goes along level.
     */
    private layWalkSway;
    /**
     * Play the walking animation for the character, in other words the arm movements.
     */
    private playArmsWalkingAnimation;
    /**
     * Play the walking animation for the character, in other words the leg movements.
     */
    private playLegsWalkingAnimation;
    private playSwimmingAnimation;
    /**
     * Play the "swing" animation.
     */
    playArmSwingAnimation: () => void;
    /**
     * Free the GPU resources this character owns: every canvas box layer
     * under it (its six body parts and any hat, cape or extra hung on them)
     * and every sprite label (the nametag, a speech bubble). Objects held in
     * the hands keep their resources: they are usually clones of cached block
     * meshes that share geometry and materials with the rest of the world
     * (only the renderer's state for them is released).
     * Call once, after the character has left the scene for good.
     */
    dispose(): void;
    /**
     * Set the character's arm holding object.
     *
     * @param object The object to set as the arm holding object.
     */
    setArmHoldingObject: (object: Object3D | undefined, side?: "left" | "right") => void;
}
export {};
//# sourceMappingURL=character.d.ts.map