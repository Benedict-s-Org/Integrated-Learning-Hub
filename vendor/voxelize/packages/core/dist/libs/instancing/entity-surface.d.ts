import { InstancedSkinnedMaterialOptions } from "./instanced-skinned-material";
export type EntitySurfaceOptions = Pick<InstancedSkinnedMaterialOptions, "useFaceUV" | "useVertexColor" | "atlasGridCols" | "atlasGridRows" | "partCount" | "emissiveFace">;
type EmissiveFace = NonNullable<InstancedSkinnedMaterialOptions["emissiveFace"]>;
export declare const ENTITY_ATLAS_COLS = 6;
export declare function atlasSurface(partCount: number, emissiveFace?: EmissiveFace): EntitySurfaceOptions;
export declare function vertexColorSurface(partCount: number): EntitySurfaceOptions;
export declare function blockAtlasSurface(partCount: number): EntitySurfaceOptions;
export {};
//# sourceMappingURL=entity-surface.d.ts.map