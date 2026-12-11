import { type Color, type Matrix3, type Matrix4, type Texture, type UniformNode, type Vector2, type Vector3, type Vector4 } from "three/webgpu";
import { uniformArray as objectUniformArray } from "three/tsl";
/**
 * The world's shading inputs that every chunk material (and the far layer,
 * entities, effects) reads alike: fog, sky, sun, shadows, water, wind,
 * clock. One shared group, so they live in one uniform buffer per render
 * context, written once a render instead of once a draw. A shared group's
 * buffer is uploaded only when its version moves, so it updates per render
 * (as three's own `renderGroup`): without one it would hold its first
 * values for good.
 */
export declare const worldShadingGroup: import("three/webgpu").UniformGroupNode;
/**
 * The TSL type a uniform of value `T` takes in shading code. A `Color`
 * uniform is built as `color` and generates as a vec3; typing it as one
 * lets colours mix with the vectors they are lit by.
 */
export type UniformTypeOf<T> = T extends Color ? "vec3" : T extends Matrix4 ? "mat4" : T extends Matrix3 ? "mat3" : T extends Vector4 ? "vec4" : T extends Vector3 ? "vec3" : T extends Vector2 ? "vec2" : T extends number ? "float" : never;
/** Number literals widen: a uniform made from `100` holds any number. */
type Widen<T> = T extends number ? number : T;
export type ValueUniform<T> = UniformNode<UniformTypeOf<T>, Widen<T>>;
/** A uniform owned by one material or object (per-draw group). */
export declare function ownUniform<T extends number | Vector2 | Vector3 | Vector4 | Color | Matrix3 | Matrix4>(value: T, type?: "int" | "uint"): ValueUniform<T>;
/**
 * A uniform that holds for one render pass, in three's shared `render`
 * group (beside the camera's): one buffer for every draw, uploaded once a
 * render. A value changed mid-render must move the group on
 * (`renderGroup.needsUpdate = true`) to reach the draws after it.
 */
export declare function passUniform<T extends number | Vector2 | Vector3 | Vector4 | Color | Matrix3 | Matrix4>(value: T, type?: "int" | "uint"): ValueUniform<T>;
/**
 * A world-wide uniform. The node is the value's home: `node.value` is what
 * the CPU writes, exactly as the `{ value }` records it replaces.
 */
export declare function worldUniform<T extends number | Vector2 | Vector3 | Vector4 | Color | Matrix3 | Matrix4>(value: T, type?: "int" | "uint"): ValueUniform<T>;
/**
 * A uniform array of world-wide data (light cones, the clustered lights'
 * air members, the biome and pigment tables, the sway table), in the
 * world's group: written once a render. In TSL's default group, the
 * object's, three writes the whole array again for every draw that reads
 * it, unchanged or not: ~600 writes a frame over a large world's chunk
 * draws.
 * Its values must hold still within a render, as every world uniform's do.
 */
export declare const uniformArray: typeof objectUniformArray;
/** What kind of texture a slot will hold, which fixes its binding type. */
export type TextureSlotKind = "color" | "depth" | "float" | "uint";
/**
 * A 1x1 stand-in of the right kind for a texture that comes later, shared
 * by every caller of a kind (a material's map before its atlas). A binding's
 * type is fixed when its shader is built, so a depth input has to start
 * with a depth texture, an integer input with an integer one. A texture
 * slot never holds this one: it has its own ({@link slotStandIn}).
 */
export declare function placeholderTexture(kind: TextureSlotKind): Texture;
/**
 * The texture `slot` (a {@link textureSlot}) holds while it has none of its
 * own: its own 1x1 stand-in of its kind, never another slot's. Point a slot
 * whose texture went away back at this, not at {@link placeholderTexture}.
 */
export declare function slotStandIn(slot: object): Texture;
/**
 * A texture input whose texture can be swapped at runtime (`node.value =
 * texture`), starting from `initial` or the slot's own stand-in of `kind`
 * ({@link slotStandIn}).
 *
 * No two slots ever hold one stand-in. three's WGSL builder works out a
 * texture's size once per shader and texture object
 * (`WGSLNodeBuilder.generateTextureDimension` caches the
 * `textureDimensions(...)` it emits by the texture, not the binding), and a
 * slot read without filtering (a nearest-filtered or integer texture) is
 * loaded at its uv times that size. Two slots holding one shared
 * placeholder when a program built therefore loaded the second with the
 * first's size for good: clear ice read its glass layer (screen-sized) with
 * the translucent shadow atlas's size (1x1 wherever the coloured sun layer
 * is off), so every pixel loaded texel (0, 0), found no thickness and drew
 * the ice with no tint.
 */
export declare function textureSlot(kind: TextureSlotKind, initial?: Texture | null): import("three/webgpu").TextureNode<"vec4">;
/**
 * A texture the drawn material holds in `property`, of `kind`: built from
 * the building material's texture and re-pointed before each draw at the
 * drawn one's. Call it while the graph builds (inside a setup method).
 */
export declare function materialTexture(kind: TextureSlotKind, material: object, property: string): import("three/webgpu").TextureNode<"vec4">;
/**
 * The node a material whose inputs are plain values holds. three re-uploads
 * a node material's bindings each draw only while the material holds a node
 * of its own (`NodeMaterialObserver.containsNode`), and otherwise only when
 * one of three's own material properties changes; every material of a
 * family shares this one, so it keeps their one graph.
 */
export declare const perDrawInputs: import("three/webgpu").ConstNode<"float", number>;
export {};
//# sourceMappingURL=uniforms.d.ts.map