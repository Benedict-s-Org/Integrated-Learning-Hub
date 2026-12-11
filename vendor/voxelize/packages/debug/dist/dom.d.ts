export type StyleDecl = Partial<CSSStyleDeclaration>;
export declare const applyStyles: (element: HTMLElement | undefined | null, styles: StyleDecl) => void;
export declare const createElement: <K extends keyof HTMLElementTagNameMap>(tag: K, options?: {
    className?: string;
    id?: string;
    text?: string;
    title?: string;
    attrs?: Record<string, string>;
    styles?: StyleDecl;
    parent?: HTMLElement;
}) => HTMLElementTagNameMap[K];
export declare const clamp: (value: number, min: number, max: number) => number;
export declare const round: (value: number, step: number) => number;
export declare const isInteractiveTarget: (target: EventTarget | null) => boolean;
//# sourceMappingURL=dom.d.ts.map