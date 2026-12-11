import type { Vector4 } from "three/webgpu";
import type { ChunkUniforms, ShaderLightingUniforms } from "./chunk-uniforms";
import type { SkyFogShading } from "./sky-fog";
import type { FloatNode, Vec3Node, Vec4Node } from "./types";
/**
 * How a block declared glass (`World.setBlockGlass`) bends, mirrors and
 * tints the light through its faces. Every value is a scale on a physical
 * default, so `{}` is plain window glass.
 */
export type GlassOptics = {
    /**
     * How far a face shifts what is seen through it, as a share of the shift
     * through a slab of this glass one block thick (1). 0 keeps the view
     * straight.
     */
    refraction: number;
    /**
     * The index of refraction: how much the slab bends the view, and how
     * much a face mirrors head-on (`((n - 1) / (n + 1))²`, 4% at 1.5).
     */
    ior: number;
    /** Scale on what the faces mirror (the sky, by Fresnel). */
    reflection: number;
    /**
     * How far a coloured texel filters the light through it: 1 a stained
     * pane that turns the scene behind it its own hue, 0 the alpha-blended
     * sheet it draws as without glass.
     */
    tint: number;
    /** Scale on the sun's highlight on the faces. */
    highlight: number;
    /**
     * 1 draws the pane in its texture's mean colour and opacity instead of
     * its texels: a stained texture's lattice (coloured cells between lead
     * nodes) and a pale texture's speckle become one even sheet of colour,
     * in the view and in the coloured light it lets through. 0 (the default)
     * draws the texels.
     */
    smooth: number;
    /**
     * Above 0 the block is a solid of its kind, not a pane: ice, not window
     * glass. It draws only its front faces, and how much of what lies behind
     * comes through follows the view's path through the whole solid (to its
     * nearest back face behind the pixel, or the scene if nearer), not one
     * face's alpha: this much light is lost per block of path (Beer-Lambert),
     * the rest scattered as the solid's own lit colour, so a thin edge is
     * clear and a thick pillar milky. Its back faces feed the path (the
     * volume pass of the order-independent transparency). 0 (the default)
     * draws a pane as before.
     */
    volume: number;
    /**
     * With `volume`: white streaks frozen into the solid (0..1), straight
     * lines on the block texture's grid in layers under each face (see
     * `volumeInclusions`), in world space so they never repeat block by
     * block.
     */
    veins: number;
    /** With `volume`: a glow toward the solid's grazing rims (0..1). */
    glow: number;
    /**
     * With `volume`: the share of the light the solid takes from the view
     * that it scatters (whitens) rather than absorbs (0..1, default 1). 1 is
     * milky ice, thicker whiter; 0 is clear ice: the path only deepens its
     * faint tint, and what scatters is a frosted white skin on its faces
     * (stronger toward grazing) plus its streaks and bubbles.
     */
    milk: number;
    /**
     * With `volume`: white bubbles and specks frozen into the solid (0..1),
     * single texels and 2x2 flattened discs in its layers (see
     * `volumeInclusions`): no per-block repeat.
     */
    bubbles: number;
};
export declare const DEFAULT_GLASS_OPTICS: Readonly<GlassOptics>;
/** The constants of the pane model below. */
export declare const GLASS: Readonly<{
    /** Blocks of glass a face's shift is worked out through. */
    slabThickness: 1;
    /** Least cosine of the ray inside the slab (caps the grazing path). */
    minInsideCos: 0.3;
    /** Blocks in front of a pane past which the scene counts as in front. */
    foregroundBias: 0.05;
    /**
     * The share of the slab's shift taken where the scene's depth cannot be
     * read (a background half again as far as the pane: 1 / 1.5).
     */
    fallbackNearness: 0.67;
    /** How strongly a saturated texel filters (alpha times this, capped at 1). */
    filterGain: 1.7;
    /** The saturation over which a texel turns from a frame line to a filter. */
    colouredFrom: 0.12;
    colouredTo: 0.45;
    /** The share of a filtering texel's own lit colour kept over the filter. */
    stainedSheen: 0.15;
    /**
     * The depth pass (`renderEffects.glassDepth`): the path through a block
     * the tint deepens over is clamped to this range, in blocks (a ray
     * clipping an edge still tints a little; a grazing one at most this).
     */
    depthPathMin: 0.35;
    depthPathMax: 2.5;
    /**
     * The sky every face mirrors at least, with the depth pass on: faint, so
     * a face's own tint still reads first (a grazing side reads deeper by its
     * path, not paler by its mirror).
     */
    depthSkyFloor: 0.03;
    /** The Fresnel rim's strength and falloff (power of 1 - cos incidence). */
    depthRim: 0.15;
    depthRimPower: 4;
    /** The texel alpha at and above which a texel lets no light through. */
    solidAlpha: 0.99;
    /** The weight a clear pane takes among the layers in its pixel. */
    clearWeight: 0.1;
    /**
     * The haze over which the air in front of a pane turns from the fog's
     * own colour to the view behind the pane, so in total haze the pane is
     * that view.
     */
    hazeGoneFrom: 0.6;
    /** The voxel sunlight over which a face counts as open to the sky. */
    skyOpenFrom: 0.35;
    skyOpenTo: 0.95;
    /** What a face mirrors of a sky it cannot see, as a share of the sky. */
    enclosedReflection: 0.18;
    /**
     * Below the horizon the mirror shows the ground, not the sky: the light
     * reaching the face (its lit colour over its albedo) on a ground this
     * pale. Mirroring the sky's colour there, a pane's underside drew pale
     * blue under a ruby roof.
     */
    groundReflection: 0.3;
    /** The mirrored ray's height over which the mirror turns from sky to ground. */
    mirrorHorizon: readonly [0.05, -0.3];
    /** The sun's mirror image: a sharp core and a soft sheen around it. */
    highlightCorePower: 3000;
    highlightCore: 6;
    highlightSheenPower: 180;
    highlightSheen: 0.25;
    /**
     * A volume's path (`GlassOptics.volume`), clamped to this range in blocks:
     * an edge seen through still scatters a little, and a path the volume
     * pass cannot end (nothing behind) counts at most this.
     */
    volumePathMin: 0.1;
    volumePathMax: 8;
    /**
     * How much of its art's hue a volume keeps (0 white, 1 the art's own):
     * clear ice is all but colourless, a faint cyan only where it is thick.
     * Kept whole, the ice art's blue read as blue glass or water.
     */
    volumeHueSaturation: 0.3;
    /**
     * How strongly a volume's hue absorbs over its path (an exponent per
     * block on its kept hue): a block of clear ice tints what lies behind it
     * by a few percent, three blocks a faint cyan (Beer-Lambert).
     */
    volumeAbsorb: 0.5;
    /**
     * How far a milky volume's scattered colour whitens its hue (0 its own
     * colour, 1 white).
     */
    volumeMilk: 0.25;
    /**
     * How strongly the light a milky volume scatters takes its hue (an
     * exponent on its colour over its peak), reached as the path grows past a
     * block or so (`1 - exp(-path * volumeScatterSaturate)`).
     */
    volumeScatterAbsorb: 1.6;
    volumeScatterSaturate: 1.5;
    /**
     * The share of the light through a milky volume's face its frosted
     * surface scatters, however thin the solid behind it.
     */
    volumeSurfaceFrost: 0.35;
    /**
     * Clear ice's frosted skin seen face-on: a milky white haze over what
     * lies behind, which still shows through (real ice photographed from
     * above reads pale and frosted, never a clear blue pane).
     */
    volumeClearSkin: 0.26;
    /** The skin toward grazing: its strength there and its falloff. */
    volumeEdgeSkin: 0.8;
    volumeEdgeSkinPower: 2;
    /**
     * The colour clear ice scatters (its skin and what is frozen in it): a
     * cool white, times the brightness of the light reaching it.
     */
    volumeWhite: readonly [0.95, 0.98, 1];
    /**
     * A thick volume's own glow: past its first block, the scattered light
     * takes its kept hue at this rate per block (a faint cyan in a deep
     * fill, none in a sheet).
     */
    volumeDeepGlow: 0.35;
    /**
     * What is frozen into clear ice: white bubbles, specks and streaks in
     * layers under each face, at these depths (blocks along the face's
     * normal), read where the view's ray crosses each layer (so they shift
     * with the view as things inside a solid do). They lie on the block
     * texture's grid (`inclusionTexels` a block) in world space: crisp
     * squares and lines as the pixel art draws, never a repeat block by block.
     */
    inclusionDepths: readonly [0.15, 0.42, 0.75];
    inclusionTexels: 16;
    /** The share of a layer's texels that are specks (single texels). */
    inclusionSpeck: 0.025;
    /** The share of a layer's 2x2 texel cells that are flattened bubbles. */
    inclusionCoin: 0.012;
    /**
     * The share of a layer's texel rows that hold a streak in each span of
     * `inclusionStreakSpan` texels, a streak's least and most length
     * (texels). Within a patch a span square, a layer's streaks all run one
     * way (a fracture's own direction; a patch is not a block, so the
     * direction never changes on the block grid): crossing ways in one spot
     * drew a maze.
     */
    inclusionStreak: 0.04;
    inclusionStreakSpan: 24;
    inclusionStreakMin: 4;
    inclusionStreakMax: 14;
    /** How opaque a white inclusion is, nearest layer first. */
    inclusionOpacity: 0.75;
    inclusionLayerFade: 0.25;
    /**
     * Past this view depth (blocks) a texel is under two pixels: the
     * inclusions fade into their mean whiteness (`inclusionFar`) so they
     * never shimmer.
     */
    inclusionFadeFrom: 16;
    inclusionFadeTo: 32;
    inclusionFar: 0.14;
    /** The rim glow's falloff (power of 1 - cos incidence). */
    glowPower: 3;
    /**
     * The scene's depth the volume pass measures a solid's run against, at
     * most (blocks): with the sky behind, the sums it adds stay within half
     * float's precision (an eighth of a block here).
     */
    volumeSceneCap: 256;
}>;
/**
 * A material's glass values as the shader reads them: three vec4s,
 * (refraction, ior, tint, highlight), (reflection, smooth, volume, veins)
 * and (glow, milk, bubbles, -).
 */
