import type { NodeBuilder, Vector4 } from "three/webgpu";
import type { ArrayUniform, ChunkUniforms } from "./chunk-uniforms";
import { type FloatNode, type Vec2Node, type Vec3Node, type Vec4Node } from "./types";
/** What a chunk vertex hands its fragments (packed into nine slots). */
export type ChunkVaryings = {
    worldPosition: Vec3Node;
    viewDepth: FloatNode;
    worldNormal: Vec3Node;
    ao: FloatNode;
    /** Voxel light (red, green, blue, sun), 0..1. */
    light: Vec4Node;
    /** The bilinear correction's twist x head weight (quad-light.ts). */
    lightTwist: Vec4Node;
    quadLightTail: FloatNode;
    /** A land face's regional colour multiplier; unused on a fluid. */
    stageTint: Vec3Node;
    /**
     * A fluid face's regional water look: the colour it takes on,
     * premultiplied by how far it has turned (w: 0 the world's plain water).
     * Rides the slots the stage tint and the greedy flag have on land, which
     * a fluid has no use for.
     */
    waterLook: Vec4Node;
    isFluid: FloatNode;
    /** A greedy-meshed land face (0 on a fluid, whatever the slot holds). */
    isGreedy: FloatNode;
    isFluidPane: FloatNode;
    isWaterExposed: FloatNode;
    fluidDepthBelow: FloatNode;
    fluidRestY: FloatNode;
    fluidFlow: Vec2Node;
    waterSurfaceY: FloatNode;
    emissive: FloatNode;
    /** The section's reveal from its arena's batching colour (1 otherwise). */
    chunkReveal: FloatNode;
    /** 1 for a cross-quad plant (fixed sun incidence, no face shade). */
    crossShading: FloatNode;
    mapUv: Vec2Node;
};
/**
 * A block's fixed sway (`ChunkSwayConstants`, shading/chunk-material.ts) as
 * the graph reads it: values, not constants, so blocks that differ only in
 * their sway share one program.
 */
export type ChunkSwayInputs = {
    /** Speed, amplitude times scale, y scale, rooted (0 or 1). */
    motion: Vec4Node;
    /** 1 for cross-quad shading (fixed sun incidence, no face shade). */
    crossShading: FloatNode;
};
export type ChunkDisplaceOptions = {
    /** A customized block's fixed sway. */
    sway: ChunkSwayInputs | null;
    /** Scales on the fluid swell's amplitude and speed (a crusted fluid). */
    waveScale: {
        amplitude: FloatNode;
        speed: FloatNode;
    } | null;
    /** An extra displacement in world blocks. */
    hook: ((context: {
        restWorld: Vec3Node;
        blockPosition: Vec3Node;
        runHeight: FloatNode;
    }) => Vec3Node) | null;
};
type VaryingSlot = Vec4Node & {
    assign(value: Vec4Node): unknown;
};
/** The hash {@link positionWithProfile} builds under. */
export declare const POSITION_WITH_PROFILE_HASH = "position:vec4";
/**
 * A quantized position with its fourth lane, the vertex's sway lane: its
 * profile and where it samples the wind (vertex-layout.ts).
 *
 * three shares attribute nodes by name alone (`AttributeNode.getHash`), and
 * `positionGeometry` already reads "position" three-wide. A plain
 * `attribute("position", "vec4")` beside it is answered with that node
 * widened, `vec4(position.xyz, 1)`: the lane read 1 on every vertex, so
 * every plant in a shared cutout swayed by the first profile registered,
 * whatever its own said. A hash of its own makes this node generate for
 * itself; both still read the one declared attribute.
 */
export declare function positionWithProfile(): Vec4Node;
/**
 * The chunk vertex stage. Built inside the material's setupPosition (the
 * vertex stack): decodes the packed light attribute, then, once three's
 * batching and instancing have carried `positionLocal` into object space,
 * displaces it (`displace`) and writes the fragment varyings (`assign`).
 */
export declare function chunkVertex(u: Pick<ChunkUniforms, "ao" | "stageTints" | "pigmentTints" | "time" | "windOffset" | "windSpeed"> & {
    emissiveLevels: Vec4Node;
}, builder: NodeBuilder, options: {
    /** Shared cutouts sway by the per-vertex profile table. */
    swayTable: ArrayUniform<Vector4, "vec4"> | null;
    /** Fixed-point counts per block of `position` (1 for float positions). */
    positionUnits: FloatNode;
}): {
    displace: (displaceOptions: ChunkDisplaceOptions) => void;
    assign: (slots: VaryingSlot[], uvSlot: Vec2Node & {
        assign(value: Vec2Node): unknown;
    }, batchReveal: FloatNode) => void;
};
export {};
//# sourceMappingURL=chunk-vertex.d.ts.map