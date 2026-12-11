import type { Mesh } from "three/webgpu";
/**
 * Draws one section mesh partway through its own fog colour (`reveal`, 0
 * pure fog tint to 1 drawn as itself), the terrain fade-in.
 *
 * A section mesh shares its material with every other section of its
 * bucket, so its reveal cannot live on the material. It is set per draw
 * instead: `onBeforeRender` writes the material's `chunkReveal` (read per
 * object through `materialValue`), and `onAfterRender` puts 1 back on the
 * very material it wrote, so the next mesh drawn with it (every other
 * section of the bucket) draws unrevealed. Existing hooks (transparent
 * sorting, water refraction capture) are chained, not replaced, and
 * restored at 1.
 *
 * The material to put back is the one `onBeforeRender` wrote, not the one
 * `onAfterRender` is handed: in a pass with `scene.overrideMaterial` (the
 * shadow cascades, the water's depth passes) three hands the mesh's own
 * material to `onBeforeRender` and the override to `onAfterRender`. Reset
 * by the material it was handed, the shared material kept the fading
 * section's value after the pass, and every section of the bucket drew
 * with it: a whole block's tops in its fog colour, sky-tinted with their
 * texture gone (the value of the fade's first frame, 0, left on it once
 * the fade ended), or a little paler (a later frame's value).
 */
export declare function applyMeshReveal(mesh: Mesh, reveal: number): void;
//# sourceMappingURL=mesh-reveal.d.ts.map