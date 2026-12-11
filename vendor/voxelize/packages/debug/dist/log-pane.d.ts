import type { Logger } from "./logger";
import type { StorageScope } from "./storage";
export type LogPaneOptions = {
    logger: Logger;
    storage: StorageScope;
};
export declare class LogPane {
    readonly element: HTMLDivElement;
    private readonly logger;
    private readonly storage;
    private readonly bodyElement;
    private readonly listElement;
    private readonly searchInput;
    private readonly levelButtons;
    private readonly pauseButton;
    private readonly clearButton;
    private readonly badgeElement;
    private readonly headerTitle;
    private filters;
    private rows;
    private unsubscribe;
    private isCollapsed;
    private autoScroll;
    private unreadCount;
    constructor(options: LogPaneOptions);
    setCollapsed(collapsed: boolean): void;
    toggleCollapsed(): void;
    isOpen(): boolean;
    getUnreadCount(): number;
    setTitle(title: string): void;
    dispose(): void;
    private appendRow;
    private renderRow;
    private matchesFilters;
    private rerender;
    private trim;
    private scrollToBottom;
    private applyLevelButtonState;
    private applyCollapsed;
    private refreshBadge;
    private loadFilters;
    private persistFilters;
}
//# sourceMappingURL=log-pane.d.ts.map