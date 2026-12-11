export declare const DEFAULT_BLOCK_MAX_STACK = 64;
export type SlotContent = {
    type: "empty";
} | {
    type: "block";
    id: number;
    count: number;
} | {
    type: "item";
    id: number;
    count: number;
    data?: Record<string, unknown>;
};
export declare const emptySlot: () => SlotContent;
export declare const blockSlot: (id: number, count: number) => SlotContent;
export declare const itemSlot: (id: number, count: number, data?: Record<string, unknown>) => SlotContent;
export declare const itemSlotWithDurability: (id: number, count: number, durability: number) => SlotContent;
export declare function getSlotData<T>(slot: SlotContent, key: string): T | undefined;
export declare function setSlotData<T>(slot: SlotContent, key: string, value: T): SlotContent;
export declare function hasSlotData(slot: SlotContent, key: string): boolean;
export declare function getSlotDurability(slot: SlotContent): number | undefined;
/**
 * The part of a slot's data other players may see: only `keys`, and only
 * those it has, or `null` when there is nothing to show. A held object's id
 * says what it is; this says which one (a colour, a variant, a size).
 * Mirrors the server's `SlotContent::peer_data`.
 */
export declare const peerSlotData: (slot: SlotContent, keys: readonly string[]) => Record<string, unknown> | null;
/** Whether two peer data objects show the same thing (key order aside). */
export declare const isSamePeerSlotData: (a: Record<string, unknown> | null | undefined, b: Record<string, unknown> | null | undefined) => boolean;
export declare const encodeHeldObject: (slot: SlotContent) => number;
export declare const decodeHeldObject: (raw: number) => SlotContent;
//# sourceMappingURL=slot.d.ts.map