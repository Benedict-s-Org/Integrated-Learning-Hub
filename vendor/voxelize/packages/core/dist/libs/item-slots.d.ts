import { DirectionalLight, Object3D, OrthographicCamera, type Renderer, Scene, Vector3 } from "three/webgpu";
import { CameraPerspective } from "../common";
import { Inputs } from "../core/inputs";
export type ItemSlotsOptions = {
    wrapperClass: string;
    wrapperStyles: Partial<CSSStyleDeclaration>;
    wrapperPadding: number;
    slotClass: string;
    slotHoverClass: string;
    slotFocusClass: string;
    slotSubscriptClass: string;
    slotMargin: number;
    slotPadding: number;
    slotGap: number;
    slotWidth: number;
    slotHeight: number;
    slotStyles: Partial<CSSStyleDeclaration>;
    slotSubscriptStyles: Partial<CSSStyleDeclaration>;
    horizontalCount: number;
    verticalCount: number;
    focusFirstByDefault: boolean;
    activatedByDefault: boolean;
    zoom: number;
    perspective: CameraPerspective;
    scrollable?: boolean;
};
export declare class ItemSlot<T = number> {
    itemSlots: ItemSlots<T>;
    row: number;
    col: number;
    scene: Scene;
    object: Object3D;
    private ownsObjectResources;
    light: DirectionalLight;
    camera: OrthographicCamera;
    element: HTMLDivElement;
    subscriptElement: HTMLDivElement;
    durabilityElement: HTMLDivElement;
    durabilityBarElement: HTMLDivElement;
    subscript: string;
    content: T;
    zoom: number;
    lightRotationOffset: number;
    offset: Vector3;
    private cameraPosition;
    private lightPosition;
    constructor(itemSlots: ItemSlots<T>, row: number, col: number);
    getObject: () => Object3D<import("three").Object3DEventMap>;
    setObject: (object: Object3D | HTMLImageElement | undefined) => void;
    disposeObject: () => void;
    getContent: () => T;
    setContent: (content: T) => void;
    getSubscript: () => string;
    setSubscript: (subscript: string) => void;
    setDurability: (pct: number | null) => void;
    triggerChange: () => void;
    setZoom: (zoom: number) => void;
    setPerspective: (perspective: CameraPerspective) => void;
    applyClass: (className: string) => void;
    removeClass: (className: string) => void;
    applySubscriptClass: (className: string) => void;
    removeSubscriptClass: (className: string) => void;
    applyStyles: (styles: Partial<CSSStyleDeclaration>) => void;
    applySubscriptStyles: (styles: Partial<CSSStyleDeclaration>) => void;
    private updateCamera;
}
export declare class ItemSlots<T = number> {
    options: ItemSlotsOptions;
    wrapper: HTMLDivElement;
    canvas: HTMLCanvasElement;
    /**
     * The page's renderer, which draws the slots into {@link canvas} through
     * its own canvas target ({@link attachRenderer}). Nothing draws until one
     * is attached.
     */
    renderer: Renderer | null;
    /** The slots' canvas as a target of the page's renderer. */
    private canvasTarget;
    /**
     * Every slot draws into this (linear, the canvas's drawing size), and one
     * pass presents it to the canvas: three converts a frame to the output
     * colour space in a pass of its own after each render to a canvas, which
     * per scissored slot would cost a pass each and redraw the others.
     */
    private slotsTarget;
    private present;
    private presentInput;
    focusedRow: number;
    focusedCol: number;
    activated: boolean;
    slotTotalWidth: number;
    slotTotalHeight: number;
    hoveredRow: number;
    hoveredCol: number;
    onSlotClick: (slot: ItemSlot<T>) => void;
    onSlotUpdate: (slot: ItemSlot<T>) => void;
    /**
     * Listen for the focused slot changing.
     *
     * @returns A function to unsubscribe. A listener owned by something with a
     * lifetime shorter than the hotbar's — a mounted UI component, say — must
     * call it, or every remount leaves another copy running.
     */
    onFocusChange: (callbackFunc: (prevSlot: ItemSlot<T>, nextSlot: ItemSlot<T>) => void) => () => void;
    triggerFocusChange: (prevSlot: ItemSlot<T>, nextSlot: ItemSlot<T>) => void;
    private slots;
    private focusChangeCallbacks;
    private animationFrame;
    private isRenderQueued;
    private visibilityObserver;
    /** Stops following the display's pixel ratio ({@link watchPixelRatio}). */
    private unwatchPixelRatio;
    /**
     * What the last {@link connect} returned, so {@link dispose} unbinds the
     * inputs and the canvas handlers even when the caller kept no handle.
     */
    private disconnectInputs;
    constructor(options?: Partial<ItemSlotsOptions>);
    activate: () => void;
    deactivate: () => void;
    dispose: () => void;
    setObject: (row: number, col: number, object: Object3D | HTMLImageElement | undefined) => void;
    setContent: (row: number, col: number, content: T) => void;
    setSubscript: (row: number, col: number, subscript: string) => void;
    setFocused: (row: number, col: number) => void;
    getObject: (row: number, col: number) => Object3D<import("three").Object3DEventMap>;
    getContent: (row: number, col: number) => T;
    getSubscript: (row: number, col: number) => string;
    getFocused: () => ItemSlot<T>;
    getRowColFromEvent: (event: MouseEvent) => {
        row: number;
        col: number;
    };
    getSlot: (row: number, col: number) => ItemSlot<T>;
    connect: (inputs: Inputs, namespace?: string) => () => void;
    /**
     * Draws the slots with `renderer` (the page's one renderer) into this
     * canvas from now on.
     */
    attachRenderer: (renderer: Renderer) => void;
    requestRender: () => void;
    render: () => void;
    /**
     * Builds this view's draw pipelines (the present pass, and the output
     * transform into its canvas) with one 1x1 draw, while it is still
     * hidden behind the loading screen. Built by the first draw instead, on
     * the click into play, they were a dropped frame there on a cold shader
     * cache. The next real draw sizes the canvas again.
     */
    warm: () => void;
    private slotsTargetFor;
    private makePresent;
    /**
     * Draws each slot's scene into its cell of `slots`, a target in drawing
     * pixels (`ratio` per CSS pixel); a render target's viewport runs from
     * its top-left corner.
     */
    private drawSlots;
    private drawSlotCells;
    get element(): HTMLDivElement;
    /**
     * Keeps the drawing buffer at the display's pixel ratio. The ratio is not
     * fixed for a page: dragging the window to another screen or zooming the
     * browser changes it, and a buffer left at the old one is scaled by the
     * browser, so icons drawn at 1x turn soft on a 2x screen. A resolution
     * media query only reports leaving the ratio it was made for, so each
     * change sets up the next one.
     */
    private watchPixelRatio;
    private generate;
}
//# sourceMappingURL=item-slots.d.ts.map