export declare function packGlassOptics(optics: GlassOptics, a: Vector4, b: Vector4, c?: Vector4): void;
/** Whether a glass declaration draws a solid (`GlassOptics.volume`). */
export declare function isVolumeGlass(optics: Partial<GlassOptics> | null): boolean;
/**
 * How a glass texel treats the light through it: a saturated texel
 * (stained glass) filters it by its hue (`filterAmount` of the way to the
 * full filter), a pale one (a frame line, frost) scatters `frost` of it as
 * its own lit colour, the alpha blend it draws with without glass.
 * `transmitTint` is what reaches the far side of a filtering texel.
 */
export declare function glassTexel(albedo: Vec3Node, alpha: FloatNode, tint: FloatNode): {
    filterAmount: import("three/webgpu").Node<"float">;
    frost: import("three/webgpu").Node<"float">;
    transmitTint: import("three/webgpu").Node<"vec3">;
};
/**
 * What a pane mirrors along a ray rising `mirroredY` (its mirrored view
 * direction's height): the sky above the horizon (dimmed where the face
 * sees no sky, `skyOpen` 0), and below it the ground, lit as the face is
 * lit (`groundLight`). A face turned down, seen from below, mirrors the
 * ground alone: mirroring the sky there, a ruby roof's underside drew a
 * pale blue film.
 */
