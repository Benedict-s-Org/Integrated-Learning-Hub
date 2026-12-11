import { type Color, Matrix4, NodeMaterial, type Node, type NodeBuilder, type Texture, Vector2, type Vector3, Vector4 } from "three/webgpu";
import { type LightConeUniforms } from "../light-cones";
import type { ArrayUniform, ChunkUniforms, ShaderLightingUniforms } from "./chunk-uniforms";
import { type ChunkVaryings } from "./chunk-vertex";
import { type LocalLightInputs } from "./local-lights";
import { type FloatNode, type Vec2Node, type Vec3Node, type Vec4Node } from "./types";
/**
 * How a chunk material draws:
 * - `opaque`: solid faces, the soft 5x5 shadow.
 * - `cutout`: the shared cutout buckets (leaves, plants, tufts), swaying by
 *   the per-vertex profile table.
 * - `seeThrough`: blended see-through blocks (glass, panes), the fast
 *   shadow, split around the water's depth by `waterDepthSide`.
 * - `fluid`: water and other fluids: the surface branch and the fast shadow.
 */
export type ChunkMaterialKind = "opaque" | "cutout" | "seeThrough" | "fluid";
/** A block's fixed sway (`customShaders.sway`), baked into its program. */
export type ChunkSwayConstants = {
    speed: number;
    amplitude: number;
    scale: number;
    rooted: boolean;
    yScale: number;
    /** Cross-quad shading: fixed sun incidence, no face shade. */
    isCrossShaded: boolean;
};
export declare const DEFAULT_CHUNK_SWAY: ChunkSwayConstants;
/** What a chunk vertex hook can read. */
export type ChunkVertexHookContext = {
    /** The vertex's world position before any displacement. */
    restWorld: Vec3Node;
    /** The geometry position in blocks (the mesher's section space). */
    blockPosition: Vec3Node;
    /** 0 at a vertical run's root, 1 at its tip. */
    runHeight: FloatNode;
};
/** What a chunk lighting hook can read. */
export type ChunkLitHookContext = {
    v: ChunkVaryings;
    /** The atlas texel as sampled, before tints. */
    sampled: Vec4Node;
    /** The albedo the face shades with (tints and weather applied). */
    albedo: Vec3Node;
    /** The light multiplier the face would be lit by. */
    totalLight: Vec3Node;
    /** The sky and sun part of it, before block light. */
    sunTotal: Vec3Node;
    uniforms: ChunkShadingInputs;
    /** What the hooks' `prepare` returned, or undefined without one. */
    prepared: unknown;
};
/** What a hook's fragment preparation can read. */
export type ChunkPrepareHookContext = {
    v: ChunkVaryings;
    uniforms: ChunkShadingInputs;
};
/**
 * Game-side customization of a block's chunk shading: TSL nodes the chunk
 * graph calls at its stages. `key` names the customization for program
 * caching: two materials with the same key and kind share one program.
 */
