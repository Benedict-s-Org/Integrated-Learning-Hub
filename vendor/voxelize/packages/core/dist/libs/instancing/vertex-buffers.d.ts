import { type BufferGeometry, InterleavedBufferAttribute } from "three/webgpu";
/**
 * WebGPU binds at most 8 vertex buffers to a pipeline (and three adds one
 * for an instanced mesh's matrices), and every separate attribute is a
 * buffer. A creature's geometry carries eight per-vertex attributes and four
 * per-instance ones: as separate buffers it cannot be drawn at all.
 *
 * This interleaves a geometry's float attributes into one buffer per rate:
 * the per-vertex ones into one, the per-instance ones into another, each a
 * Float32 array with the attributes side by side. The attributes keep their
 * names and API (`setX`, `needsUpdate` reach the shared buffer), so code
 * that holds them by name keeps working; code holding the old attribute
 * objects must take the returned ones. Integer and normalized attributes
 * become plain floats, which the shaders read them as anyway. Runs once,
 * where a geometry is built, never per frame.
 */
export declare function packVertexBuffers(geometry: BufferGeometry): Map<string, InterleavedBufferAttribute>;
//# sourceMappingURL=vertex-buffers.d.ts.map