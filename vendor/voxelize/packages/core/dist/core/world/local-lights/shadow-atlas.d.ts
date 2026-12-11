import { type CoordinateSystem, DepthTexture, Matrix4, PerspectiveCamera, RenderTarget } from "three/webgpu";
/**
 * Cube-face bases for local point-light shadows, index-matched between this
 * table (which builds the render cameras) and the reconstruction in
 * `shader.ts` (which turns a fragment position back into a face UV + depth).
 * The basis is right-handed for a camera looking down `forward`
 * (`right × up = -forward`); change neither side alone.
 *
 * Faces: 0 +X, 1 -X, 2 +Y, 3 -Y, 4 +Z, 5 -Z.
 */
export declare const SHADOW_FACE_FORWARD: readonly [number, number, number][];
export declare const SHADOW_FACE_UP: readonly [number, number, number][];
export declare const SHADOW_FACE_RIGHT: readonly [number, number, number][];
/**
 * Half-FOV tangent of a point-light cube face. Exactly 90° would put shared
 * cube edges precisely on the map border, where PCF taps clamp; the 4 %
 * guard band renders a sliver past the edge so filtered lookups near a face
 * boundary still land on real depth. The sampling reconstruction uses the
 * same constant, so render and lookup always agree.
 */
export declare const POINT_FACE_GUARD_TAN_HALF = 1.04;
/** The same guard applied to a spot cone's authored outer angle. */
export declare const SPOT_GUARD_SCALE = 1.05;
/**
 * Cells (atlas sub-squares) per shadow slot: 6 cube faces of the cached
 * static world plus 6 for the per-frame dynamic-caster overlay. A fixed
 * region per slot removes the atlas allocator entirely — no fragmentation,
 * no compaction, no eviction bookkeeping beyond the slot itself.
 */
export declare const CELLS_PER_SHADOW_SLOT = 12;
export declare const DYNAMIC_CELL_OFFSET = 6;
/**
 * Compute the perspective projection for a shadow face camera: aspect 1,
 * `tanHalf` the half-FOV tangent (guard included), in the clip convention
 * the renderer draws it with (`renderer.coordinateSystem`). A WebGL-style
 * projection drawn by WebGPU stores clip depth -1..1 as if it ran 0..1:
 * every occluder read back nearer than it stood, and walls round a torch
 * shaded themselves.
 */
export declare function makeShadowFaceProjection(out: Matrix4, tanHalf: number, near: number, far: number, coordinateSystem?: CoordinateSystem): Matrix4;
/**
 * Orient `camera` for a point-light cube face using the shared basis table.
 * The camera's matrices are written directly (no lookAt) so the orientation
 * is bit-identical to what the shader reconstruction assumes.
 *
 * Named-args view: hot callers keep a scratch object and mutate it in place.
 */
export declare function orientPointFaceCamera(camera: PerspectiveCamera, view: {
    light: [number, number, number];
    face: number;
    tanHalf: number;
    near: number;
    far: number;
}): void;
/**
 * Derive the spot-light shadow basis from its direction, with the same
 * deterministic up-reference rule the shader uses: world +Y unless the axis
 * is near-vertical, then world +Z.
 *
 * Named-args view: hot callers keep a scratch object and mutate it in place.
 */
export declare function orientSpotCamera(camera: PerspectiveCamera, view: {
    light: [number, number, number];
    direction: [number, number, number];
    tanHalf: number;
    near: number;
    far: number;
}): void;
/**
 * CPU mirror of the shader's face selection and UV/depth reconstruction,
 * kept next to the camera builders so a unit test can assert that a world
 * point projected through the *camera* lands on the same face UV and linear
 * depth this function (and therefore the shader, shading/local-lights.ts) computes.
 *
 * Returns `null` when the point projects outside the face's guarded frustum.
 */
export declare function projectPointLightFragment(lightX: number, lightY: number, lightZ: number, worldX: number, worldY: number, worldZ: number, tanHalf: number): {
    face: number;
    u: number;
    v: number;
    w: number;
} | null;
/**
 * Linear view depth stored at a face texel, back from hardware depth 0..1:
 * the same for either clip convention once the projection was built for
 * the renderer (`perspectiveDepthToViewZ`, the shader's).
 */
export declare function linearizeShadowDepth(depth01: number, near: number, far: number): number;
/**
 * The single shared depth atlas every shadowed local light renders into and
 * every chunk material samples from. Fixed geometry: `maxSlots` shadow slots
 * of {@link CELLS_PER_SHADOW_SLOT} square cells each, laid out row-major in
 * cell units. Allocated lazily on the first shadowed light, so worlds that
 * never grant a shadow never pay its memory.
 */
export declare class LocalShadowAtlas {
    private renderTarget;
    private atlasSize;
    private slotSize;
    constructor(atlasSize: number, slotSize: number);
    get size(): number;
    get cellSize(): number;
    get cellsPerRow(): number;
    get capacityCells(): number;
    /** Slots the current geometry can hold (each slot is 12 cells). */
    get capacitySlots(): number;
    get isAllocated(): boolean;
    get depthTexture(): DepthTexture | null;
    /** Bytes of GPU memory the atlas holds once allocated (color + depth). */
    get estimatedBytes(): number;
    /**
     * A 1×1 target in the atlas's formats, for building the pipelines its
     * passes draw with before the atlas itself exists (a pipeline is keyed by
     * formats, never by size). The caller disposes it.
     */
    makeFormatTwin(): RenderTarget;
    ensureAllocated(): RenderTarget;
    /**
     * Cell index for a slot's face. Static faces occupy the first six cells of
     * the slot's region, the dynamic overlay the next six.
     */
    cellIndex(slot: number, face: number, isDynamic: boolean): number;
    /** Pixel-space viewport `[x, y, size]` of a cell. */
    cellViewport(cell: number, out: [number, number, number]): void;
    /**
     * Resize for a quality-tier change. GPU memory is dropped immediately and
     * reallocated lazily; the caller invalidates every slot.
     */
    resize(atlasSize: number, slotSize: number): void;
    dispose(): void;
}
//# sourceMappingURL=shadow-atlas.d.ts.map