import * as THREE from "three/webgpu";
import { Box3, Camera, Group, Matrix4, NodeMaterial, Object3D, OrthographicCamera, type Renderer, RenderTarget, Scene, Texture, Vector3 } from "three/webgpu";
export interface CSMConfig {
    cascades: number;
    shadowMapSize: number;
    /**
     * Map size for cascades past the first. The far cascades cover tens of
     * times the near cascade's area, so their texel density per block is far
     * higher than it needs to be at the near cascade's resolution — and a far
     * cascade re-render's depth-write cost is what turns a shadow refresh
     * into a dropped frame at high display resolutions.
     */
    farShadowMapSize: number;
    /**
     * Shadow strength at or below which cascade re-renders are skipped
     * entirely. During the dusk handoff the light azimuth swings 180 degrees
     * from sun to moon while the same curve fades shadows to invisibility;
     * re-rendering every cascade to track a swing nobody can see is the
     * single most expensive thing the renderer does all day.
     */
    shadowStrengthRenderFloor: number;
    /**
     * Light-direction speed, in radians per second, above which direction
     * changes stop marking cascades dirty. The day-cycle drift turns the
     * light at most 0.005 rad/s on a twenty-minute day; the dusk sun-to-moon
     * handoff swings it twenty times faster, fast enough that shadows
     * re-rendered mid-swing are stale by the time they are sampled. The
     * skipped motion keeps accumulating against the dirty threshold, so the
     * first calm frame after a swing (or a time-command jump) still
     * refreshes every cascade at the settled direction.
     *
     * A speed rather than a per-frame step: the same drift is a bigger step
     * on a longer frame, and a per-frame cap read it as a swing on every page
     * below about 52 fps, so the cascades stopped following the sun there.
     */
    maxLightSwingPerSecond: number;
    /**
     * Player movement (blocks per frame) below which the camera counts as
     * still. Control smoothing approaches its target asymptotically and
     * never lands bit-exactly, so an exact-equality stillness test never
     * fires; this floor sits well above that residue and well below any
     * motion a player could perceive.
     */
    stillCameraPositionEpsilon: number;
    /**
     * Max absolute per-element view-projection delta below which the camera
     * counts as still, catching rotation the positional test cannot see.
     */
    stillCameraMatrixEpsilon: number;
    maxShadowDistance: number;
    shadowBias: number;
    shadowNormalBias: number;
    shadowSlopeBiasScale: number;
    shadowSlopeBiasMin: number;
    shadowTopFaceBiasScale: number;
    shadowSideFaceBiasScale: number;
    isDepthPolygonOffsetEnabled: boolean;
    depthPolygonOffsetFactor: number;
    depthPolygonOffsetUnits: number;
    lightMargin: number;
    shadowCasterDistance: number;
    entityShadowFrameInterval: number;
}
/**
 * Blocks from the player within which entities cast dynamic shadows. The
 * cascade entity refresh and the caller's decision of whether any entity is
 * worth a refresh at all must agree on this number, or entities outside it
 * trigger full cascade re-renders for shadows that are then distance-culled
 * before drawing.
 */
export declare const ENTITY_SHADOW_DISTANCE = 32;
/**
 * How far an entity's body reaches from its origin, in blocks, for a caster
 * much larger than a creature: its `userData.shadowReach`, and 0 for
 * everything else. The entity shadow distance and a cascade's frustum are
 * tested against a sphere of this radius about the origin, where a creature
 * is tested as a point. So a body eighty blocks long casts a moving shadow
 * where its flank passes the player though its origin is far off; left to
 * the scene pass like any far entity, it would lay down the shadow of
 * wherever it was when the cascade was last drawn and leave it there.
 * The caller's check of whether any entity is worth a refresh must add the
 * same reach.
 */
export declare function shadowReachOf(entity: Object3D): number;
/**
 * The slice of the shared shadow ledger CSM consults. Injected rather than
 * imported so the CSM renderer stays constructible without the local-light
 * system (and byte-identical in behavior when no ledger is attached).
 */
export interface CSMShadowLedger {
    chargeCsmNear(units: number): void;
    requestCsmFar(units: number): boolean;
}
/**
 * What draws the sun's translucent caster layer
 * ({@link CSMRenderer.setTranslucentCasters}): for each object the scene
 * would draw from a near cascade, the material it casts its transmittance
 * with (rgb: the light it lets through, written with depth), or null to
 * leave it out. Opaque casters stay in the depth pass.
 */
