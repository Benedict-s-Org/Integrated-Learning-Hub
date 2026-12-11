import { AABB } from '@voxelize/aabb';

/**
 * Solid boxes that aren't voxels: a wall, a platform, a prop. Bodies collide
 * with them exactly as they collide with blocks. Made by
 * `Engine.addCollider`, moved by `Engine.updateCollider` and dropped by
 * `Engine.removeCollider`.
 */
declare class Collider {
    /**
     * The boxes, in world space. The engine indexes them where they are, so
     * they change only through `Engine.updateCollider`.
     */
    aabbs: readonly AABB[];
    /**
     * The column cells the engine indexes this collider under, as `cx, cz`
     * pairs.
     *
     * @hidden
     */
    cells: number[];
}

declare class RigidBody {
    aabb: AABB;
    mass: number;
    friction: number;
    restitution: number;
    gravityMultiplier: number;
    stepHeight: number;
    onStep?: ((newAABB: AABB, resting: number[]) => void) | undefined;
    onCollide?: ((impacts?: number[]) => void) | undefined;
    airDrag: number;
    fluidDrag: number;
    resting: number[];
    velocity: number[];
    inFluid: boolean;
    ratioInFluid: number;
    onClimbable: boolean;
    climbableAbove: boolean;
    forces: number[];
    impulses: number[];
    sleepFrameCount: number;
    isCliffHanging: boolean;
    isSwimming: boolean;
    /**
     * Scales the fluid drag (`fluidDrag`, or the world's) while the body is in
     * fluid, so a thick fluid holds it back harder than water does. 1 leaves
     * the drag as it is.
     */
    fluidDragMultiplier: number;
    /**
     * Scales the lift fluid gives the body. Under 1 it sinks slowly even in
     * the swim pose, where the lift otherwise carries its whole weight.
     */
    fluidBuoyancyMultiplier: number;
    /**
     * Along-face to into-face motion ratio above which a blocked contact is
     * grazing and slides along the obstruction instead of auto-stepping.
     * `0` disables the check. See `BodyOptions.stepGrazeRatio`.
     */
    stepGrazeRatio: number;
    constructor(aabb: AABB, mass: number, friction: number, restitution: number, gravityMultiplier: number, stepHeight: number, onStep?: ((newAABB: AABB, resting: number[]) => void) | undefined, onCollide?: ((impacts?: number[]) => void) | undefined);
    setPosition: (p: number[]) => void;
    getPosition: () => number[];
    applyForce: (f: number[]) => void;
    applyImpulse: (i: number[]) => void;
    markActive: () => void;
    get atRestX(): number;
    get atRestY(): number;
    get atRestZ(): number;
}

declare function sweep(getVoxels: (vx: number, vy: number, vz: number) => AABB[], box: AABB, velocity: number[], callback: (dist: number, axis: number, dir: number, leftover: number[], voxel?: number[], aabb?: AABB) => boolean, translate?: boolean, maxIterations?: number, extras?: AABB[]): void;

type BodyOptions = {
    aabb: AABB;
    mass: number;
    friction: number;
    restitution: number;
    gravityMultiplier: number;
    onStep: (newAABB: AABB, resting: number[]) => void;
    onCollide: (impacts?: number[]) => void;
    stepHeight: number;
    /**
     * Along-face to into-face motion ratio above which contact with an
     * obstruction counts as grazing: the body slides along it instead of
     * auto-stepping onto it. `4` skips approaches shallower than ~14°, so
     * brushing a ledge while walking past it does not pop the body onto it.
     * `0` disables the check and any blocked contact attempts a step.
     */
    stepGrazeRatio: number;
};
type EngineOptions = {
    gravity: number[];
    minBounceImpulse: number;
    airDrag: number;
    fluidDrag: number;
    fluidDensity: number;
};
/**
 * The first voxel a box would touch travelling along a vector.
 */
