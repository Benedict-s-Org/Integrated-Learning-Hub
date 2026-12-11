import { FrameSampler } from "./frame-sampler";
import { InputLagSampler } from "./input-lag-sampler";
import { LogPane } from "./log-pane";
import { Logger } from "./logger";
import { MemorySampler, type MemorySamplerOptions } from "./memory-sampler";
import { StatusBar } from "./status-bar";
import { DebugStorage } from "./storage";
export declare const STATUS_BAR_INSET_VARIABLE = "--vxd-statusbar-inset";
export type DebugUIOptions = {
    parent?: HTMLElement;
    namespace?: string;
    hotkey?: string;
    showLogs?: boolean;
    showStatusBar?: boolean;
    visibleByDefault?: boolean;
    legacyStorageKeys?: string[];
    logger?: Logger;
    statusBarHeightPx?: number;
    memory?: MemorySamplerOptions;
};
export declare class DebugUI {
    readonly storage: DebugStorage;
    readonly logger: Logger;
    readonly sampler: FrameSampler;
    readonly inputLag: InputLagSampler;
    /** Sampled whether or not the bar is shown, like the frame sampler: a
     * memory trend takes minutes to earn, and the moment the player opens the
     * bar to ask about it is not the moment to start collecting. */
    readonly memory: MemorySampler;
    readonly logs: LogPane;
    readonly statusBar: StatusBar;
    readonly element: HTMLDivElement;
    private readonly storageScope;
    private readonly parent;
    private readonly visiblePath;
    private readonly isStatusBarMounted;
    private isVisible;
    private hotkeyHandler;
    constructor(options?: DebugUIOptions);
    setVisible(visible: boolean): void;
    toggleVisibility(): void;
    isShown(): boolean;
    update(): void;
    dispose(): void;
    private applyVisibility;
    private publishStatusBarInset;
    private bindHotkey;
}
//# sourceMappingURL=debug-ui.d.ts.map