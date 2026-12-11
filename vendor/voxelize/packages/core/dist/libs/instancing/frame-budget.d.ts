export declare const LOAD_PHASE_BATCH_MS = 8;
export type BudgetedWorkOutcome = "worked" | "skipped" | "exhausted" | "yield";
export type LoadPhaseDrainScheduling = "task" | "frame";
export type LoadPhaseTaskPriority = "background" | "user-visible";
export declare function setLoadPhaseDrainScheduling(mode: LoadPhaseDrainScheduling, priority?: LoadPhaseTaskPriority): void;
export type HiddenTabTicker = (onTick: () => void, intervalMs: number) => () => void;
export declare function setHiddenTabTicker(ticker: HiddenTabTicker): void;
export interface BudgetedDrain {
    schedule(): void;
    cancel(): void;
}
export declare function createBudgetedDrain(budgetMs: number, work: () => BudgetedWorkOutcome, onDrained?: () => void): BudgetedDrain;
//# sourceMappingURL=frame-budget.d.ts.map