import { type StyleDecl } from "./dom";
import { FpsMeter } from "./fps-meter";
export type DebugOptions = {
    stats?: boolean;
    onByDefault?: boolean;
    containerId?: string;
    dataClass?: string;
    entriesClass?: string;
    lineClass?: string;
    dataStyles?: StyleDecl;
    entriesStyles?: StyleDecl;
    lineStyles?: StyleDecl;
    newLineStyles?: StyleDecl;
    statsStyles?: StyleDecl;
    showVoxelize?: boolean;
    asyncPeriod?: number;
};
declare const defaultOptions: Required<Omit<DebugOptions, "dataStyles" | "entriesStyles" | "lineStyles" | "newLineStyles" | "statsStyles">> & {
    dataStyles: StyleDecl;
    entriesStyles: StyleDecl;
    lineStyles: StyleDecl;
    newLineStyles: StyleDecl;
    statsStyles: StyleDecl;
};
/**
 * Backward-compatible Debug class.
 *
 * @deprecated Prefer `DebugUI` from `@voxelize/debug`. This class is kept so
 * existing `@voxelize/core` consumers continue to work unchanged.
 */
export declare class LegacyDebug {
    visible: boolean;
    options: typeof defaultOptions;
    dataWrapper: HTMLDivElement;
    entriesWrapper: HTMLDivElement;
    domElement: HTMLElement;
    stats?: FpsMeter;
    private sampler?;
    private entries;
    constructor(domElement?: HTMLElement, options?: DebugOptions);
    registerDisplay: <T = unknown>(title: string, object?: T | (() => unknown), attribute?: keyof T, formatter?: (value: unknown) => string) => this;
    removeDisplay: (title: string) => void;
    displayTitle: (title: string) => this;
    displayNewline: () => this;
    toggle: (force?: boolean | null) => void;
    update: () => void;
    dispose: () => void;
    remove: () => void;
    private makeEntry;
    private makeLine;
}
export {};
//# sourceMappingURL=legacy-debug.d.ts.map