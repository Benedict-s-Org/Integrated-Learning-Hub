import { Camera, Mesh, Object3D, Vector3 } from "three/webgpu";
/**
 * How a translucent mesh decides when to re-sort:
 *
 * - `"single-plane"` — every face lies in one plane, so no camera ray can
 *   ever hit two faces; the mesh never needs sorting.
 * - `"plane-triggers"` — all faces are axis-aligned quads. A valid painter's
 *   order can only change when the camera crosses one of the mesh's distinct
 *   face planes, so re-sorts fire on plane crossings instead of distance
 *   moved (Sodium's trigger model).
 * - `"distance"` — geometry with non-axis-aligned faces falls back to the
 *   original re-sort-every-half-block behavior.
 */
export type TransparentSortClassification = "single-plane" | "plane-triggers" | "distance";
export interface TransparentMeshData {
    centroids: Float32Array;
    faceCount: number;
    originalIndices: Uint32Array;
    sortedIndices: Uint32Array;
    distances: Float32Array;
    faceOrder: Uint32Array;
    lastCameraPos: Vector3;
    sortKeys: Uint32Array;
    sortTemp: Uint32Array;
    classification: TransparentSortClassification;
    /** Sorted distinct face-plane offsets per axis (x, y, z). */
    planesByAxis: [number[], number[], number[]];
    /** Camera interval index per axis at the last sort; -2 = never sorted. */
    lastIntervals: [number, number, number];
}
/**
 * Cumulative main-thread cost of per-face translucency sorting across all
 * meshes since page load: how many sorts ran, their total/max milliseconds,
 * and the number of faces pushed through the radix sort. Difference two reads
 * for a window; a camera strafe re-sorts every mesh each time it crosses the
 * movement threshold, which is exactly the cost this exists to expose.
 */
export type TransparentSortStats = {
    count: number;
    totalMs: number;
    maxMs: number;
    faces: number;
};
export declare const transparentSortStats: TransparentSortStats;
export declare function prepareTransparentMesh(mesh: Mesh): TransparentMeshData | null;
export declare function setupTransparentSorting(object: Object3D): void;
export declare function sortTransparentMesh(mesh: Mesh, data: TransparentMeshData, camera: Camera): void;
//# sourceMappingURL=transparent-sorter.d.ts.map