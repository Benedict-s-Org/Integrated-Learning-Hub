import { Box3, Group } from "three/webgpu";
/**
 * World-space bounds of every live instance in an instanced-pool group,
 * folded from the translation column of each instance matrix. Freed slots
 * park a zero-scale matrix, so a basis column of exact zeros identifies them.
 *
 * Instance matrices are assumed to be world transforms (the pool group and
 * its meshes sitting at identity), which is how instanced creature pools are
 * built: per-instance placement lives entirely in the instance matrix.
 *
 * The result is what lets a shadow pass skip a pool wholesale: a pool with
 * no instance anywhere near a light contributes nothing but still costs a
 * full `renderer.render` per shadow face when drawn unconditionally — with
 * dozens of pools and up to eighteen faces a frame, that overhead was most
 * of the local-shadow bill.
 */
export declare function computePoolCasterBounds(pool: Group, out: Box3): Box3;
/**
 * Sphere-vs-box test with an inflation margin for the caster's body reach:
 * bounds fold instance origins, and a creature's silhouette extends past its
 * origin by up to its body radius.
 */
export declare function boundsIntersectSphere(bounds: Box3, x: number, y: number, z: number, radius: number, margin: number): boolean;
//# sourceMappingURL=dynamic-caster-bounds.d.ts.map