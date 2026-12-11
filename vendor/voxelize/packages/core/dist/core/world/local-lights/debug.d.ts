import { InstancedMesh } from "three/webgpu";
import { LightClusterGrid } from "./clustering";
import { LightSourceRegistry } from "./registry";
/**
 * Wireframe range spheres for every clustered light: warm for static block
 * emitters, cyan for dynamic sources. One instanced draw call; buffers are
 * allocated once at the clustered-set ceiling.
 */
export declare class LocalLightsDebugOverlay {
    readonly object: InstancedMesh;
    private readonly registry;
    private readonly grid;
    private readonly matrix;
    private readonly geometry;
    private readonly material;
    constructor(registry: LightSourceRegistry, grid: LightClusterGrid);
    update(): void;
    dispose(): void;
}
//# sourceMappingURL=debug.d.ts.map