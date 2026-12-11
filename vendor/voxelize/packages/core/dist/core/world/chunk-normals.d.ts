/**
 * Per-vertex normals for indexed chunk geometry: each vertex takes the last
 * of its triangles' flat normals where they agree, as every face of a voxel
 * (a flat quad) gives, bit for bit as before (signed zeros too); where they
 * disagree (a quad bent along its diagonal: a water surface sloping to one
 * corner), their sum over its length. A vertex used to keep the last
 * triangle's normal there as well, so the two halves of a bent quad shaded
 * differently and a fall's sloped corners drew lighter triangles. The mesher's packing (`pack.rs`, `vertex_normals`) is
 * its twin, to the bit. Chunk quads never share vertices across faces.
 * Dependency-free so a worker can import it alone.
 */
export declare function computeNormalsFromBuffers(positions: ArrayLike<number>, indices: ArrayLike<number>): Float32Array;
//# sourceMappingURL=chunk-normals.d.ts.map