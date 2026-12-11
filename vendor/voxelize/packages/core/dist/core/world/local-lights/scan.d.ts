import { LightSourceRegistry } from "./registry";
import { BlockLightProfile, LocalLightDescriptor } from "./types";
/**
 * The slice of a block face the anchor derivation needs: authored corner
 * geometry plus the server-declared emissive strength.
 */
export interface EmitterBlockFace {
    corners: {
        pos: [number, number, number];
    }[];
    emissive?: number;
}
/**
 * The slice of a client block definition the scanner needs. Structural on
 * purpose: tests feed it plain objects, the world feeds it its registry.
 */
export interface EmitterBlock {
    id: number;
    isLight: boolean;
    redLightLevel: number;
    greenLightLevel: number;
    blueLightLevel: number;
    /**
     * Authored face geometry. When present and the block declares emissive
     * faces, the default emitter anchor is derived from the hot faces instead
     * of the voxel center — a torch emits from its flame, not its stick.
     */
    faces?: EmitterBlockFace[];
}
interface ResolvedProfile {
    /** Prebuilt and shared by every emitter of this block; `add()` copies. */
    descriptor: LocalLightDescriptor;
    offset: [number, number, number];
    isAggregated: boolean;
    aggregateThreshold: number;
    maxProxiesPerSection: number;
}
/**
 * Per-block-id lookup the scan hot loop runs against: a byte LUT for the
 * "is this an emitter" test and a resolved profile for everything after.
 * Rebuilt only when the block registry or a declared profile changes.
 */
export declare class BlockProfileTable {
    readonly isLightById: Uint8Array;
    /**
     * Which build of the table this is. A section scanned under an older
     * version must treat every registered emitter as stale even when its
     * voxel signature is unchanged — the profile *behind* the signature
     * changed, and the registered descriptor is a copy of the old one. This
     * is what makes `setBlockProfile` timing-independent: declared before,
     * during, or after chunk streaming, live emitters converge on the
     * declared profile through the ordinary rescan queue.
     */
    readonly version: number;
    private readonly profiles;
    constructor(blocks: Iterable<EmitterBlock>, declared: Map<number, BlockLightProfile>, maxLightLevel: number);
    profileFor(id: number): ResolvedProfile | undefined;
}
/**
 * Where inside its voxel a block emits from, when the game declares no
 * explicit offset: the emissive-strength-weighted centroid of its authored
 * hot faces. A torch whose stick is plain wood and whose tip face carries
 * `face_emissive` anchors its light — analytic falloff, shadow projection,
 * mount tests, and source bounds alike — at the tip, not the block center.
 * Falls back to the voxel center when nothing is declared emissive.
 */
export declare function deriveEmissiveAnchor(faces: EmitterBlockFace[] | undefined): [number, number, number] | null;
/**
 * Everything the tracker needs to read voxels out of a loaded chunk. Matches
 * the world's `RawChunk` without importing it, so tests can fake one.
 */
export interface ScannableChunk {
    min: [number, number, number];
    voxels: {
        data: Uint32Array | number[];
    };
}
/**
 * Owns the static (block-anchored) side of the light registry: which
 * emitters exist per chunk section, individually or aggregated into proxy
 * records for dense fields like lava. Rescans are whole-section and diff
 * against what is registered, so an untouched emitter keeps its handle —
 * and with it its selection hysteresis — across neighboring edits.
 */
export declare class SectionTracker {
    private readonly registry;
    private readonly chunkSize;
    private readonly maxHeight;
    private readonly sectionHeight;
    private readonly sections;
    /** Scratch for one section scan; sections are scanned one at a time. */
    private readonly scanKeys;
    private readonly scanIds;
    private readonly desiredSingles;
    private readonly staleKeys;
    private readonly groupKeys;
    private readonly scanSignatures;
    private readonly rotatedOffset;
    /** A rescanned section's previous proxies, until matched or released. */
    private readonly reusableProxies;
    constructor(registry: LightSourceRegistry, chunkSize: number, maxHeight: number, subChunks: number);
    get trackedSectionCount(): number;
    sectionKey(cx: number, cz: number, sectionY: number): string;
    trackedSections(): IterableIterator<string>;
    /**
     * Scan one section of a loaded chunk and reconcile the registry with what
     * is actually there. Safe to call for load, edit, and re-load alike.
     */
    rescanSection(key: string, chunk: ScannableChunk, sectionY: number, table: BlockProfileTable): void;
    releaseSection(key: string): void;
    releaseAll(): void;
    private buildProxies;
    /** A still-registered proxy with exactly these parameters, claimed. */
    private takeReusableProxy;
}
export {};
//# sourceMappingURL=scan.d.ts.map