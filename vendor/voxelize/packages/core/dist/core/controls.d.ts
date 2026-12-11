import { EventEmitter } from "events";
import { RigidBody } from "@voxelize/physics-engine";
import { MessageProtocol } from "@voxelize/protocol";
import { Group, PerspectiveCamera, Vector3 } from "three/webgpu";
import { Arm, Character } from "../libs";
import { Coords3 } from "../types";
import { Inputs } from "./inputs";
import { NetIntercept } from "./network";
import { World } from "./world";
/**
 * The state of which a Voxelize {@link Controls} is in.
 */
export type RigidControlState = {
    /**
     * In radians, the heading y-rotation of the client. Defaults to `0`.
     */
    heading: number;
    /**
     * Whether if the client is running. Defaults to `false`.
     */
    running: boolean;
    /**
     * Whether if the client is attempting to jump, if the jump key is pressed. Defaults to `false`.
     */
    jumping: boolean;
    /**
     * Whether if the client is attempting to sprint, if the sprint key is pressed. Defaults to `false`.
     */
    sprinting: boolean;
    /**
     * Whether if the client is attempting to crouch, if the crouch key is pressed. Defaults to `false`.
     */
    crouching: boolean;
    /**
     * How many times has the client jumped. Defaults to `0`.
     */
    jumpCount: number;
    /**
     * Whether or not is the client jumping, in the air. Defaults to `false`.
     */
    isJumping: boolean;
    /**
     * Seconds left of the current jump's push, while its key is held. Defaults
     * to `0`.
     */
    currentJumpTime: number;
};
/**
 * Parameters to initialize the Voxelize {@link Controls}.
 */
