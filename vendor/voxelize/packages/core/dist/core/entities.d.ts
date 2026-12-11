import { Engine as PhysicsEngine } from "@voxelize/physics-engine";
import { MessageProtocol } from "@voxelize/protocol";
import { type Camera, Group, Vector3 } from "three/webgpu";
import { NetIntercept } from "./network";
export type EntityRigidBodyMetadata = {
    isInFluid: boolean;
    fluidRatio: number;
};
/**
 * Solid boxes the server gives an entity (its `CollidersComp`), relative to
 * its position: `[minX, minY, minZ, maxX, maxY, maxZ]` each.
 */
export type EntityCollidersMetadata = [
    number,
    number,
    number,
    number,
    number,
    number
][];
export type EntityMetadata = {
    rigidBody?: EntityRigidBodyMetadata;
    colliders?: EntityCollidersMetadata;
};
type JsonValue = string | number | boolean | null | JsonValue[] | {
    [key: string]: JsonValue;
};
type MutableMetadata = {
    [key: string]: JsonValue;
};
/**
 * Metadata key the server sets on entities pinned by the freeze mechanic.
 * While true, the client must hold the entity's pose: its class update
 * (animation clocks, interpolation) is skipped entirely.
 */
export declare const FROZEN_METADATA_KEY = "frozen";
export declare function isEntityMetadataFrozen(metadata: MutableMetadata | null | undefined): boolean;
export declare class Entity<T = any> extends Group {
    entId: string;
    entType: string;
    metadata: T | null;
    constructor(id: string);
    /**
     * The scene walk's matrix update, skipped while nothing under the entity
     * draws: an instanced creature draws from its pool, and its group holds
     * only a hidden nametag. Hundreds of them were half the walk's objects,
     * rebuilt every frame for nothing. A child shown again is placed on the
     * next walk; `getWorldPosition` and `updateWorldMatrix` compute as ever.
     */
    updateMatrixWorld(force?: boolean): void;
    private hasDrawnChild;
    onCreate: (data: T) => void;
    onUpdate: (data: T) => void;
    onDelete: (data: T) => void;
    update?: () => void;
    /**
     * Called each frame in place of `update` while the server holds the
     * entity frozen. The pose holds, but state that belongs to the world
     * rather than the pose — the voxel light an instance is shaded with —
     * should keep tracking it, or a creature frozen at dusk stays lit as
     * it was when it froze (or as the pool's default, if it streamed in
     * frozen).
     */
    updateFrozen?: () => void;
    setHidden?: (hidden: boolean) => void;
    snapToTarget?: () => void;
    /**
     * This entity's own {@link EntitiesOptions.offscreenUpdateInterval}
     * (1: every frame, wherever it is). Unset, it takes the option.
     */
    offscreenUpdateInterval?: number;
    /**
     * Blocks around the entity that bound what it draws, for the off-screen
     * test: around its group's `position`, or around the position the server
     * last gave it when its class leaves the group at the origin and poses a
     * child in world space. Unset, {@link OFFSCREEN_DEFAULT_RADIUS}.
     */
    offscreenRadius?: number;
}
/** {@link Entity.offscreenRadius} when an entity names none. */
export declare const OFFSCREEN_DEFAULT_RADIUS = 2;
export type EntitiesOptions = {
    /**
     * Seconds an entity may go without any server message before it is
     * considered lost and released. Covers dropped out-of-range and delete
     * notifications so no entity can stay frozen forever.
     */
    stalenessTimeoutSeconds: number;
    /**
     * Seconds of total message silence after which staleness releases are
     * suspended, so reconnects and tab suspensions do not purge live entities.
     */
    streamSilenceGraceSeconds: number;
    /**
     * Seconds a released entity's tick watermark is kept so a late,
     * out-of-order UPDATE for it cannot resurrect it. Reordering on the
     * unordered lane is a matter of seconds; past this the watermark is
     * dropped, which is what keeps the map from growing by one entry for
     * every creature that ever streamed past the player.
     */
    releasedTickRetentionSeconds: number;
    /**
     * Frames between updates of an entity outside the camera's view and
     * farther than a few blocks from it, staggered across entities (1: every
     * entity every frame). An entity whose motion and pose follow the clock
     * (damping and springs by elapsed time, poses from the shader clock)
     * only coarsens what nobody sees. A herd posed every frame behind the
     * player was most of a crowded frame. Needs the camera passed to
     * {@link Entities.update}.
     */
    offscreenUpdateInterval: number;
    /**
     * Blocks around an entity that bound what it draws, for an entity that
     * names no {@link Entity.offscreenRadius} of its own: the one place for a
     * game whose classes share a way to say what they draw (a pool slot, a
     * model), instead of a number on each class. Asked on the entity's turn
     * of `offscreenUpdateInterval` and remembered in between. An answer under
     * {@link OFFSCREEN_DEFAULT_RADIUS}, or none, leaves the default.
     */
    offscreenRadiusOf?: (entity: Entity) => number | undefined;
    /**
     * The physics engine to keep entities' replicated colliders in, usually
     * `world.physics`: the boxes a server's `CollidersComp` gives an entity
     * (its `colliders` metadata), placed at its replicated position for as
     * long as it is in range, so the player stops at them as at blocks.
     * Without one, colliders are ignored.
     *
     * @example
     * ```ts
     * const entities = new VOXELIZE.Entities({ physics: world.physics });
     * ```
     */
    physics: PhysicsEngine | null;
};
/**
 * A network interceptor that can be used to handle `ENTITY` messages. This is useful
 * for creating custom entities that can be sent over the network.
 *
 * TODO-DOCS
 *
 * # Example
 * ```ts
 * const entities = new VOXELIZE.Entities();
 *
 * // Define an entity type.
 * class MyEntity extends VOXELIZE.Entity<{ position: VOXELIZE.Coords3 }> {
 *   onUpdate = (data) => {
 *     // Do something with `data.position`.
 *   };
 * }
 *
 * // Register the entity type.
 * entities.setClass("my-entity", MyEntity);
 *
 * // Register the interceptor with the network.
 * network.register(entities);
 * ```
 *
 * @noInheritDoc
 * @category Core
 */
