import type { Material, Node, Object3D } from "three/webgpu";
/** Marks a per-object callback (or a uniform it updates) as reading only
 *  `material[property]` of the material drawn: the draw's own material,
 *  which a chunk mesh's material is in the passes that refresh narrowly. */
export declare function markMaterialPropertyRead(node: object, property: string): void;
type AnyNode = Node & {
    updateType?: string;
    updateBeforeType?: string;
    updateAfterType?: string;
    isMaterialReferenceNode?: boolean;
    isUniformGroup?: boolean;
    isEventNode?: boolean;
    readsMaterialProperty?: string;
    scope?: string;
    material?: Material | null;
    node?: AnyNode | null;
    properties?: string[];
    getValueFromReference?: (object: object) => unknown;
};
type Binding = {
    isNodeUniformsGroup?: boolean;
    isNodeUniformBuffer?: boolean;
    isStorageBuffer?: boolean;
    isSampledTexture?: boolean;
    isSampler?: boolean;
    groupNode?: {
        shared?: boolean;
    };
    uniforms?: {
        nodeUniform?: {
            node?: AnyNode;
        };
    }[];
    texture?: {
        id: number;
        version: number;
    } | null;
    textureNode?: {
        value: {
            id: number;
            version: number;
        } | null;
    };
};
type RenderObject = {
    object: Object3D;
    material: Material;
    geometry: {
        id: number;
        index: {
            version: number;
        } | null;
    };
    getNodeBuilderState(): {
        updateNodes: AnyNode[];
        updateBeforeNodes: AnyNode[];
        updateAfterNodes: AnyNode[];
    };
    getBindings(): {
        bindings: Binding[];
    }[];
    getAttributes(): {
        version?: number;
        data?: {
            version: number;
        };
        isInterleavedBufferAttribute?: boolean;
    }[];
};
type Observer = {
    needsRefresh(renderObject: unknown, nodeFrame: unknown): number;
    firstInitialization(renderObject: unknown): boolean;
    hasDynamicInstancing(object: unknown): boolean;
    needsVelocity(renderer: unknown): boolean;
    getOutputTarget(renderer: unknown): unknown;
    getRenderObjectData(renderObject: unknown): {
        attributesDisposeVersion: number;
    };
    hasDisposedAttributes(renderObject: unknown, data: unknown): boolean;
    hasAnimation: boolean;
    renderId: number;
};
/** What one graph's per-object inputs are, once checked. */
type GraphInputs = {
    references: AnyNode[];
    /** Material properties read by marked per-object callbacks. */
    properties: string[];
};
/**
 * The graph's per-object inputs, or null when one of them is not
 * recognised (the graph keeps three's full refresh).
 */
export declare function graphInputsOf(renderObject: RenderObject): GraphInputs | null;
/**
 * Gives `observer` (three's observer for one graph) the narrower refresh:
 * full when an input of the render object changed, else three's static
 * draw refresh. Graphs it cannot check keep three's own.
 */
export declare function narrowRefresh(observer: Observer): Observer;
export {};
//# sourceMappingURL=draw-refresh.d.ts.map