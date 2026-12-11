import { type BranchShape, type BranchSocket } from "../branch";
type WasmBlock = {
    id: number;
    name: string;
    rotatable: boolean;
    yRotatable: boolean;
    isEmpty: boolean;
    isFluid: boolean;
    isWaterloggable: boolean;
    isWaterloggingFluid: boolean;
    isOpaque: boolean;
    isSeeThrough: boolean;
    isTransparent: [boolean, boolean, boolean, boolean, boolean, boolean];
    transparentStandalone: boolean;
    standaloneFaceDepth: number;
    occludesFluid: boolean;
    /**
     * The light the block takes off what passes it: a see-through block that
     * dims it is a solid, which keeps its face on a plane it shares with a
     * pane (the mesher's `is_see_through_solid`).
     */
    lightAttenuation: number;
    isPlant: boolean;
    smoothLight: boolean;
    stackGroup: number;
    isAnimated: boolean;
    faces: {
        name: string;
        independent: boolean;
        isolated: boolean;
        textureGroup: string | null;
        dir: [number, number, number];
        corners: {
            pos: [number, number, number];
            uv: [number, number];
        }[];
        range: {
            startU: number;
            endU: number;
            startV: number;
            endV: number;
        };
        emissive: number;
        stageTintMask: number;
        pigmentMask: number;
        regionalTint: boolean;
    }[];
    aabbs: {
        minX: number;
        minY: number;
        minZ: number;
        maxX: number;
        maxY: number;
        maxZ: number;
    }[];
    dynamicPatterns: {
        parts: {
            rule: object;
            faces: {
                name: string;
                independent: boolean;
                isolated: boolean;
                textureGroup: string | null;
                dir: [number, number, number];
                corners: {
                    pos: [number, number, number];
                    uv: [number, number];
                }[];
                range: {
                    startU: number;
                    endU: number;
                    startV: number;
                    endV: number;
                };
                emissive: number;
                stageTintMask: number;
                pigmentMask: number;
                regionalTint: boolean;
            }[];
            aabbs: {
                minX: number;
                minY: number;
                minZ: number;
                maxX: number;
                maxY: number;
                maxZ: number;
            }[];
            isTransparent: [boolean, boolean, boolean, boolean, boolean, boolean];
            worldSpace: boolean;
        }[];
    }[] | null;
    connected: ConnectedFrame | null;
    branch: BranchShape | null;
    branchSockets: BranchSocket[];
    branchShell: boolean;
    stageFaces: {
        mask: number;
        faces: WasmBlock["faces"];
    } | null;
    tufts: {
        faces: WasmBlock["faces"];
        stageFaces: WasmBlock["faces"];
        jitter: number;
        tilt: number;
    } | null;
};
type ConnectedFrame = {
    key: number;
    frameTexels: number;
    cornerTexels: number;
    texelsPerBlock: number;
    clearInterior: boolean;
    interiorOneIn?: number;
    /** A clear texel the joined clear inside samples (`clear_texel`). */
    clearTexel?: [number, number] | null;
};
type WasmRegistry = {
    blocksById: [number, WasmBlock][];
};
type RawWasmFace = {
    name: string;
    independent: boolean;
    isolated: boolean;
    textureGroup?: string | null;
    dir: [number, number, number];
    corners: {
        pos: [number, number, number];
        uv: [number, number];
    }[];
    range?: {
        startU?: number;
        endU?: number;
        startV?: number;
        endV?: number;
    };
    emissive?: number;
    stageTintMask?: number;
    pigmentMask?: number;
    regionalTint?: boolean;
};
type RawWasmAabb = {
    minX: number;
    minY: number;
    minZ: number;
    maxX: number;
    maxY: number;
    maxZ: number;
};
type RawWasmDynamicPattern = {
    parts: {
        rule: object;
        faces: RawWasmFace[];
        aabbs: RawWasmAabb[];
        isTransparent?: [boolean, boolean, boolean, boolean, boolean, boolean];
        worldSpace?: boolean;
    }[];
};
type RawWasmBlock = {
    id: number;
    name: string;
    rotatable: boolean;
    yRotatable: boolean;
    isEmpty: boolean;
    isFluid: boolean;
    isWaterloggable?: boolean;
    isWaterloggingFluid?: boolean;
    isOpaque: boolean;
    isSeeThrough: boolean;
    isTransparent: [boolean, boolean, boolean, boolean, boolean, boolean];
    transparentStandalone: boolean;
    standaloneFaceDepth?: number;
    lightAttenuation?: number;
    occludesFluid?: boolean;
    isPlant?: boolean;
    smoothLight?: boolean;
    stackGroup?: number;
    isAnimated?: boolean;
    faces: RawWasmFace[];
    aabbs: RawWasmAabb[];
    dynamicPatterns?: RawWasmDynamicPattern[] | null;
    connected?: ConnectedFrame | null;
    branch?: BranchShape | null;
    branchSockets?: BranchSocket[];
    branchShell?: boolean;
    stageFaces?: {
        mask: number;
        faces: RawWasmFace[];
    } | null;
    tufts?: {
        faces: RawWasmFace[];
        stageFaces?: RawWasmFace[];
        jitter: number;
        tilt?: number;
    } | null;
};
export declare function convertRegistryToWasm(rawRegistry: {
    blocksById: [number, RawWasmBlock][];
    blocksByName: [string, RawWasmBlock][];
}): WasmRegistry;
export {};
//# sourceMappingURL=mesh-worker.d.ts.map