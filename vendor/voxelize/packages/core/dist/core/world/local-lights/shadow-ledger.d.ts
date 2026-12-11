/**
 * The shared per-frame shadow budget, charged in *face units* (one 256²
 * local face = 1; the CSM near cascade ≈ 4; a far cascade ≈ 6 — calibration
 * lives in {@link LocalLightsOptions}). Both shadow consumers — the CSM
 * cascades and the local light atlas — draw depth from the same GPU in the
 * same frame, so they share one explicit budget instead of discovering each
 * other through dropped frames.
 *
 * Grant order per frame, matching the RFC:
 *
 *  1. CSM near cascade — priority 1, *never* denied. Gameplay-critical, and
 *     denying it would change CSM behavior in zero-light worlds
 *     (invariant 6). Overdraft is recorded, not prevented.
 *  2. Dynamic local faces — a held light follows the player; staleness is
 *     visible immediately. The local scheduler *reserves* these units before
 *     CSM renders so a far cascade cannot eat them first.
 *  3. CSM far cascades — already deferred one-per-frame today; the ledger
 *     formalizes it. To keep CSM byte-identical when no local lights are
 *     active, denial only applies while locals are actually consuming
 *     (reservation or spend); and to prevent starvation under a permanently
 *     reserving held light, a far cascade denied `maxFarDeferrals` frames in
 *     a row is force-granted on the next.
 *  4. Invalidated static local faces, FIFO — drain over frames; a TNT blast
 *     re-renders torch shadows over several frames, not one.
 */
export declare class ShadowFrameLedger {
    /** Mutated in place every frame; never reallocated. */
    readonly frameStats: {
        budget: number;
        used: number;
        csmNearUnits: number;
        csmFarUnits: number;
        localDynamicUnits: number;
        localStaticUnits: number;
        reservedUnits: number;
        csmFarDenied: number;
        csmFarForced: number;
        localDenied: number;
    };
    private budget;
    private used;
    private reserved;
    private localUsedThisFrame;
    private localUsedLastFrame;
    private consecutiveFarDenials;
    private readonly maxFarDeferrals;
    constructor(maxFarDeferrals?: number);
    beginFrame(budgetUnits: number): void;
    /**
     * Reserve units for this frame's dynamic local faces, before CSM renders.
     * Returns the units actually reserved (never more than the free budget, so
     * a huge demand cannot push CSM near into overdraft on its own).
     */
    reserveDynamic(units: number): number;
    /** CSM near cascade: unconditional. Records the spend, may overdraw. */
    chargeCsmNear(units: number): void;
    /**
     * CSM far cascade: granted unless local lights are actively sharing the
     * frame *and* the cascade does not fit next to their reservation. A denial
     * leaves the cascade's dirty flag set upstream, so it retries next frame;
     * after `maxFarDeferrals` consecutive denials the grant is forced.
     */
    requestCsmFar(units: number): boolean;
    /**
     * Local faces. `dynamic` requests may consume their reservation even when
     * a forced far cascade overdrew the frame; `static` requests only ever use
     * budget that nobody reserved — they are the drain-over-frames tier.
     */
    requestLocal(kind: "dynamic" | "static", units: number): boolean;
    /** Free units left this frame (after reservations). */
    get remaining(): number;
}
//# sourceMappingURL=shadow-ledger.d.ts.map