type SweepHit = {
    /** Distance travelled before contact. */
    distance: number;
    /** Axis of the face hit: 0 = x, 1 = y, 2 = z. */
    axis: number;
    /** Sign of travel along that axis at contact. */
    dir: number;
    /** Voxel coordinates of the block hit. */
    voxel: number[];
    /**
     * World-space top of the tallest collision box in that voxel, or of the
     * voxel's barrier when that stands higher (see {@link Engine.voxelTop}).
     */
    top: number;
    /**
     * World-space plane the swept box's feet have to reach to carry on past
     * that voxel: a stair's tread when met from the front, `top` when nothing
     * lower frees the box (see {@link Engine.ledgeTop}). Equal to `top` for a
     * floor or ceiling hit.
     */
    ledge: number;
};
declare class Engine {
    private getVoxelAABBs;
    private testFluid;
    private getClimbableAABBs;
    private getVoxelStage;
    private getFluidFlowForce;
    options: EngineOptions;
    /**
     * World-space top of a voxel's barrier: how high other bodies (a
     * server's simulated ones) find it standing, above the boxes
     * `getVoxelAABBs` gives these. `-Infinity` where the voxel has none.
     * These bodies never collide with it; only {@link Engine.voxelTop}
     * reads it.
     */
    private getBarrierTop;
    bodies: RigidBody[];
    static EPSILON: number;
    /**
     * Colliders by the column cells they reach into, `cx` then `cz`. Numbers,
     * not string keys: every voxel a sweep or a raycast visits is looked up
     * here.
     */
    private colliderCells;
    constructor(getVoxelAABBs: (vx: number, vy: number, vz: number) => AABB[], testFluid: (vx: number, vy: number, vz: number) => boolean, getClimbableAABBs: (vx: number, vy: number, vz: number) => AABB[], getVoxelStage: (vx: number, vy: number, vz: number) => number, getFluidFlowForce: (vx: number, vy: number, vz: number) => number, options: EngineOptions, 
    /**
     * World-space top of a voxel's barrier: how high other bodies (a
     * server's simulated ones) find it standing, above the boxes
     * `getVoxelAABBs` gives these. `-Infinity` where the voxel has none.
     * These bodies never collide with it; only {@link Engine.voxelTop}
     * reads it.
     */
    getBarrierTop?: (vx: number, vy: number, vz: number) => number);
    addBody: (options: Partial<BodyOptions>) => RigidBody;
    removeBody: (body: RigidBody) => undefined;
    /**
     * Add solid boxes, in world space, that bodies collide with exactly as
     * they collide with blocks: a body stops at a face, stands on a top and
     * steps up a low ledge, and the engine's probes (auto-step, look-ahead
     * sweeps, ledge raycasts, sleep checks) all see them. A collider that
     * moves or appears around a body doesn't push it out; the body walks out
     * of it freely, as out of a block placed around it.
     *
     * @example
     * ```ts
     * import { AABB } from "@voxelize/aabb";
     *
     * // A 2x3x2 crate standing at the origin, solid to the player.
     * const crate = world.physics.addCollider([new AABB(0, 0, 0, 2, 3, 2)]);
     *
     * // Move it, or take it away.
     * world.physics.updateCollider(crate, [new AABB(4, 0, 0, 6, 3, 2)]);
     * world.physics.removeCollider(crate);
     * ```
     */
    addCollider: (aabbs: readonly AABB[]) => Collider;
    /**
     * Replace a collider's boxes (world space, copied), e.g. to move it, or to
     * put back one taken out by {@link Engine.removeCollider}. Throws, leaving
     * the collider as it was, on a box without finite bounds and a positive
     * size on every axis.
     */
    updateCollider: (collider: Collider, aabbs: readonly AABB[]) => void;
    /**
     * Take a collider out, so bodies pass where it stood.
     */
    removeCollider: (collider: Collider) => void;
    private indexCollider;
    private unindexCollider;
    /**
     * The solid boxes in a voxel: the block's own, and those of any collider
     * reaching into it. Every sweep, step, sleep check and ledge raycast goes
     * through here, so colliders are solid to all of them.
     */
    private getVoxel;
    update: (dt: number) => void;
    iterateBody: (body: RigidBody, dt: number, noGravity: boolean) => void;
    tryCliffHanging: (body: RigidBody, oldBox: AABB, dx: number[]) => boolean;
    findCliffX: (box: AABB, footY: number, isPx: boolean) => number | null;
    findCliffVz: (box: AABB, footY: number, isPz: boolean) => number | null;
    isRaycastEmpty: (voxel: number[], direction: number[]) => boolean;
    isDangerousDrop: (position: number[], stepHeight: number) => boolean;
    isEmpty: (voxel: number[]) => boolean;
    /**
     * The height of the fluid's surface over the column `applyFluidForces`
     * reads for `box` (the one under its minimum corner), climbing the fluid
     * from its feet: `null` when its feet are not in fluid, `Infinity` when
     * the fluid still goes on `reach` blocks above its top.
     */
    fluidSurfaceOver: (box: AABB, reach: number) => number | null;
    applyFluidForces: (body: RigidBody) => void;
    applyClimbableForces: (body: RigidBody) => void;
    applyFrictionByAxis: (axis: number, body: RigidBody, dvel: number[]) => void;
    /**
     * World-space top of the tallest collision box in a voxel, raised to its
     * barrier when that stands higher, or `-Infinity` when the voxel has no
     * box. Automatic moves plan with this (auto-step, auto-jump, a swim exit),
     * so they never carry a body over a barrier it could only clear with a
     * jump it chose to make.
     */
    voxelTop: (voxel: number[]) => number;
    /**
     * World-space plane the feet of `box` have to reach to carry on past the
     * `voxel` it is pressed against on `axis`, travelling `dir` along it.
     *
     * A voxel is not always one box: a stair is a low tread in front of a
     * taller back. Met from the front the tread is all there is to climb; met
     * from the side or the back it is the whole block. So this is the lowest
     * box top in the voxel that frees the box once it is lifted there, and
     * the voxel's tallest (see {@link voxelTop}) when none does. A barrier is
     * never ducked: a voxel whose barrier stands over its boxes answers with
     * the barrier. Auto-stepping and auto-jump both measure a rise with this,
     * so what one refuses as too tall is exactly what the other takes.
     */
    ledgeTop: (box: AABB, voxel: number[], axis: number, dir: number) => number;
    /**
     * The first voxel `box` would touch travelling along `vector`, or `null`
     * when the path is clear. `box` is not moved. Look-ahead probes (auto-jump
     * scanning for a ledge before the body reaches it) build on this.
     */
    sweepObstruction: (box: AABB, vector: number[]) => SweepHit | null;
    /**
     * Whether `box` can travel the whole of `vector` without touching a voxel.
     * `box` is not moved.
     */
    isSweepClear: (box: AABB, vector: number[]) => boolean;
    processCollisions: (box: AABB, velocity: number[], resting: number[], extras?: AABB[]) => void;
    /**
     * Lift a grounded body onto the obstruction that just blocked its X/Z
     * motion, when that obstruction is no taller than `body.stepHeight`.
     *
     * The trial runs on `oldBox`, a scratch copy of the pre-move box: sweep to
     * the obstruction, rise to its top, replay the leftover X/Z motion up
     * there, and drop back onto whatever is underneath. `body.aabb` stays at
     * its post-collision position unless the step commits, and a committed
     * step is reported through `onStep` (or applied directly without one).
     */
    tryAutoStepping: (body: RigidBody, oldBox: AABB, dx: number[]) => void;
    isBodyAsleep: (body: RigidBody, dt: number, noGravity: boolean) => boolean;
    teleport: (body: RigidBody, position: number[], duration: number) => void;
}

export { BodyOptions, Collider, Engine, EngineOptions, RigidBody, SweepHit, sweep };