export type RigidControlsOptions = {
    /**
     * The mouse sensitivity. Defaults to `100`.
     */
    sensitivity: number;
    /**
     * Minimum polar angle that camera can look down to. Defaults to `Math.PI * 0.01`.
     */
    minPolarAngle: number;
    /**
     * Maximum polar angle that camera can look up to. Defaults to `Math.PI * 0.99`
     */
    maxPolarAngle: number;
    /**
     * Initial position of the client. Defaults to `(0, 80, 10)`.
     */
    initialPosition: Coords3;
    initialDirection: Coords3;
    /**
     * The interpolation factor of the client's rotation. Defaults to `0.9`.
     */
    rotationLerp: number;
    /**
     * The strongest upward impulse a held jump key gives in fluid: what one
     * frame at `referenceFrameRate` may add, scaled by frame time at any other
     * rate. Treading water spends it swimming up at the swim speed and holding
     * the body at `fluidTreadEyeHeight`. Defaults to `0.3`.
     */
    fluidPushForce: number;
    /**
     * Height of the eyes over a fluid's surface where a body treading it, its
     * jump key held, comes to rest. Defaults to `0.25`.
     */
    fluidTreadEyeHeight: number;
    /**
     * A body treading fluid with its head out that presses into a bank no
     * taller than `fluidExitMaxHeight` over the surface climbs out: launched
     * so its feet peak this far over the bank's top. `0` turns the climb off.
     * Defaults to `0.3`.
     */
    fluidExitClearance: number;
    /**
     * Tallest bank, over a fluid's surface, a body treading it climbs out
     * onto. Defaults to `1.2`.
     */
    fluidExitMaxHeight: number;
    /**
     * Target speed while swimming. Defaults to `4.5`.
     */
    swimSpeed: number;
    /**
     * Force applied while swimming. Defaults to `28`.
     */
    swimForce: number;
    /**
     * Friction while swimming and moving. Defaults to `0.05`.
     */
    swimFriction: number;
    /**
     * Minimum ratio of the body submerged before swimming mechanics activate.
     * Defaults to `0.95`.
     */
    swimSubmersionRatio: number;
    /**
     * Collision height while swimming. Defaults to `0.4`.
     */
    swimBodyHeight: number;
    /**
     * Lerp factor for the swim hitbox height transition, per frame at
     * `referenceFrameRate`. Defaults to `0.08`.
     */
    swimAABBLerp: number;
    /**
     * Time without swim movement input before returning to an upright pose.
     * Defaults to `3000`.
     */
    swimIdleStandDelay: number;
    /**
     * Frames to keep the swim AABB after restoring a saved swimming session.
     * Defaults to `2`.
     */
    swimRestoreGraceFrames: number;
    /**
     * The interpolation factor of the client's position. Defaults to `1.0`.
     */
    positionLerp: number;
    /**
     * How long, in milliseconds, the eye takes to close 95% of a one-block
     * auto-step; smaller steps settle proportionally faster (a half slab in
     * half the time). The body itself climbs the step in a single physics
     * tick; this eases only the eye (and what follows it: the streamed
     * position, the third-person character) up after it on a critically
     * damped spring, so the rise is an S-curve with no pop and no overshoot at
     * any frame rate. `0` snaps the eye with the body. Defaults to `250`.
     */
    stepSmoothTime: number;
    /**
     * Height, in blocks, the eye always keeps above the top of a step it just
     * climbed while it eases up after the body. Caps how far the eye may trail
     * when a staircase stacks steps faster than they settle, so the camera
     * never sinks into the tread it stands on. Defaults to `0.25`.
     */
    stepEyeClearance: number;
    /**
     * Along-face to into-face motion ratio above which contact with a ledge is
     * a graze that slides along it rather than an approach that steps onto it.
     * `4` ignores approaches shallower than ~14°, so brushing a block while
     * walking past does not pop the client onto it. `0` steps on any blocked
     * contact. Defaults to `4`.
     */
    stepGrazeRatio: number;
    /**
     * The width of the client's avatar. Defaults to `0.8` blocks.
     */
    bodyWidth: number;
    /**
     * The height of the client's avatar. Defaults to `1.55` blocks.
     */
    bodyHeight: number;
    /**
     * The depth of the client's avatar. Defaults to `0.8` blocks.
     */
    bodyDepth: number;
    /**
     * The ratio to `bodyHeight` at which the camera is placed from the ground. Defaults at `0.9193548387096774`.
     */
    eyeHeight: number;
    /**
     * The maximum level of speed of a client. Default is `6` .
     */
    maxSpeed: number;
    /** Server-provided temporary effects; applies only to ordinary ground walking. */
    statusSpeedFactor: number;
    /** Server-provided temporary effects; applies only to swimming. */
    statusSwimFactor: number;
    /**
     * The level of force of which the client can move at. Default is `30`.
     */
    moveForce: number;
    /**
     * How fast, per second, a client's velocity settles onto the one its input
     * asks for, once it is close enough that the movement force no longer caps
     * the change. Default is `240`.
     */
    responsiveness: number;
    /**
     * Default running friction of a client. Defaults to `0.1`.
     */
    runningFriction: number;
    /**
     * Default standing friction of a client. Defaults to `4`.
     */
    standingFriction: number;
    /**
     * The level of speed at which a client flies at. Defaults to `40`.
     */
    flySpeed: number;
    /**
     * The level of force at which a client flies at. Defaults to `80`.
     */
    flyForce: number;
    /**
     * The vertical impulse a held fly-up or fly-down key gives: what one frame
     * at `referenceFrameRate` adds, scaled by frame time at any other rate.
     * Defaults to `2.5`.
     */
    flyImpulse: number;
    /**
     * The inertia of a client when they're flying. Defaults to `6`.
     */
    flyInertia: number;
    /**
     * How much the camera pitch steers fly movement, from `0` (movement stays
     * horizontal) to `1` (movement follows the full look vector, elytra-style).
     * Defaults to `0`.
     */
    flyPitchSteering: number;
    /**
     * Extra speed multiplier granted at a straight-down dive when pitch
     * steering is active. `1.2` means a vertical dive flies at `2.2x` the base
     * fly speed. Scales quadratically with dive steepness. Defaults to `0`.
     */
    flyDiveSpeedBoost: number;
    /**
     * Fraction of fly speed lost at a straight-up climb when pitch steering is
     * active, trading speed for altitude. Defaults to `0`.
     */
    flyClimbSpeedPenalty: number;
    /**
     * The factor to the movement speed when sprint is applied. Defaults to `1.4`.
     */
    sprintFactor: number;
    /**
     * The factor to the movement speed when crouch is applied. Defaults to `0.6`.
     */
    crouchFactor: number;
    /**
     * Sprint factor would be on always. Defaults to `false`.
     */
    alwaysSprint: boolean;
    /**
     * The factor applied to the movements of the client in air, such as while half-jump. Defaults to `0.7`.
     */
    airMoveMult: number;
    /**
     * The level of impulse at which the client jumps upwards. Defaults to `8`.
     */
    jumpImpulse: number;
    /**
     * The upward force a held jump key adds for the first `jumpTime` of a
     * jump, so holding it lifts the jump a little higher than the impulse
     * alone. Defaults to `3.5`.
     */
    jumpForce: number;
    /**
     * How long, in milliseconds, a held jump key keeps pushing (`jumpForce`)
     * after the jump starts. Defaults to `50`ms.
     */
    jumpTime: number;
    /**
     * How many times can a client jump in the air. Defaults to `0`.
     */
    airJumps: number;
    /**
     * How tall a client can step up. Defaults to `0.5`.
     */
    stepHeight: number;
    /**
     * Jump automatically at a ledge too tall to step onto but low enough for
     * a jump to clear, the way voxel games with an auto-jump option do. The
     * jump is a real one through the normal jump path, started ahead of the
     * ledge so the feet pass its top on the way up instead of bumping the face
     * first. Off while crouching, swimming, climbing, flying, or walking
     * backwards. Defaults to `true`.
     */
    autoJump: boolean;
    /**
     * Seconds of travel scanned ahead for a jumpable ledge. The jump fires as
     * soon as a ledge enters this window, so it must exceed the time the jump
     * takes to rise past the tallest auto-jumpable ledge (about 0.24 s for 1.2
     * blocks at the default impulse and gravity). Defaults to `0.3`.
     */
    autoJumpLookahead: number;
    /**
     * Minimum scan distance in blocks, so a client standing against a ledge
     * still hops the moment it starts walking into it. Defaults to `0.2`.
     */
    autoJumpMinLookahead: number;
    /**
     * Tallest rise auto-jump attempts, in blocks. Kept under what the jump
     * actually clears (the apex from `jumpImpulse` against gravity, 1.29 at
     * the defaults) so the landing has margin. Defaults to `1.2`.
     */
    autoJumpMaxHeight: number;
    /**
     * Cosine between the look direction and the travel direction below which
     * auto-jump stays off, so walking backwards into a ledge never hops onto
     * it blind. Pure strafing (cosine 0) still hops. Defaults to `-0.15`.
     */
    autoJumpFacingDot: number;
    /**
     * Milliseconds after an automatic jump before another may fire.
     * Defaults to `100`.
     */
    autoJumpCooldown: number;
    /**
     * The height of the client's avatar when crouching. Defaults to `bodyHeight * 0.83`.
     */
    crouchBodyHeight: number;
    restoreFootSnapEpsilon: number;
    /**
     * The frame rate, in frames per second, that the per-frame tunables
     * (`flyImpulse`, `fluidPushForce`, `swimAABBLerp`, the ladder's easing)
     * were tuned at.
     * Each frame applies them scaled by how many of these frames it lasted,
     * so a held key climbs, swims or flies the same distance per second at
     * any frame rate, and exactly as tuned at this one. Defaults to `120`.
     */
    referenceFrameRate: number;
};
/**
 * Inspired by THREE.JS's PointerLockControls, a rigid body based first person controls.
 *
 * ## Example
 * ```ts
 * // Create the controls.
 * const controls = new RigidControls(
 *   camera,
 *   renderer.domElement,
 *   world
 * );
 *
 * // Printing the voxel that the client is in.
 * console.log(controls.voxel);
 *
 * // Call the controls update function in the render loop.
 * controls.update();
 * ```
 *
 * @noInheritDoc
 * @category Core
 */
