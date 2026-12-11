import { type EntityShadowBodyInputs, type EntityShadowUniforms } from "../entity-shadow-uniforms";
import type { FloatNode, Mat4Node, Vec3Node, Vec4Node } from "./types";
/**
 * The sun's shadow on an entity (a character's parts, a creature, the
 * first-person arm), from the near cascade: PCSS (a blocker search, then a
 * rotated Poisson filter as wide as the penumbra), faded out past the
 * second split and floored at 0.6, so bodies keep their form in shade.
 * `u` is the world's lighting (`sharedEntityShadowUniforms`), `body` the
 * body's own inputs: where its shadow-map position is offset from its
 * world one, its bounds and whether it shades itself.
 */
export declare function entityShadow(u: EntityShadowUniforms, body?: EntityShadowBodyInputs): {
    at: (normal: Vec3Node, worldPosition: Vec3Node) => Vec3Node;
    within: (normal: Vec3Node, worldPosition: Vec3Node, bounds?: Vec4Node) => Vec3Node;
    shadowNormal: (worldNormal: Vec3Node) => Vec3Node;
    shadowPosition: (worldPosition: Vec3Node) => Vec4Node;
};
export type EntityShadowShading = ReturnType<typeof entityShadow>;
/**
 * A body part's colour under the sun's shadow: `base` (by default the
 * material's colour times its map, three's own colour node) times the
 * entity shadow at the fragment, from the geometry's own normal carried to
 * the world. For a basic material's `colorNode`, so the world's fog lands
 * over the shadowed colour. `"within"` caps the slope bias at the body's
 * own bounds; `"at"` is the plain slope bias.
 */
export declare function shadowedBodyColor(u: EntityShadowUniforms, options?: {
    base?: Vec4Node;
    bias?: "at" | "within";
    body?: EntityShadowBodyInputs;
}): Vec4Node;
/**
 * The colour node of a body part drawn with a basic material: its colour
 * and map under the world's sun, bounded by the body it belongs to (the
 * material's `setShadowBody`). One node, so every such part of every body
 * shares one graph.
 */
export declare function shadowedBodyColorNode(): Vec4Node;
/**
 * A body's bounding sphere (`sphere`: centre and radius in its own space)
 * carried to the world by `toWorld`, the radius scaled by the matrix's
 * largest axis and widened by `margin`: the bounds `within` caps the
 * self-shadow bias at. A radius of 0 (no bounds yet) stays 0.
 */
export declare function shadowBoundsToWorld(toWorld: Mat4Node, sphere: Vec4Node, margin?: FloatNode | number): Vec4Node;
//# sourceMappingURL=entity-shadow.d.ts.map