import type { World } from "../index";
import { ImageComp, ItemDef } from "./item";
import { ItemRenderer, ItemRendererFactory } from "./renderer";
import { SlotContent } from "./slot";
export type ImageResolver = (name: string) => string;
export declare class ItemRegistry {
    private itemsById;
    private itemsByName;
    private rendererFactories;
    private renderers;
    private world;
    private imageResolver;
    setWorld(world: World): void;
    setImageResolver(resolver: ImageResolver): void;
    resolveImage(name: string): string;
    getResolvedImageComp(itemDef: ItemDef): ImageComp | undefined;
    initialize(items: ItemDef[]): void;
    setRenderer(name: string, factory: ItemRendererFactory): void;
    getRenderer(itemId: number): ItemRenderer | null;
    waitForRenderers(): Promise<void>;
    getById(id: number): ItemDef | undefined;
    getByName(name: string): ItemDef | undefined;
    getAll(): ItemDef[];
    getMaxStack(slot: SlotContent): number;
    getMaxDurability(itemId: number): number | undefined;
    canStack(a: SlotContent, b: SlotContent): boolean;
    slotsEqual(a: SlotContent, b: SlotContent): boolean;
    disposeRenderers(): void;
}
//# sourceMappingURL=registry.d.ts.map