export declare const glassMirrorNode: import("three/tsl").FnNode<[import("three").Vector3 | import("three/webgpu").Node<"vec3">, import("three").Vector3 | import("three/webgpu").Node<"vec3">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">], import("three/webgpu").Node<"vec3">>;
/**
 * The light a see-through texel lets through to what lies behind it, for
 * the sun's translucent caster layer: what a stained texel's filter passes,
 * less what a pale texel scatters; nothing through a solid texel (at or
 * above the solid alpha of the see-through split, `GLASS.solidAlpha`).
 */
export declare function glassTransmittance(albedo: Vec3Node, alpha: FloatNode): Vec3Node;
export type GlassPaneInputs = {
    chunk: ChunkUniforms;
    lighting: ShaderLightingUniforms;
    sky: SkyFogShading;
    worldPosition: Vec3Node;
    /** The face's outward normal (the pane is drawn from its front). */
    normal: Vec3Node;
    /** Distance along the view to the fragment, in blocks. */
    viewDepth: FloatNode;
    /** The texel's colour (linear, tinted) and alpha. */
    albedo: Vec3Node;
    alpha: FloatNode;
    /**
     * The texel as the surface shading lit it, before the sky fog (`haze`
     * takes that).
     */
    lit: Vec3Node;
    /**
     * The sky fog's share of the view at the face, 0..1 (`SkyFogShading.air`):
     * the air between the eye and the pane.
     */
    haze: FloatNode;
    /** The sun reaching the face (cascades), 0..1. */
    shadow: FloatNode;
    /** The voxel's sunlight, 0..1: how open the face is to the sky. */
    sunExposure: FloatNode;
    /**
     * (refraction, ior, tint, highlight), (reflection, smooth, volume, veins)
     * and (glow, -, -, -) (`packGlassOptics`).
     */
    opticsA: Vec4Node;
    opticsB: Vec4Node;
    opticsC?: Vec4Node;
    /**
     * 1 for the depth pass (`renderEffects.glassDepth`): the tint deepens
     * with the view's path through the block, and a Fresnel rim of sky.
     */
    depth?: FloatNode;
};
/**
 * The view's path through the block behind a glass face, in blocks: from
 * the face along the view to where the ray leaves the block's unit cell.
 */
export declare function glassPathLength(worldPosition: Vec3Node, normal: Vec3Node, viewDir: Vec3Node): FloatNode;
/**
 * What is frozen into clear ice where the view's ray crosses its layers:
 * 0 nothing, toward 1 white (`GLASS.inclusion*`). Each layer lies a fixed
 * depth under the face, on the block texture's grid in world space: single
 * specks, 2x2 flattened bubbles and straight streaks along the grid, crisp,
 * different in every block (no repeat, no dither). A layer the ray leaves
 * the solid before counts nothing; past `inclusionFadeTo` the layers fade
 * into their mean.
 */
export declare function volumeInclusions(i: {
    worldPosition: Vec3Node;
    normal: Vec3Node;
    viewDir: Vec3Node;
    cosIncidence: FloatNode;
    path: FloatNode;
    viewDepth: FloatNode;
    streaks: FloatNode;
    bubbles: FloatNode;
}): FloatNode;
/**
 * A glass face drawn from the front while the blended layers accumulate: a
 * thin dielectric over the scene drawn before it. What lies behind is read
 * from the scene target at the place a slab of the glass one block thick
 * shifts it to (a shift that shrinks with the distance behind the pane, so
 * the far hills hardly move and a block just behind the glass moves by a
 * third of itself at 45°), filtered by the texel's hue where the texel is
 * coloured; the face mirrors the sky by Schlick's Fresnel, and the sun as a
 * sharp highlight. A white texel (a frame line) keeps the alpha-blended
 * look it draws with without glass, over the refracted scene. Returns the
 * colour and the weight the pane takes among the layers in its pixel.
 */
export declare function glassPane(i: GlassPaneInputs): {
    color: Vec3Node;
    weight: FloatNode;
};
/**
 * The mean of a texture's texels as a smooth glass pane draws them (`smooth`):
 * the colour of its translucent texels (the coloured cells, not the lead
 * between them; every kept texel when none is translucent), averaged in
 * linear light as the shading reads texels, and the opacity of every texel
 * that is not a hole. `pixels` are RGBA8 sRGB. Null with no kept texel.
 */
export declare function meanGlassTexel(pixels: ArrayLike<number>, holeAlpha: number, solidAlpha: number): [number, number, number, number] | null;
/**
 * The light one texel lets through, as `glassTransmittance` computes it on
 * the GPU (linear `rgb`, `alpha` 0..1): nothing through a solid texel, a
 * coloured texel's filter less what a pale one scatters.
 */
export declare function glassTransmittanceCpu(rgb: readonly [number, number, number], alpha: number): [number, number, number];
/**
 * The light a see-through face lets through on average (linear rgb): the
 * mean of `glassTransmittanceCpu` over every texel of the face, a hole
 * (alpha below `holeAlpha`) letting all of it through. What the sun's
 * translucent caster lets through over the whole face
 * (`ChunkMaterialOptions.castsMean`), holes and all: no pattern finer than
 * the face is left in the layer to alias, and the face's own texels come
 * back where a receiver can resolve them (`castsLattice`, measured against
 * this mean). `pixels` are RGBA8 sRGB. Null with no texel. With
 * `holesPassLight` false (a framed block, whose faces draw their frame
 * alone), the mean is over the texels that are not holes.
 */
export declare function meanGlassTransmittance(pixels: ArrayLike<number>, holeAlpha: number, holesPassLight?: boolean): [number, number, number] | null;
//# sourceMappingURL=glass.d.ts.map