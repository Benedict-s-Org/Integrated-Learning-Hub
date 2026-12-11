import { Object3D } from "three/webgpu";
import type { World } from "../index";
import { ItemDef } from "./item";
export type ItemRendererFactory = (itemDef: ItemDef, world: World) => ItemRenderer;
export declare abstract class ItemRenderer {
    protected itemDef: ItemDef;
    protected world: World;
    constructor(itemDef: ItemDef, world: World);
    get id(): number;
    get name(): string;
    abstract getHeldMesh(useAlt?: boolean): Object3D | null;
    abstract getInventoryImage(useAlt?: boolean): HTMLImageElement | null;
    abstract getDropMesh(): Object3D | null;
    update?(): void;
    onEquip?(): void;
    onUnequip?(): void;
    dispose?(): void;
}
export interface ImageItemMeshData {
    positions: Float32Array;
    colors: Float32Array;
    indices: Uint32Array;
    pixelSize: number;
    scaleFactor: number;
    aspectRatio: number;
}
export declare class ImageItemRenderer extends ItemRenderer {
    private image;
    private altImage;
    private meshData;
    private altMeshData;
    private loadPromise;
    constructor(itemDef: ItemDef, world: World);
    private load;
    waitForLoad(): Promise<void>;
    isLoaded(): boolean;
    getHeldMesh(useAlt?: boolean): Object3D | null;
    getInventoryImage(useAlt?: boolean): HTMLImageElement | null;
    getDropMesh(): Object3D | null;
    dispose(): void;
}
//# sourceMappingURL=renderer.d.ts.map