import * as THREE from "three/webgpu";
import { Entity } from "../../core/entities";
import type { World } from "../../core/world";
import type { Coords3 } from "../../types";
import type { SkinnedInstancePool, SkinnedRigInfo } from "./skinned-instance-pool";
/** The metadata an instanced entity reads from the server's stream. */
export interface InstancedEntityData {
    position: Coords3;
    /** Facing as a direction vector; only its yaw is used. */
    direction?: number[];
    variant?: string;
    baby?: boolean;
    /** Uniform scale of the whole body. */
    size?: number;
}
export interface InstancedEntityOptions {
    world?: World | null;
    /**
     * The light an instance standing at a point is shaded with (multiplier
     * for its albedo). `LightShined.lightAt` fits; instances stay at the
     * pool's white default when this is unset.
     */
    lightAt?: (position: THREE.Vector3) => THREE.Color | null;
    /** Frames between light samples (staggered per entity). Defaults to 3. */
    lightIntervalFrames?: number;
}
/**
 * An entity drawn as one slot of a {@link SkinnedInstancePool}. It holds the
 * slot for its lifetime, follows the server's position and facing with
 * damping, writes its instance matrix, voxel light and own tint
 * ({@link instanceTint}), and calls {@link animate} each frame for the
 * family's bone pose.
 *
 * A family subclasses it and implements `animate`, posing bones with
 * {@link setBone} (each matrix rotates the bone's boxes about their pivot).
 *
 * @example
 * ```ts
 * class Walker extends InstancedEntity {
 *   protected animate(time: number) {
 *     const swing = Math.sin(time * 6) * 0.5 * this.movement;
 *     this.setBone(BONE.LEG_L, this.boneMatrix.makeRotationX(swing));
 *     this.setBone(BONE.LEG_R, this.boneMatrix.makeRotationX(-swing));
 *   }
 * }
 * entities.setClass("walker", (id) => new Walker(id, walkerPool, { world }));
 * ```
 */
export declare abstract class InstancedEntity<TData extends InstancedEntityData = InstancedEntityData, TVariant extends string = string> extends Entity<TData> {
    protected slot: number;
    protected rig: SkinnedRigInfo | null;
    protected variant: TVariant;
    protected isBaby: boolean;
    protected size: number;
    /** Where the server last put the entity; `position` damps toward it. */
    readonly targetPosition: THREE.Vector3;
    protected targetYaw: number;
    protected yaw: number;
    /** Fraction of the gap closed per frame. */
    protected positionDamping: number;
    protected yawDamping: number;
    /**
     * 0 at rest, 1 while travelling, eased between: the walk-versus-idle blend
     * a pose usually scales its swing by.
     */
    protected movement: number;
    /** The instance matrix as last written (identity before the first). */
    protected readonly instanceWorldMatrix: THREE.Matrix4;
    /** Scratch for `animate`; reuse rather than allocate per frame. */
    protected readonly boneMatrix: THREE.Matrix4;
    protected world: World | null;
    private readonly pool;
    private readonly lightAt;
    private readonly lightIntervalFrames;
    private readonly ordinal;
    private hidden;
    private lastFrameMs;
    private ownTime;
    private frameCount;
    private readonly tempEuler;
    private readonly tempQuat;
    private readonly tempScale;
    constructor(id: string, pool: SkinnedInstancePool<TVariant> | null, options?: InstancedEntityOptions);
    /**
     * Poses the bones for this frame. `time` is the world's shader clock in
     * seconds (every client agrees on it), `deltaTime` the frame step.
     */
    protected abstract animate(time: number, deltaTime: number): void;
    /** The pool the slot lives in. Override to resolve it lazily. */
    protected getPool(): SkinnedInstancePool<TVariant> | null;
    /** Which variant the data asks for; `data.variant` by default. */
    protected readVariant(data: TData): TVariant | undefined;
    /** Family-specific fields of every message, the creation one included. */
    protected onData(_data: TData): void;
    /** Body pitch and roll (radians), folded into the instance matrix. */
    protected bodyPitch(): number;
    protected bodyRoll(): number;
    /**
     * Whether the body is stepping without travelling (turning on the spot):
     * `movement` counts it as travel. A family with a stride clock answers
     * from its `isTurning`.
     */
    protected isSteppingInPlace(): boolean;
    onCreate: (data: TData) => void;
    onUpdate: (data: TData) => void;
    onDelete: () => void;
    snapToTarget: () => void;
    setHidden: (hidden: boolean) => void;
    updateFrozen: () => void;
    update: () => void;
    /** Flashes the instance red, fading over a third of a second. */
    markHit: () => void;
    /** Sets one bone's matrix, relative to the bone's pivot. */
    protected setBone(boneIndex: number, matrix: THREE.Matrix4): void;
    protected get isHidden(): boolean;
    /**
     * Damps `position` and `yaw` toward the stream at the same speed whatever
     * the frame rate (a far jump snaps); override to attach to a rider.
     */
    protected resolveMotion(_deltaTime: number): void;
    /** Builds the instance matrix: position, yaw/pitch/roll, `size`. */
    protected composeInstanceMatrix(out: THREE.Matrix4): void;
    protected writeInstanceMatrix(): void;
    /** Samples the voxel light into the instance, every few frames. */
    protected refreshLight(force?: boolean): void;
    /**
     * This individual's colouring over its variant's paint, as RGB
     * multipliers (`SkinnedInstancePool.setInstanceTint`), or null for the
     * paint as baked. Asked whenever the entity takes a slot (its first frame,
     * a change of variant or age); a family whose tint changes at another
     * time calls `applyTint`. Derive it from something every client shares,
     * such as the entity id, so every player sees the same animal.
     */
    protected instanceTint(): readonly [number, number, number] | null;
    /** Writes `instanceTint` into the slot the entity holds. */
    protected applyTint(): void;
    /** Takes a slot for the current variant; a full pool leaves it at -1. */
    protected acquireSlot(): void;
    protected releaseSlot(): void;
    protected reslot(): void;
    /**
     * The off-screen bound follows the body: the reach of the slot's variant
     * at this size, never under the default. A large body is then posed every
     * frame while only its far end is in view.
     */
    private refreshOffscreenRadius;
    private readCommon;
    private readTime;
}
//# sourceMappingURL=instanced-entity.d.ts.map