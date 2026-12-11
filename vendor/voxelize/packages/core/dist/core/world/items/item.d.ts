export interface ItemDef {
    id: number;
    name: string;
    components: Record<string, unknown>;
}
export declare function getItemComponent<T>(item: ItemDef | undefined, key: string): T | undefined;
export declare function hasItemComponent(item: ItemDef | undefined, key: string): boolean;
export interface ImageComp {
    src: string;
    altSrc?: string;
}
export declare function getImageComp(item: ItemDef | undefined): ImageComp | undefined;
//# sourceMappingURL=item.d.ts.map