export type ChunkShadingHooks = {
    key: string;
    /**
     * Runs once at the top of the lighting, outside every branch: derivatives
     * (`dFdx`, `fwidth`) and implicit-LOD samples belong here, since inside a
     * branch they read neighbours that may not run it. What it returns (made
     * `toVar` there) reaches `lit` as `prepared`.
     */
    prepare?: (context: ChunkPrepareHookContext) => unknown;
    /**
     * Remap the uv before it is sampled (an animation strip). The texture's
     * mip gradients follow the remapped uv.
     */
    sampleUv?: (uv: Vec2Node, context: ChunkPrepareHookContext) => Vec2Node;
    /**
     * The lit colour of a face that shades normally (emissive faces bypass
     * it): `albedo * totalLight` unless replaced.
     */
    lit?: (context: ChunkLitHookContext) => Vec3Node;
    /** An extra displacement in world blocks. */
    displace?: (context: ChunkVertexHookContext) => Vec3Node;
    /**
     * Per-material values the hooks read, by `materialValue("hookValues.<name>",
     * type)`: blocks whose hooks differ only in numbers share one key, and so
     * one graph, with their numbers here.
     */
    values?: Record<string, number | Vector2 | Vector3 | Vector4 | Color>;
    /** Scale the fluid swell's amplitude and speed. */
    wave?: {
        amplitude: FloatNode;
        speed: FloatNode;
    };
};
/** Everything a world's chunk materials read alike. */
export type ChunkShadingInputs = {
    /** Distinguishes worlds in program caches (their uniform nodes differ). */
    readonly id: number;
    readonly chunk: ChunkUniforms;
    readonly lighting: ShaderLightingUniforms;
    readonly cones: LightConeUniforms;
    readonly local: LocalLightInputs;
    readonly swayTable: ArrayUniform<import("three/webgpu").Vector4, "vec4">;
    /**
     * The pass a world's blended layers are accumulating in, when it draws
     * them order-independently (`OrderIndependentTransparency.uniforms`).
     * With a separating surface in view every blended draw runs twice, once
     * for each side of it, and the accumulation drops the fragments of the
     * other side after they are shaded: a blended chunk fragment reads which
     * side the pass keeps and lights only there (`FragmentState.isKept`).
     */
    readonly blended: BlendedPassInputs | null;
};
/** See {@link ChunkShadingInputs.blended}. */
export type BlendedPassInputs = {
    /**
     * 0 all, 1 what lies behind the separating surface, 2 the rest; -1 in
     * every render that is not an accumulation pass (`OIT_PHASE_IDLE`).
     */
    phase: FloatNode;
    separatorDepth: {
        sample(uv: Vec2Node): {
            level(level: FloatNode): Vec4Node;
        };
    };
    separatorBias: FloatNode;
};
export type ChunkMaterialOptions = {
    kind: ChunkMaterialKind;
    sway?: Partial<ChunkSwayConstants> | null;
    hooks?: ChunkShadingHooks | null;
    /**
     * The chunk vertex stage (waves and sway move the surface) over a fragment
     * stage that writes nothing but depth: the water's depth passes.
     */
    depthOnly?: boolean;
    /**
     * A see-through block declared glass (`World.setBlockGlass`): drawn from
     * the front while blended layers accumulate, its faces refract the scene
     * behind them, mirror the sky and catch the sun (`glassPane`), its clear
     * texels included. Its own program; other see-through blocks pay nothing.
     */
    glass?: boolean;
    /**
     * With `transmittance`: the face casts its texture's mean transmittance
     * (`meanTransmittance`, written by the world) over the whole face, holes
     * and solid texels too, not texel by texel. The sun's translucent layer
     * is drawn at half the depth map's resolution and redrawn as the sun
     * moves: a stained pane's lead lattice (a sixteenth of a block) cast
     * texel by texel aliased in it into a mottled patch whose mottling
     * crawled while the camera stood still. The face's texels come back by
     * the lattice half (`castsLattice`). The camera's glass layer keeps its
     * texels (`glassLayerForkOf`).
     */
    castsMean?: boolean;
    /**
     * With `transmittance`: the face writes itself into the sun's layer's
     * lattice half instead (`translucent-lattice.ts`): its plane, its atlas
     * cell and its mean's luminance, the nearest face to the sun winning on
     * depth. A receiver then takes the face's own texel where its sun ray
     * crosses the face, so the face's pattern (a stained pane's lead lattice,
     * a frame's line) lands as drawn, at the texture's resolution, wherever
     * the layer's texels fall.
     */
    castsLattice?: boolean;
    /**
     * The light a see-through texel lets through the sun's translucent caster
     * layer (`CSMRenderer.setTranslucentCasters`): rgb transmittance per
     * face, multiplied into the layer with the nearest depth kept
     * (`applyTransmittanceBlending`), nothing lit. Holes are dropped; a solid
     * texel lets nothing through.
     */
    transmittance?: boolean;
    /**
     * A glass volume's thickness (`GlassOptics.volume`), into the camera's
     * glass layer's alpha: a face turned toward the camera writes the way from
     * it to the scene, any other the way back from the scene, negated, and
     * the layer adds them (`applyThicknessBlending`), so per pixel it holds
     * the view's path through every solid of glass in front of the scene,
     * a run that ends in the scene (its face there culled) included. Nothing
     * lit.
     */
    thickness?: boolean;
    /**
     * A cutout (leaves, grass, tufts) lets the sun through: seen against the
     * light, its texels glow in their own colour, the way a leaf does held up
     * to the sun (`foliageTransmission`). Off, the program is built without
     * it. The world sets it on its shared cutout materials while
     * `renderEffects.foliage` is on.
     */
    foliage?: boolean;
    /**
     * The water is shaded continuously in world space (`waterSurface`'s
     * `isSmooth`) and draws its mean colour instead of its texture's texels:
     * no 1/16-block step, no lattice repeated block by block. Off, the
     * program is built without it. Set on fluid materials while
     * `renderEffects.smoothWater` is on.
     */
    smoothWater?: boolean;
};
/**
 * The chunk material: every face the mesher lays is drawn by one of these.
 * Its shading is a TSL graph built per kind (and sway, and hooks) once per
 * world: what varies per material (its texture, its weather response, its
 * reveal, a voxel box's texel frame, a pane's side of the water) is read
 * through material references, so any number of materials share a program.
 */
