import type { Material } from "three/webgpu";
import { Color, Matrix4, Vector3, Vector4 } from "three/webgpu";
import { ShaderLightingUniforms } from "./chunk-renderer";
import { type FloatNode, type Mat4Node, type Vec3Node, type Vec4Node } from "./shading/types";
import { ownUniform } from "./shading/uniforms";
export type { ShaderLightingUniforms };
/**
 * The world's lighting as an entity's shadow reads it: the sun, the
 * cascades and their maps. What belongs to one body (its bounds, where it
 * is drawn from) is its {@link EntityShadowBody}.
 */
export type EntityShadowUniforms = ReturnType<typeof createEntityShadowUniforms>;
/**
 * A lighting block. `make` places its values: the world's shared block is
 * written every frame as the sun moves, so it lives in the world group (one
 * buffer, uploaded once a render); in each material's own group, every
 * creature draw rewrote its buffer for the sun alone (~80 writes a frame in a
 * crowd of 500). A never-written block (the studio's) keeps the default.
 */
export declare function createEntityShadowUniforms(make?: typeof ownUniform): {
    uShadowMap0: import("three/webgpu").TextureNode<"vec4">;
    uShadowMap1: import("three/webgpu").TextureNode<"vec4">;
    uShadowMap2: import("three/webgpu").TextureNode<"vec4">;
    uShadowMatrix0: import("./shading").ValueUniform<Matrix4>;
    uShadowMatrix1: import("./shading").ValueUniform<Matrix4>;
    uShadowMatrix2: import("./shading").ValueUniform<Matrix4>;
    uCascadeSplit0: import("./shading").ValueUniform<16>;
    uCascadeSplit1: import("./shading").ValueUniform<48>;
    uCascadeSplit2: import("./shading").ValueUniform<128>;
    uShadowBias: import("./shading").ValueUniform<0.0005>;
    uShadowNormalBias: import("./shading").ValueUniform<0.01>;
    uShadowStrength: import("./shading").ValueUniform<1>;
    uSunlightIntensity: import("./shading").ValueUniform<1>;
    uSunDirection: import("./shading").ValueUniform<Vector3>;
    uSunColor: import("./shading").ValueUniform<Color>;
    uShadowDepthPerBlock: import("./shading").ValueUniform<0>;
    /**
     * The sun's translucent layer (`renderEffects.translucentShadows`): the
     * near cascades side by side, rgb the light the see-through casters
     * let through and a their depth. A body in a stained window's pool
     * takes its colour where the sun reaches it. Strength 0 while off.
     */
    uTranslucentAtlas: import("three/webgpu").TextureNode<"vec4">;
    uTranslucentLayers: import("./shading").ValueUniform<1>;
    uTranslucentStrength: import("./shading").ValueUniform<0>;
};
/**
 * The one copy of the world's lighting every in-world entity material
 * reads (creatures, characters, the arm, drops, accessories): the World
 * writes it each frame (`updateShaderLighting`, then the cascade matrices
 * again once the maps are drawn), so no owner copies it, and one graph
 * serves every material that reads it.
 */
export declare const sharedEntityShadowUniforms: EntityShadowUniforms;
export declare function updateEntityShadowUniforms(target: EntityShadowUniforms, source: ShaderLightingUniforms): void;
/**
 * What one body's shadow reads besides the world's lighting. Every
 * material of the body holds the same record (`setShadowBody`), so one write
 * reaches all its parts, and the parts of every body share one graph.
 */
export type EntityShadowBody = {
    /**
     * The body's bounding sphere in world space (centre, radius): the slope
     * bias that keeps a sun-averted face out of its own body's shadow never
     * reaches past it. Radius 0: no bounds.
     */
    selfBounds: Vector4;
    /** Shadow-map depth an occluder must lie past to shade (0: any). */
    minOccluderDepth: number;
    /** 1: nothing inside `selfBounds` shades any face (a placed viewmodel). */
    ignoresSelf: number;
    /** From where the body is drawn to where it is shaded, plus `worldOffset`. */
    worldMatrix: Matrix4;
    worldOffset: Vector3;
};
export declare function createEntityShadowBody(selfBounds?: Vector4): EntityShadowBody;
/** A body's inputs as a shader reads them. */
export type EntityShadowBodyInputs = {
    selfBounds: Vec4Node;
    minOccluderDepth: FloatNode;
    ignoresSelf: FloatNode;
    worldMatrix: Mat4Node;
    worldOffset: Vec3Node;
};
/**
 * A body shaded where it is drawn, with no bounds of its own (or bounds a
 * shader passes in itself, as an instanced creature does).
 */
export declare function unplacedShadowBody(): EntityShadowBodyInputs;
/**
 * The body of whichever material is drawn: its `userData.shadowBody`
 * ({@link setShadowBody}), read before each draw.
 */
export declare function materialShadowBody(): EntityShadowBodyInputs;
/**
 * Has `material` shade as part of `body`. A material that reads
 * {@link materialShadowBody} must hold one; a clone holds a copy of the
 * record, frozen, until it is pointed at its body again.
 */
export declare function setShadowBody(material: Material, body: EntityShadowBody): void;
/**
 * How far the depth stored in a shadow map moves per block along the light:
 * the map is an orthographic projection, so this is one number per cascade,
 * the depth component of the light direction carried through its matrix,
 * in stored units: WebGPU stores clip depth as is (`clipToStored` 1), WebGL
 * maps its -1..1 to 0..1 (0.5).
 */
export declare function shadowDepthPerBlock(shadowMatrix: Matrix4, lightDirection: Vector3, clipToStored: number): number;
//# sourceMappingURL=entity-shadow-uniforms.d.ts.map