/**
 * Method that asks the server for the world's on-request entity metadata
 * keys (debug views it replicates only on request) or stops them.
 */
export declare const ON_REQUEST_METADATA_METHOD = "vox-builtin:on-request-metadata";
export declare class Entities extends Group implements NetIntercept {
    map: Map<string, Entity>;
    /** Requests for the server (see `setOnRequestMetadata`). */
    packets: MessageProtocol[];
    private isOnRequestMetadataWanted;
    types: Map<string, (new (id: string) => Entity) | ((id: string) => Entity)>;
    options: EntitiesOptions;
    private liveness;
    private unregisteredTypes;
    private erroredApplySignatures;
    /**
     * Per-entity server tick of the last applied state, so out-of-order frames
     * on unordered transports (WebRTC) can never rewind an entity.
     */
    private lastAppliedTick;
    /**
     * Server tick of the newest non-motion metadata applied per entity (or of
     * its last lifecycle event). The two lanes are ordered apart: a server
     * repeats an entity's last state on the reliable lane once it goes
     * quiet, and motion for the same entity keeps arriving on the unordered
     * one. Judged against a single watermark, whichever landed second was
     * thrown away as stale: the repeat (the state it exists to deliver) or
     * the entity's resting pose.
     */
    private lastStateTick;
    /**
     * Released entities whose watermark is still held, keyed to the second
     * they were released. Insertion order is release order, so the sweep in
     * `update` stops at the first entry inside the retention window.
     */
    private releasedAt;
    /**
     * Wall-clock ms of the last motion-bearing apply per entity, plus the gap
     * samples of the current reporting window (perf logging only).
     */
    private lastMotionApplyMs;
    private motionGapSamples;
    private motionGapWindowStartMs;
    /**
     * Each entity's replicated colliders in the physics engine, with the
     * position and boxes they were placed from.
     */
    private colliders;
    private malformedColliderTypes;
    constructor(options?: Partial<EntitiesOptions>);
    setClass: (type: string, entity: (new (id: string) => Entity) | ((id: string) => Entity)) => void;
    /**
     * The server tick stamp of the newest state applied for entity `id`, or
     * `undefined` before any stamped message reached it. A client can name it
     * in a request that acts on what it sees, so an authoritative server can
     * tell how old that view was, however long the message queue held it,
     * and resolve the request against the entity as the client saw it.
     */
    /**
     * Receive the world's on-request entity metadata keys, or stop. A world
     * keeps metadata only a debug view reads (and that changes every tick)
     * out of every client's updates unless asked; ask while such a view is
     * shown. Kept across reconnects: a fresh session is asked again.
     */
    setOnRequestMetadata: (isWanted: boolean) => void;
    private requestOnRequestMetadata;
    appliedTick: (id: string) => number | undefined;
    /**
     * The network intercept implementation for entities.
     *
     * DO NOT CALL THIS METHOD OR CHANGE IT UNLESS YOU KNOW WHAT YOU ARE DOING.
     *
     * @hidden
     * @param message The message to intercept.
     */
    onMessage: (message: MessageProtocol) => void;
    private applyEntityOperation;
    /**
     * Get an entity instance by its ID.
     *
     * @param id The ID of the entity to get.
     * @returns The entity object with the given ID.
     */
    getEntityById: (id: string) => Entity<any>;
    /** Scratch for the off-screen test, and each entity's stagger. */
    private readonly view;
    /**
     * The radius of the sphere the off-screen test puts around `entity`: its
     * own {@link Entity.offscreenRadius}, else what
     * {@link EntitiesOptions.offscreenRadiusOf} last answered for it (asked
     * again when `isRefreshing`), else the default.
     */
    private boundOf;
    /**
     * Where `entity` is, for the distance and off-screen tests: its group's
     * position, or, for a class that leaves the group at the origin and poses
     * a child in world space, the position the server last gave it. Judged by
     * its group alone, such an entity stood at the world origin: in plain view
     * anywhere else, it was posed on one frame in
     * {@link EntitiesOptions.offscreenUpdateInterval}. The answer is a
     * scratch vector, good until the next call.
     */
    private placeOf;
    /**
     * Whether `entity` sits out this frame: off screen, away from the camera,
     * and not on its turn of {@link EntitiesOptions.offscreenUpdateInterval}.
     */
    private skipsOffscreen;
    update: (cameraPos?: Vector3, renderDistance?: number, camera?: Camera) => void;
    snapAllToTarget: () => void;
    /**
     * Keep an entity's replicated colliders (its `colliders` metadata, boxes
     * relative to its position) in the physics engine, placed at its
     * replicated position. Only a changed position or set of boxes moves
     * them; a box the engine would refuse is left out, and said so once per
     * entity type.
     */
    private syncColliders;
    private dropColliders;
    private reportMalformedColliderBox;
    private releaseEntity;
    /**
     * Drop the watermarks of entities released longer ago than the retention
     * window. Without this the map held one entry for every entity that ever
     * streamed into range: swimming past reefs and shoals for an hour left
     * thousands of ids nothing would ever read again.
     */
    private forgetExpiredWatermarks;
    private releaseAllEntities;
    /**
     * Console-reports an entity apply failure once per (type, operation)
     * signature. Streaming entities re-send continuously, so an unthrottled
     * report would flood the console at tick rate while adding nothing.
     */
    private reportApplyError;
    private isStaleFrame;
    private isStaleState;
    /** Monotonic, like `noteAppliedTick`. */
    private noteStateTick;
    private noteAppliedTick;
    private recordMotionApplyGap;
    private createEntityOfType;
}
export {};
//# sourceMappingURL=entities.d.ts.map