export declare class ChunkMaterial extends NodeMaterial {
    static get type(): string;
    readonly isChunkMaterial = true;
    /** The atlas (or an own-texture face's texture) this material samples. */
    map: Texture;
    /** How far the material takes the weather (`SURFACE_RESPONSE`). */
    surfaceResponse: number;
    /** The voxel sunlight over which its faces count as open to the sky. */
    surfaceOpenLight: Vector2;
    /** Terrain fade-in, 0 (pure fog tint) to 1 (drawn as itself). */
    chunkReveal: number;
    /** A voxel box's frame back to where its faces were meshed. */
    greedyFrame: {
        readonly value: Matrix4;
    };
    hasGreedyFrame: number;
    /** A pane fork's side of the water (`WATER_DEPTH_SIDE_*`). */
    waterDepthSide: number;
    /** Fixed-point counts per block of the geometry's positions. */
    positionUnits: number;
    /**
     * The values this material's hooks read (`ChunkShadingHooks.values`, by
     * `materialValue("hookValues.<name>", type)`).
     */
    hookValues: Record<string, unknown>;
    readonly perDrawNode: import("three/webgpu").ConstNode<"float", number>;
    /**
     * Whether texels at or above `solidTexelCut` are dropped after the alpha
     * test: the translucent half of a see-through split (see-through-texels),
     * whose solid texels draw with the depth writers instead.
     */
    cutsSolidTexels: boolean;
    solidTexelCut: number;
    /**
     * A glass material's optics as its program reads them
     * (`packGlassOptics`): (refraction, ior, tint, highlight), (reflection,
     * smooth, volume, veins) and (glow, -, -, -). Shared with every fork
     * (the texel split's halves, a GPU bucket's material), written in place:
     * the narrow refresh holds a copy of a material reference's value and
     * compares by value, so a change reaches every fork's next draw.
     */
    glassOpticsA: Vector4;
    glassOpticsB: Vector4;
    glassOpticsC: Vector4;
    /**
     * The mean texel a smooth surface draws instead of its texels (linear
     * rgb, alpha): a smooth glass pane (`GlassOptics.smooth`) and the smooth
     * water (`smoothWater`). Shared with every fork, written in place.
     */
    meanTexel: Vector4;
    /**
     * The light a see-through face lets through, averaged over its texture's
     * texels, a hole letting all of it through (linear rgb;
     * `meanGlassTransmittance`): what the sun's caster draws with
     * `castsMean`, and what the lattice measures a face's texels against
     * (`castsLattice`). Shared with every fork, written in place.
     */
    meanTransmittance: Vector4;
    /**
     * `value` 1 when this material's map is the world's shared block atlas,
     * whose cells the sun's lattice half names (`castsLattice`) and a
     * receiver reads a caster's texel from; 0 (a texture of its own) keeps a
     * caster out of the lattice and a receiver on the face's mean. Shared
     * with every fork, written by the world.
     */
    latticeAtlas: {
        value: number;
    };
    /**
     * Drawn by a GPU terrain bucket (`gpu-terrain-bucket.ts`): a vertex takes
     * its section's origin and reveal from the bucket's records by its
     * `sectionId`. A flag of its own, so such a material keys its own graph.
     */
    drawsGpuSections: boolean;
    readonly shading: ChunkShadingInputs;
    private variant;
    private _fragmentState;
    /** The map's texture node this build samples (the sun's lattice reads it too). */
    private _mapNode;
    /** The fixed sway's speed, amplitude times scale, y scale and rooted (0
     *  or 1), and its cross shading, as `FIXED_SWAY` reads them per draw
     *  (underscored: three's material key reads every other number as
     *  on/off). */
    _swayMotion: Vector4;
    _swayCrossShading: number;
    /** This material's own caster position when GPU-drawn (see
     *  `makeGpuSectionCasterPosition`); never copied to another material. */
    private _gpuCasterPosition;
    constructor(shading: ChunkShadingInputs, options: ChunkMaterialOptions);
    /**
     * The displacement a shadow pass draws this material's casters with:
     * the shared cutouts' sway table, or a block's fixed sway. A game hook
     * reads its own values off the material, which an override build cannot
     * reach, so a hooked material casts its rest shape.
     */
    private casterPosition;
    /**
     * three refreshes a node material's per-object bindings on every draw; a
     * chunk mesh's are refreshed only when what they read changed (see
     * `narrowRefresh`), the largest share of a chunk draw's CPU cost.
     */
    setupObserver(builder: NodeBuilder): ReturnType<NodeMaterial["setupObserver"]>;
    private static resolveVariant;
    /** The kind, sway and hooks the program is built for. */
    get chunkOptions(): Readonly<{
        kind: ChunkMaterialKind;
        sway: ChunkSwayConstants | null;
        hooks: ChunkShadingHooks | null;
        depthOnly: boolean;
        glass: boolean;
        transmittance: boolean;
        castsMean: boolean;
        castsLattice: boolean;
        thickness: boolean;
        foliage: boolean;
        smoothWater: boolean;
    }>;
    /** Whether this water is shaded continuously (see `smoothWater`). */
    get isSmoothWater(): boolean;
    /** Whether this cutout lets the sun through (see `foliage`). */
    get isFoliage(): boolean;
    /** Whether this material draws its faces as glass panes. */
    get isGlass(): boolean;
    /**
     * The optics a glass material draws with (see `GlassOptics`). Read per
     * draw, so changing them builds nothing.
     */
    setGlassOptics(optics: import("./glass").GlassOptics): void;
    get kind(): ChunkMaterialKind;
    /**
     * Whether the program never reads the side it draws, so one program
     * serves every side: a three patched to honour it leaves the side out of
     * the program key, and the back and front passes of a double-sided
     * see-through draw share one build instead of building the same code
     * twice (unpatched three ignores it). The fluid surface reads
     * `frontFacing` (in air only its outward face draws), so a fluid's sides
     * are two programs. The patch throws if a material that says so reads its
     * side.
     */
    get isSideAgnosticProgram(): boolean;
    /**
     * Rebuild this material's program for another kind, sway or hooks (a
     * game customizing a block). Meshes keep the material; the next draw
     * picks up the new program.
     */
    setVariant(options: Partial<ChunkMaterialOptions>): void;
    private applySway;
    private applyDepthOnly;
    /** The program this material compiles to: same key, same program. */
    get variantKey(): string;
    customProgramCacheKey(): string;
    /**
     * A fork with this material's program and inputs and its own copies of
     * the per-material values (`forkChunkMaterial`).
     */
    fork(): ChunkMaterial;
    copy(source: ChunkMaterial): this;
    setupPosition(builder: NodeBuilder): import("three/webgpu").AttributeNode<"vec3">;
    setupDiffuseColor(builder: NodeBuilder): void;
    setupLighting(): Vec3Node;
    private _lightingState;
    setupOutput(builder: NodeBuilder, outputNode: Vec4Node): Node;
}
export declare function isChunkMaterial(material: unknown): material is ChunkMaterial;
//# sourceMappingURL=chunk-material.d.ts.map