export interface TranslucentCasterSource {
    materialFor(object: Object3D, material: THREE.Material): THREE.Material | null;
    /**
     * The lattice pass (optional): the material each see-through caster
     * writes its face into the layer's lattice half with (which plane, which
     * atlas cell, its mean's luminance; the nearest face to the sun wins on
     * depth), so a receiver can look the face's own texel up where the sun
     * ray through it crosses that face (`sunTransmittance`). Null leaves the
     * object out.
     */
    latticeMaterialFor?(object: Object3D, material: THREE.Material): THREE.Material | null;
    /**
     * Called right before the lattice pass draws, with the frame it draws in:
     * the uniforms the lattice casters write with and the receivers read the
     * lattice back with must hold these until the next draw.
     */
    beginLattice?(frame: TranslucentLatticeFrame): void;
}
/**
 * The frame the translucent layer's lattice half is drawn in, per near
 * cascade: where the sun is, and how the layer's uv steps through the
 * world. A plane's place is written relative to `origin` (whole blocks), so
 * half floats hold it exactly.
 */
export type TranslucentLatticeFrame = {
    /** Whole blocks: a face's plane is written relative to it. */
    readonly origin: Vector3;
    /** Per near cascade: unit vector toward the sun the cascade is drawn from. */
    readonly sunward: readonly Vector3[];
    /** Per near cascade: the world step for one unit of the cascade's uv x. */
    readonly axisU: readonly Vector3[];
    /** Per near cascade: the world step for one unit of the cascade's uv y. */
    readonly axisV: readonly Vector3[];
};
export declare class CSMRenderer {
    private config;
    private cascades;
    private lightDirection;
    private lastLightDirection;
    private renderLightDirection;
    private frustum;
    private depthMaterial;
    private lastCameraPosition;
    private lastViewProjection;
    private isCameraStill;
    private currentShadowStrength;
    private lastFrameLightSwing;
    private lastLightSwingPerSecond;
    private lastUpdateAt;
    private lastMainCamera;
    private cascadeDirty;
    private cascadeNeedsRender;
    /**
     * Times each cascade's map has been drawn. A shadow in a map moves only
     * when the map is drawn again, so this over frames is how often shadows
     * update: every frame of a walk for the near cascade, where the walker's
     * own shadow falls (see `getDebugState`).
     */
    private cascadeDrawCounts;
    private cascadeGeometryStale;
    private tempMatrix;
    private tempVec3;
    private skipShadowObjectsCache;
    private ledger;
    private ledgerNearUnits;
    private ledgerFarUnits;
    private cascadeFrustum;
    private reachSphere;
    private cascadeMatrix;
    private hiddenObjects;
    /** The translucent caster layer, per near cascade (`setTranslucentCasters`). */
    private translucentSource;
    /**
     * Both near cascades' layers side by side (rgb light let through, a
     * depth), then, when the source has a lattice pass, both near cascades'
     * lattice halves (`TranslucentCasterSource.latticeMaterialFor`).
     */
    private translucentTarget;
    private translucentLayerSize;
    /** The frame the lattice half was last drawn in (`latticeFrame`). */
    private readonly latticeFrameState;
    private readonly translucentScratchColor;
    private readonly renderedThisFrame;
    private hiddenEntities;
    private activePoolsScratch;
    private poolOriginalMaterials;
    /**
     * Each near dynamic caster draws exactly once per near cascade, from a
     * borrowed caster list (`renderCascadeCasters`), never once in the
     * whole-scene pass and again through a reparented batch.
     */
    private casterBatch;
    private batchCasters;
    private poolSwapStack;
    private arePoolDepthMaterialsSwapped;
    /**
     * Objects no whole-scene depth pass may draw: explicit registrations (the
     * instanced-pool root, whose pools cast only through their own skinned
     * depth materials) plus scene-level see-through effects found by
     * {@link isNonCasterEffect}. Hidden once per shadow frame around every
     * depth consumer, so the sun's maps and the torches' atlas agree.
     */
    private shadowExclusions;
    /** Whether a host's {@link hideNonCasters} is in effect right now. */
    private isHidingNonCasters;
    /**
     * Objects that are never casters at all: hidden by
     * {@link hideNonCasters}. See {@link addNeverCaster}.
     */
    private neverCasters;
    private hiddenNonCasters;
    private frustumCenter;
    private frustumUp;
    private lightViewMatrix;
    private lightViewMatrixInverse;
    private lightSpaceCenter;
    private tempLookAtTarget;
    private cornerPool;
    private fitCamera;
    private fitMatrix;
    constructor(config?: Partial<CSMConfig>);
    private initCascades;
    setLightDirection(direction: Vector3): void;
    markAllCascadesDirty(): void;
    /**
     * Makes the next shadow pass draw whatever the light is doing. Faded
     * shadows (the dusk dip, the sun-to-moon handoff) and a fast-swinging light
     * skip every cascade draw, which is right in play and wrong in a warmup:
     * frames drawn to link programs ahead of play then link no depth program,
     * and every one of them builds together when the shadows come back. The
     * cascades are refitted to the light as it stands, since the accepted
     * direction stops following it through the skip.
     */
    forceRender(): void;
    private isRenderForced;
    private get isShadowSkipped();
    markAllCascadesForRender(): void;
    /**
     * Share the per-frame shadow budget with the local light atlas. The near
     * cascade is priority 1 and only *records* its spend; far cascades ask for
     * a grant where the hard-coded one-far-per-frame rule used to be the only
     * throttle. With no ledger attached (or no local lights active — the
     * ledger grants unconditionally then), behavior is exactly today's.
     */
    attachShadowLedger(ledger: CSMShadowLedger | null, nearUnits?: number, farUnits?: number): void;
    /**
     * The `skipShadow`-flagged objects every depth consumer must hide. The
     * local shadow atlas hides the same list, so casters can never disagree
     * between the sun's maps and a torch's.
     */
    get skipShadowObjects(): readonly Object3D[];
    rebuildSkipShadowCache(scene: Scene): void;
    /**
     * @param deltaSeconds Time since the previous update. Measured between
     * calls when omitted; a caller stepping a simulated clock passes its own.
     */
    update(mainCamera: Camera, sunDirection: Vector3, playerPosition?: Vector3, shadowStrength?: number, deltaSeconds?: number): void;
    /**
     * Computes the cascade's candidate fit on the scratch camera and reports
     * whether the resulting shadow matrix differs from the one the map was
     * last drawn with. Nothing on the cascade is touched: the caller applies
     * the fit only together with the draw it belongs to.
     *
     * The fit reads only the player position, the accepted light direction,
     * and per-cascade constants, and the light-space centre snaps to the
     * texel grid — so rotation and sub-texel movement reproduce the previous
     * matrix bit for bit, and the comparison can be exact.
     */
    private fitCascade;
    /**
     * How many of a cascade's depth texels its fit snaps by: 1, or the
     * translucent layer's texel in depth texels for a near cascade while the
     * layer is drawn (see `fitCascade`).
     */
    private snapTexelsOf;
    private applyCascadeFit;
    addSkipShadowObject(object: Object3D): void;
    removeSkipShadowObject(object: Object3D): void;
    /**
     * Keep `object` (and its subtree) out of every whole-scene depth pass.
     * Unlike {@link addSkipShadowObject} this needs no material flag, so a
     * group can be excluded — the instanced-pool root is registered here
     * because its pools cast only through dedicated passes that render each
     * pool as its own root.
     */
    addShadowExclusion(object: Object3D): void;
    removeShadowExclusion(object: Object3D): void;
    /**
     * Keep `object` (and its subtree) out of every depth pass, always: a
     * stand-in that only ever draws where real geometry does not, such as the
     * far-terrain layer. Its own shader discards it under the loaded chunks,
     * but a depth pass draws it with the shared depth material and no such
     * test, so it would shade the real ground below it. `castShadow` alone
     * does not keep it out: the cascades render the whole scene. Holds
     * whether or not the host brackets its passes in {@link hideNonCasters}.
     */
    addNeverCaster(object: Object3D): void;
    removeNeverCaster(object: Object3D): void;
    /**
     * Hide everything no depth pass may draw, for one shadow frame: the
     * never-casters (registered, or direct children of `scene` that
     * {@link isMarkedNeverCaster} marks), the registered exclusions and every
     * direct child of `scene` that
     * {@link isNonCasterEffect} identifies. Call once before the frame's
     * first depth pass (cascades and local lights alike) and pair with
     * {@link restoreNonCasters}.
     */
    hideNonCasters(scene: Scene): void;
    restoreNonCasters(): void;
    render(renderer: Renderer, scene: Scene, entities?: Object3D[], maxEntityShadowDistance?: number, instancePools?: Group[], poolBounds?: readonly (Box3 | null)[]): void;
    /**
     * Casts the sun through see-through blocks: per near cascade, a layer
     * holding, where a see-through caster stands, the light it lets through
     * (rgb) and its depth (a), both near cascades side by side in one
     * half-float texture (one binding for the chunk shading, which is close to
     * WebGPU's sixteen sampled textures per stage). `source` picks each
     * caster's material. Drawn when a near cascade redraws (both halves: a
     * clear wipes the whole texture), so a still scene keeps it; receivers
     * read it with `sunTransmittance`. `null` frees it.
     */
    setTranslucentCasters(source: TranslucentCasterSource | null): void;
    private translucentHasLattice;
    /**
     * The translucent layer (see {@link setTranslucentCasters}): `layers`
     * regions side by side, region `i` in `[i / layers, (i + 1) / layers)` of
     * u: the near cascades' light (rgb) and depth (a) first, then, when
     * `hasLattice`, each near cascade's lattice half in the same order
     * (region `layers / 2 + i` for cascade `i`). Null while there is none.
     */
    getTranslucentMap(): {
        atlas: Texture;
        layers: number;
        hasLattice: boolean;
    } | null;
    /** The frame the lattice half was last drawn in (`TranslucentLatticeFrame`). */
    get latticeFrame(): TranslucentLatticeFrame;
    /**
     * Fills the lattice frame from the near cascades as they were fitted for
     * this draw: each camera's basis (it looks from the sun down its -z), its
     * span, and the player's whole-block position as the origin.
     */
    private updateLatticeFrame;
    private renderTranslucentCasters;
    /**
     * One cascade's depth under the single caster pass. The whole-scene pass
     * draws the static world only: every instanced pool is hidden (the
     * generic depth material would draw its creatures in their bind pose),
     * and so is every entity this cascade draws itself. A near cascade then
     * draws its casters once, from a borrowed list — the pools with a live
     * instance in reach through their own skinned depth materials, and the
     * near entities through the shared depth material. The far cascade hides
     * every dynamic caster, as it always has.
     *
     * Entities beyond the entity shadow distance stay in the near cascades'
     * scene pass exactly as before, so nothing but the duplicate draw and the
     * bind-pose pool silhouettes changes.
     */
    private renderCascadeCasters;
    /**
     * Put every visible pool mesh on its skinned depth material for the rest
     * of this render call, marked so the batch's override material cannot
     * replace it. Restored (material and override flag) at the end of
     * `render`.
     */
    private swapPoolDepthMaterials;
    private entityShadowFrameCounter;
    private shouldRenderEntityShadows;
    markCascadesForEntityRender(): void;
    getUniforms(): {
        uShadowMaps: Texture[];
        uShadowMatrices: Matrix4[];
        uCascadeSplits: number[];
        uShadowBias: number;
        uShadowNormalBias: number;
        uShadowSlopeBiasScale: number;
        uShadowSlopeBiasMin: number;
        uShadowTopFaceBiasScale: number;
        uShadowSideFaceBiasScale: number;
        uNumCascades: number;
    };
    getShadowMap(index: number): Texture | null;
    getCascadeMatrix(index: number): Matrix4 | null;
    getCascadeSplit(index: number): number;
    get numCascades(): number;
    /**
     * The depth material every cascade draws its casters with. A load-time
     * shader warmup compiles it against each kind of caster (plain, instanced,
     * batched) so no depth program is built on a frame the player sees.
     */
    /**
     * The clip-space convention the cascade cameras project with (three sets
     * it to the renderer's on first draw), for depth spans measured in the
     * stored map.
     */
    get cascadeCoordinateSystem(): THREE.CoordinateSystem;
    get casterDepthMaterial(): NodeMaterial;
    /**
     * What a cascade draws its casters with, beyond the target: an
     * orthographic camera (a pipeline is keyed by the camera's kind), the
     * world scene for the static pass, and `casterScene` for the casters a
     * near cascade draws from its borrowed list.
     */
    get casterView(): {
        camera: OrthographicCamera;
        casterScene: Scene;
    } | null;
    /** A cascade's target: what a caster's depth pipeline is built for. */
    get casterTarget(): RenderTarget | null;
    getDebugState(): {
        isCameraStill: boolean;
        cascadeDirty: boolean[];
        cascadeNeedsRender: boolean[];
        cascadeDrawCounts: number[];
        currentShadowStrength: number;
        lastFrameLightSwing: number;
        lastLightSwingPerSecond: number;
        lightLagRadians: number;
    };
    /**
     * The angle between the live light and the direction the cascades were
     * last fitted to: how far drawn shadows lag the sun.
     */
    get lightLagRadians(): number;
    get shadowBias(): number;
    dispose(): void;
}
//# sourceMappingURL=csm-renderer.d.ts.map