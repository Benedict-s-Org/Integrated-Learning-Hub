import type { ShaderLightingUniforms } from "./chunk-uniforms";
import type { Node } from "three/webgpu";
import type { FloatNode, Vec2Node, Vec3Node, Vec4Node } from "./types";
export type SunShadowOptions = {
    /**
     * The 5-tap cross in the near cascades too, for surfaces whose own
     * motion or layering swallows soft shadow detail (water, panes, leaves).
     */
    isFast: boolean;
};
/**
 * The sun's cascaded shadow over one world's uniforms. `visibility` is 1
 * where the sun reaches the fragment and 0 under a caster, faded by
 * `shadowStrength`, with the cascades blended over the last tenth of each
 * split and the far one fading out to lit.
 */
export declare function sunShadow(u: ShaderLightingUniforms): ({ worldPosition, normal, viewDepth, sunExposure, ndotl, options, }: {
    worldPosition: Vec3Node;
    normal: Vec3Node;
    viewDepth: FloatNode;
    /** The voxel's sunlight, 0..1: an unlit cave takes the shadow outright. */
    sunExposure: FloatNode;
    /** The shading light's incidence (a cross plant passes its fixed 0.5). */
    ndotl: FloatNode;
    options: SunShadowOptions;
}) => FloatNode;
/**
 * How far behind a translucent caster (in each near cascade's depth) a
 * receiver must lie to take its tint: the layer keeps depth in half float,
 * a few times coarser than the depth map, so its bias is its own.
 */
export declare const TRANSLUCENT_BIAS: readonly [0.0015, 0.0025];
/**
 * What a receiver needs to take a see-through face's own texel from the
 * layer's lattice half (`translucent-lattice.ts`).
 */
export type SunLatticeInputs = {
    /** The receiver's block atlas (its own map: the world's shared atlas). */
    atlas: {
        sample(uv: Vec2Node): {
            level(level: FloatNode): Vec4Node;
        };
    } & {
        size(level: Node<"int">): Node;
    };
    /** The atlas's cells a side (`ChunkUniforms.atlasSize`). */
    atlasCells: FloatNode;
    /** 1 when the receiver's map is that atlas, else 0 (it keeps the mean). */
    isOn: FloatNode;
    /**
     * How the fragment's world position moves per screen pixel, along x and
     * y: taken in uniform control flow (derivatives), for the fade into the
     * face's mean where its texels shrink below two pixels.
     */
    footprintX: Vec3Node;
    footprintY: Vec3Node;
};
/**
 * The share of the sun's light (rgb) that reaches a fragment through the
 * see-through casters between it and the sun: a stained pane's hue, a frame
 * line's grey, 1 where nothing translucent stands in the way. Read from the
 * near cascades' translucent layer (`CSMRenderer.setTranslucentCasters`:
 * one texture, the cascades side by side, rgb the light let through and a
 * the caster's depth), a 2x2 box so a pane's edge is not a stair of texels.
 * Past the near cascades, and while `translucentShadowStrength` is 0, it is
 * 1 and reads nothing. Opaque casters are `sunShadow`'s: the two multiply.
 *
 * The light half holds each face's mean (no pattern finer than a face: a
 * lattice cast texel by texel into it aliased, and crawled as every redraw
 * re-sampled it). With `lattice` and the layer's lattice half, a receiver
 * in a face's light then takes that face's own texel: it crosses its sun
 * ray with the nearest see-through face's plane (from the half's texels
 * round it, the one whose block holds the crossing) and reads the texel the
 * face draws there from the atlas, at the texture's own resolution. The
 * lattice is as sharp as the texture and lies where the face's texels cast
 * it whatever the layer's texels, so a redraw for the same sun leaves it
 * exactly where it was. It scales the light by the texel's luminance over
 * the face's mean, fading into the mean where the face's texels shrink
 * below two screen pixels.
 */
export declare function sunTransmittance(u: ShaderLightingUniforms): ({ worldPosition, normal, viewDepth, lattice, }: {
    worldPosition: Vec3Node;
    normal: Vec3Node;
    viewDepth: FloatNode;
    lattice?: SunLatticeInputs;
}) => Vec3Node;
//# sourceMappingURL=shadows.d.ts.map