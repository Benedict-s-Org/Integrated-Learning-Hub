import type { FloatNode, Vec3Node } from "./types";
/**
 * How far the sky's own hue colours the light in shade. A face out of the
 * sun is lit by the sky alone, so it reads cool against the warm sunlit
 * faces around it; tinting the whole ambient instead greyed the sunlit
 * ones too. `maxChannel` caps the hue (the zenith's blue over its own
 * luminance) so a saturated sky never turns shade cyan.
 */
export declare const SHADE_SKY_TINT: Readonly<{
    amount: 0.16;
    maxChannel: 2.4;
}>;
/**
 * The multiplier on a face's sky light: white in full sun, toward the
 * zenith's hue as `shadow` (1 lit, 0 shaded) falls, by daylight and by how
 * much of the sky the face sees. The chunk and far-terrain shading both
 * take it, so the loaded edge and the far layer shade alike.
 */
export declare function shadeSkyTint(skyTop: Vec3Node, daylight: FloatNode, shadow: FloatNode, skyExposure: FloatNode): Vec3Node;
//# sourceMappingURL=shade-tint.d.ts.map