export declare class RigidControls extends EventEmitter implements NetIntercept {
    /**
     * Parameters to initialize the Voxelize controls.
     */
    options: RigidControlsOptions;
    /**
     * Reference linking to the Voxelize camera instance.
     */
    camera: PerspectiveCamera;
    /**
     * Reference linking to the Voxelize {@link Inputs} instance. You can link an inputs manager by calling
     * {@link RigidControls.connect}, which registers the keyboard inputs for the controls.
     */
    inputs?: Inputs;
    /**
     * Reference linking to the Voxelize world instance.
     */
    world: World;
    /**
     * A potential link to a {@link Character} instance. This can be added by
     * calling {@link RigidControls.attachCharacter} to add a mesh for 2nd and 3rd person
     * view.
     */
    character?: Character;
    /**
     * A potential link to a {@link Arm} instance. This can be added by
     * calling {@link RigidControls.attachArm} to add a mesh for the first person
     * view.
     */
    arm?: Arm;
    /**
     * The DOM element that pointerlock controls are applied to.
     */
    domElement: HTMLElement;
    /**
     * A THREE.JS object, parent to the camera for pointerlock controls.
     */
    object: Group<import("three").Object3DEventMap>;
    /**
     * The state of the control, indicating things like whether or not the client is running.
     */
    state: RigidControlState;
    /**
     * Flag indicating whether pointerlock controls have control over the cursor.
     */
    isLocked: boolean;
    /**
     * The physical rigid body of the client, dimensions described by:
     * - `options.bodyWidth`
     * - `options.bodyHeight`
     * - `options.bodyDepth`
     */
    body: RigidBody;
    /**
     * How many times these controls have been teleported. A reader that follows
     * the body frame by frame (a fall meter, a trail) starts over when it
     * changes: the body did not travel the distance a teleport moves it.
     */
    teleportCount: number;
    /**
     * Whether or not the client has certain movement potentials. For example, if the forward
     * key is pressed, then "front" would be `true`. Vice versa for "back".
     */
    movements: {
        up: boolean;
        down: boolean;
        left: boolean;
        right: boolean;
        front: boolean;
        back: boolean;
        sprint: boolean;
    };
    /**
     * The callback to locking the pointer.
     */
    private lockCallback;
    /**
     * The callback to unlocking the pointer.
     */
    private unlockCallback;
    /**
     * Whether Escape is physically down. The browser drops pointer lock on
     * Escape, so a lock that lands while it is held (Escape closing a UI layer
     * and asking for the lock back) is lost on the same press.
     */
    private isEscapeHeld;
    /**
     * A lock asked for while Escape was held, requested on its release.
     */
    private deferredLock;
    /**
     * An internal euler for sharing rotation calculations.
     */
    private euler;
    /**
     * An internal quaternion for sharing position calculations.
     */
    private quaternion;
    /**
     * An internal vector for sharing position calculations.
     */
    private vector;
    private _lookDirection;
    private _rightDirection;
    private _swimMoveScratch;
    private _wasSwimming;
    private _swimState;
    private _swimIdleStartedAt;
    private _swimAABBBlend;
    /** How hard treading pushed last frame, in blocks per second squared. */
    private _treadPush;
    /**
     * The new position of the controls. This is used to lerp the position of the controls.
     */
    private newPosition;
    /**
     * `newPosition` with the auto-step eye offset applied: the point the
     * camera group actually lerps toward each frame.
     */
    private eyeTarget;
    /**
     * Eases the eye up after the rigid body auto-steps. Physics climbs a step
     * in one tick; this carries the camera (and everything anchored to it)
     * after it on a critically damped spring instead of popping.
     */
    private stepSmoother;
    /**
     * Seconds left before auto-jump may fire again.
     */
    private _autoJumpCooldownLeft;
    /**
     * Whether or not is the first movement back on lock. This is because Chrome has a bug where
     * movementX and movementY becomes 60+ on the first movement back.
     */
    private justUnlocked;
    private _crouching;
    private _smoothedBodyHeight;
    private _swimRestoreGraceFrames;
    /**
     * An internal clock instance for calculating delta time.
     */
    private timer;
    /**
     * A list of packets that will be sent to the server.
     *
     * @hidden
     */
    packets: MessageProtocol<any, any, any, any>[];
    /**
     * The client's own peer ID. This is set when the client first connects to the server.
     */
    ownID: string;
    /**
     * This is the identifier that is used to bind the rigid controls' keyboard inputs
     * when {@link RigidControls.connect} is called.
     */
    static readonly INPUT_IDENTIFIER = "voxelize-rigid-controls";
    /**
     * Construct a Voxelize rigid body based first person controls. This adds a rigid body
     * to the world's physics engine, and applies movement to the camera.
     *
     * @param camera The camera to apply the controls to.
     * @param domElement The DOM element to apply the controls to.
     * @param world The world to apply the controls to.
     * @param options The options to initialize the controls with.
     */
    constructor(camera: PerspectiveCamera, domElement: HTMLElement, world: World, options?: Partial<RigidControlsOptions>);
    onMessage: (message: MessageProtocol<any, any, any, [number, number, number]>) => void;
    /**
     * An event handler for when the pointerlock is locked/unlocked.
     * The events supported so far are:
     * - `lock`: When the pointerlock is locked.
     * - `unlock`: When the pointerlock is unlocked.
     *
     * @param event The event name, either `lock` or `unlock`.
     * @param listener The listener to call when the event is emitted.
     * @returns The controls instance for chaining.
     */
    on(event: "lock" | "unlock", listener: () => void): this;
    /**
     * Update for the camera of the game. This should be called in the game update loop.
     * What this does is that it updates the rigid body, and then interpolates the camera's position and rotation
     * to the new position and rotation. If a character is attached, then the character is also updated.
     * If the arm is attached, then the arm is also updated.
     */
    update: () => void;
    /**
     * Sets up all event listeners for controls, including:
     * - Mouse move event
     * - Pointer-lock events
     * - Canvas click event
     * - Key up/down events
     * - Control lock/unlock events
     *
     * This function returns a function that can be called to disconnect the controls.
     * Keep in mind that if {@link Inputs.remap} is used to remap any controls, they will
     * not be unbound when the returned function is called.
     *
     * @options inputs {@link Inputs} instance to bind the controls to.
     * @options namespace The namespace to bind the controls to.
     */
    connect: (inputs: Inputs, namespace?: string) => () => void;
    /**
     * Get the direction that the client is looking at.
     */
    getDirection: () => Vector3;
    /**
     * Lock the cursor to the game, calling `requestPointerLock` on the dom element.
     * Needs to be called within a DOM event listener callback!
     *
     * @param callback - Callback to be run once done.
     */
    lock: (callback?: () => void) => void;
    /**
     * Take over a pointer lock the document already holds on this element, as
     * when a page swaps one world's controls for another's on the same canvas
     * and the lock outlives the swap: no `pointerlockchange` fires for it, so
     * without this the new controls think they are unlocked. Returns whether
     * the element holds the lock.
     */
    adoptPointerLock: () => boolean;
    /**
     * Unlock the cursor from the game, calling `exitPointerLock` on the HTML document.
     * Needs to be called within a DOM event listener callback!
     *
     * @param callback - Callback to be run once done.
     */
    unlock: (callback?: () => void) => void;
    /**
     * Teleport this rigid controls to a new voxel coordinate.
     *
     * @param vx The x voxel coordinate to teleport to.
     * @param vy The y voxel coordinate to teleport to.
     * @param vz The z voxel coordinate to teleport to.
     */
    teleport: (vx: number, vy: number, vz: number) => void;
    /**
     * Teleport the rigid controls to the top of this voxel column.
     */
    teleportToTop: (vx?: number, vz?: number, yOffset?: number) => void;
    /**
     * Make the client look at a coordinate.
     *
     * @param x X-coordinate to look at.
     * @param y Y-coordinate to look at.
     * @param z Z-coordinate to look at.
     */
    lookAt: (x: number, y: number, z: number) => void;
    setDirection: (dx: number, dy: number, dz: number) => void;
    teleportToExact: (x: number, y: number, z: number) => void;
    /**
     * Snap the smoothed body height (the crouch-transition ease) straight to
     * its target and re-derive the eye anchor from the rigid body now. Call
     * this after re-anchoring the body instantaneously — e.g. attaching to a
     * mount — where easing the eye toward the new height would misplace
     * everything derived from the anchor (mount attachment, streamed
     * position) for the duration of the ease.
     */
    snapBodyHeight: () => void;
    /**
     * Reset all of the control's movements.
     */
    resetMovements: () => void;
    /**
     * Toggle ghost mode. Ghost mode is when a client can fly through blocks.
     */
    toggleGhostMode: () => void;
    /**
     * Toggle fly mode. Fly mode is like ghost mode, but the client can't fly through blocks.
     */
    toggleFly: () => void;
    /**
     * Reset the controls instance. This will reset the camera's position and rotation, and reset all movements.
     */
    reset: () => void;
    /**
     * Move the client forward/backward by a certain distance.
     *
     * @param distance - Distance to move forward by.
     */
    moveForward: (distance: number) => void;
    /**
     * Move the client left/right by a certain distance.
     *
     * @param distance - Distance to move left/right by.
     */
    moveRight: (distance: number) => void;
    /**
     * Attach a {@link Character} to this controls instance. This can be seen in 2nd/3rd person mode.
     *
     * The character's height drives the collision height and eye level so the
     * camera sits where the model's eyes are. Width and depth deliberately stay
     * at `options.bodyWidth`/`options.bodyDepth`: the visual model is wider
     * than the hull should be (a model-width hull could not fit through an
     * open door's leaf gap), and a collision hull narrower than the body is
     * the norm players expect.
     *
     * @param character The {@link Character} to attach to this controls instance.
     * @param newLerpFactor The position lerp factor to use for the character.
     *   `1` pins the body to the eye, which is what the controls' own body
     *   wants: its pose is local and known every frame, not a network sample.
     * @param newRotationLerpFactor The rotation lerp factor for the character's
     *   head and body; left as the character's own setting when omitted.
     */
    attachCharacter: (character: Character, newLerpFactor?: number, newRotationLerpFactor?: number) => void;
    /**
     * Attach a {@link Arm} to this controls instance. This can be seen in 1st person mode.
     *
     * @param arm The {@link Arm} to attach to this controls instance.
     */
    attachArm: (arm: Arm) => void;
    /**
     * Whether if the client is in ghost mode. Ghost mode means client can fly through blocks.
     */
    get ghostMode(): boolean;
    /**
     * Whether if the client is in fly mode. Fly mode means client can fly but not through blocks.
     */
    get flyMode(): boolean;
    get isSwimming(): boolean;
    get isSwimmingIdleStanding(): boolean;
    get isSwimPoseActive(): boolean;
    restoreSwimming: () => void;
    get isCrouching(): boolean;
    /**
     * The voxel coordinates that the client is at. This is where the bottom of the client's body is located,
     * floored to the voxel coordinate.
     */
    get voxel(): Coords3;
    /**
     * The 3D world coordinates that the client is at. This is where the bottom of the client's body is located.
     */
    get position(): Vector3;
    /**
     * The chunk that the client is situated in.
     */
    get chunk(): import("..").Coords2;
    /**
     * Move the client's rigid body according to the current movement state.
     */
    private moveRigidBody;
    private getGroundFrictionMultiplier;
    /**
     * Reads `swimSpeedMultiplier` off the fluid block the body is in (at its
     * center, or at its feet when it wades), so a viscous fluid slows it
     * without either side of the engine boundary knowing the other's name for
     * it (this is the same extension point as `getGroundFrictionMultiplier`).
     * 1 is water; under 1 the fluid is thicker, and holds a body back in
     * every way, not only at the swim stroke (`applyFluidThickness`).
     */
    private getSwimSpeedMultiplier;
    /**
     * A thick fluid holds a body back everywhere in it: drag grows as the
     * fluid's swim speed shrinks, and it takes a share of the lift, so a
     * swimmer sinks slowly instead of hanging in place. The physics step and
     * `treadFluid` both read these off the body. Water leaves both at 1.
     */
    private applyFluidThickness;
    /**
     * Footing in fluid: water lifts a wading body off its feet (a tenth of the
     * friction, so the current can push it); a thick fluid grips it, and the
     * thicker the fluid the less it slides.
     */
    private fluidFrictionMultiplier;
    private isSubmergedForSwimming;
    private hasSwimMovementInput;
    /** Upward speed a held jump key swims at, in fluid. */
    private treadRiseSpeed;
    /**
     * How far the feet sit below where a body treading fluid comes to rest,
     * standing, eyes `fluidTreadEyeHeight` over the surface (`surface`).
     */
    private treadGap;
    /**
     * A swimmer holding the jump key stands up into treading once it has
     * swum up to where treading holds it, rather than surfacing in the pose.
     */
    private hasSwumUpToTread;
    /**
     * Whether the swim hitbox has room over it to grow back to the height the
     * body stands at. The physics sweep cannot see a box the body already
     * overlaps, so standing up into a ceiling would carry it through.
     */
    private hasRoomToStand;
    private updateSwimState;
    private restoreAxisAlignedAABB;
    private updateSwimAABB;
    /**
     * The force that closes `gap`, the speed still missing toward a movement
     * target, at `responsiveness` per second over a frame of `dt` seconds:
     * the exact one-frame step of that approach. `responsiveness * gap` is
     * only its short-frame limit; applied as is, it overshoots the target once
     * a frame lasts longer than `1 / responsiveness`, and past twice that the
     * speed swings above and below the target every frame, as far as the
     * movement force allows.
     */
    private approachForce;
    /**
     * The top of the bank the body presses into, if one stands no higher
     * than `maxTop`, with room to rise `apexAbove` over it and stand on it.
     */
    private bankTopAhead;
    /**
     * A held jump key in fluid treads it: the body swims up at its swim speed
     * and stops with its eyes `fluidTreadEyeHeight` over the surface, braking
     * no harder than gravity stops it once the stroke eases off, so it
     * surfaces without leaping clear and never cuts a jump short. With its
     * head out and pressing into a bank it can climb, it is launched instead,
     * on the arc that peaks `fluidExitClearance` over the bank's top.
     *
     * The push is solved for the speed the body should average over this
     * frame, through the gravity, buoyancy and drag the physics step is about
     * to apply, so the body treads the same path at any frame rate; a launch
     * averaged over the frame carries on exactly under the step's integration
     * once the body leaves the fluid.
     */
    private treadFluid;
    private applySwimmingMovement;
    /**
     * Whether the body should jump now at a ledge ahead of it. The geometry
     * decision lives in {@link planAutoJump}; this gathers the state the
     * decision needs and applies the input-side gates (moving, not crouching,
     * facing roughly where it travels, grounded with gravity on).
     */
    private shouldAutoJump;
    /**
     * Update the rigid body by the physics engine.
     */
    private updateRigidBody;
    /**
     * Re-derive the eye anchor (`newPosition`) from the rigid body as the last
     * physics step left it. Runs at the top of `update`, before the eye lerps
     * toward the anchor, so the pose drawn this frame is one physics step
     * behind the body rather than two.
     */
    private updateEyeAnchor;
    private updateCrouchAABB;
    private canUncrouch;
    /**
     * The mouse move handler. This is active when the pointer is locked.
     */
    private onMouseMove;
    /**
     * When the pointer change event is fired, this will be called.
     */
    private onPointerlockChange;
    private onEscapeKey;
    private onEscapeReset;
    private flushDeferredLock;
    private cancelDeferredLock;
    /**
     * This happens when you try to lock the pointer too recently.
     */
    private onPointerlockError;
    /**
     * Locks the pointer.
     */
    private onDocumentClick;
    /**
     * When the pointer is locked, this will be called.
     */
    private onLock;
    /**
     * When the pointer is unlocked, this will be called.
     */
    private onUnlock;
}
//# sourceMappingURL=controls.d.ts.map