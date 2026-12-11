import * as THREE from "three/webgpu";
export type RosterUpdate = (deltaTime: number, renderer: THREE.Renderer) => void;
export type RosterPool = THREE.Object3D & {
    dispose(): void;
};
export type UpdatingRosterPool = RosterPool & {
    update(deltaTime: number, renderer: THREE.Renderer): void;
};
export interface RosterWarmupOptions {
    budgetMs: number;
    before?: () => Promise<void>;
    after?: () => Promise<void>;
    isVariantReady?: (key: string) => boolean;
}
export interface RosterWarmupStats {
    variantCount: number;
    variantTotal: number;
    bakeMs: number;
}
/**
 * Owns a game's instanced entity pools: adds them to the scene, advances
 * them every frame, bakes every variant during the load phase under a frame
 * budget, and disposes them together.
 *
 * The warmup is the point. Baking a variant the first time an entity of it
 * appears converts one loading stall into a hitch every time something new
 * walks into view, so the join flow awaits {@link warm} and the player is
 * held out of the world until the whole roster is baked. Pools take part by
 * implementing {@link WarmablePool}; a pool that does not is never warmed
 * and should report its on-demand builds through `noteLazyBake`.
 */
export declare class InstancedEntityRoster extends THREE.Group {
    private readonly entries;
    private warmablePools;
    private warmupIndex;
    private warmupDrain;
    private warmup;
    private warmupBudgetMs;
    private isVariantReady;
    private resolveDrained;
    private currentPoolBakedCount;
    private drainedPoolVariantCount;
    private warmupBakeMs;
    protected isDisposed: boolean;
    /** Adds a pool whose `update(deltaTime, renderer)` advances it. */
    register<T extends UpdatingRosterPool>(pool: T): T;
    /** Adds a pool advanced by `update`, or not per frame at all when null. */
    register<T extends RosterPool>(pool: T, update: RosterUpdate | null): T;
    /** Registered pools, in registration order. */
    get pools(): readonly RosterPool[];
    /**
     * Bakes every variant of every warmable pool, a slice per frame, and
     * resolves once the roster is complete. Calling it again returns the same
     * promise. Neither it nor its hooks' absence ever rejects on its own.
     */
    warm(options: RosterWarmupOptions): Promise<void>;
    setWarmupBudget(budgetMs: number): void;
    private startDrain;
    readWarmupStats(): RosterWarmupStats;
    update(deltaTime: number, renderer: THREE.Renderer): void;
    /**
     * Every pool that is a group, for the shadow passes. Derived from the
     * scene graph rather than listed by hand: a hand list once left three
     * families out, so they only ever cast the bind-pose silhouette of the
     * generic depth material.
     */
    listShadowCasterPools(): THREE.Group[];
    dispose(): void;
    private getWarmablePools;
    private warmNextVariant;
    /**
     * Warmup bakes every variant so the first live spawn does not hitch, which
     * leaves many InstancedMeshes in the graph at count 0. three.js still walks
     * those for frustum culling and the shadow pass, so an empty mesh is not
     * free. Hide them until a slot is actually allocated.
     */
    private hideEmptyInstanceMeshes;
}
//# sourceMappingURL=instanced-entity-roster.d.ts.map