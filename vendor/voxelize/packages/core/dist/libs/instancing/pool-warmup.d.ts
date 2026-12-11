export interface WarmablePool {
    warmNextVariant(): boolean;
    warmableVariantCount(): number;
    peekNextVariantKey?(): string | null;
}
export declare function warmableRosterCount<TType extends string>(types: readonly TType[], hasBabies: boolean): number;
export declare function isWarmablePool(child: object): child is WarmablePool;
export declare function warmNextRosterEntry<TType extends string>(types: readonly TType[], hasBabies: boolean, isWarm: (type: TType, baby: boolean) => boolean, bake: (type: TType, baby: boolean) => void): boolean;
export declare function peekNextRosterEntry<TType extends string>(types: readonly TType[], hasBabies: boolean, isWarm: (type: TType, baby: boolean) => boolean): {
    type: TType;
    baby: boolean;
} | null;
export type LazyWorkKind = string;
export interface LazyWorkEntry {
    kind: LazyWorkKind;
    label: string;
    isAfterInteractive: boolean;
}
export declare function isPlayInteractive(): boolean;
export declare function onPlayInteractive(listener: () => void): () => void;
export declare function markPlayInteractive(): void;
export declare function noteLazyWork(kind: LazyWorkKind, label: string): void;
export declare function noteLazyBake(pool: string, variant: string): void;
export declare function readLazyWork(): readonly LazyWorkEntry[];
export declare function readLazyWorkAfterInteractive(): readonly LazyWorkEntry[];
export declare function resetLazyWorkLedger(): void;
//# sourceMappingURL=pool-warmup.d.ts.map