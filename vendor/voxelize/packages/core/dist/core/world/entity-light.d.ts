import { Color } from "three/webgpu";
/**
 * What one whole-object light sample knows about the point it stands on.
 * Every field is in the chunk shader's own units so the composition below
 * can follow the fragment program line for line.
 */
export type EntityLightSample = {
    /** `sunlight / maxLightLevel`, 0..1 — the shader's `vLight.a`. */
    sunExposure: number;
    /** Flood block light per channel, `level / maxLightLevel`, 0..1. */
    floodR: number;
    floodG: number;
    floodB: number;
    /**
     * Fraction of the flood term this point keeps once analytic lights have
     * claimed their share (`blockLightFloodRemainder`), 0..1. `1` with local
     * lights off.
     */
    floodRemainder: number;
    /**
     * Colour of the analytic lights around the point
     * (`LocalLightSample.lightHue`): the flood borrows it for the channels it
     * has run out of, like the chunk fragment. Absent or zero leaves the
     * flood's own hue.
     */
    lightHue?: readonly [number, number, number];
    /**
     * Clustered local-light irradiance at the point (`queryLocalLights`),
     * before any diffuse response. Unbounded: a lit floor's proxy carries the
     * intensity of several emitters.
     */
    clusterR: number;
    clusterG: number;
    clusterB: number;
    /**
     * Sun visibility along the sun ray: `1` in the open, `1 - shadowStrength`
     * when a voxel blocks it — the whole-object stand-in for `getShadow()`.
     */
    shadowFactor: number;
    sunlightIntensity: number;
    sunColor: Color;
    ambientColor: Color;
    /** `max(uMinLightLevel + uBaseAmbient, 0)`. */
    ambientFloor: number;
    /**
     * Downwelling transmittance of the water column above the point; white
     * when dry. Scales every sun-path term exactly as `downTransmit` does.
     */
    downTransmit: Color;
    /**
     * Scattered surface light filling the water around the point; black when
     * dry. Added to the sun path like `underwaterFill`.
     */
    underwaterFill: Color;
};
/** `vec3 torchLight = smoothTorch * gain` (block-light-transfer.ts). */
export declare const TORCH_GAIN: 2.2;
/**
 * Average of the shader's wrapped `NdotL` over a body's faces. A cube in
 * midday sun: the top face near 0.75, the bottom at 0, the sides between,
 * averaging about one half. Also the N·L the local-light Lambert wrap is
 * evaluated at.
 */
export declare const ENTITY_AVERAGE_NDOTL = 0.5;
/**
 * The sky hemisphere blend `vWorldNormal.y * 0.5 + 0.5` averaged over a
 * body: vertical faces sit at 0.5 and top and bottom cancel, so the sky
 * ambient lands between `groundColor` and `uAmbientColor`.
 */
export declare const ENTITY_HEMISPHERE_BLEND = 0.5;
/**
 * The ACES fit the chunk fragment tone-maps its light through. Tops out
 * near 1.03, so a level-15 emitter and open noon sun both land displayable.
 */
export declare const acesToneMap: (x: number) => number;
/**
 * CPU mirror of the chunk fragment's light composition, for objects lit as
 * a whole rather than per fragment: players and peers, block-entity meshes,
 * dropped models. Writes the multiplier for the object's albedo into `out`.
 *
 * The terrain screen-blends its sun and block-light terms and tone-maps the
 * result, so a level-15 emitter under a fragment lands near 1.0. Composing
 * the same inputs additively and leaving them untonemapped — sun plus
 * ambient plus torch plus every analytic light in the cell — put a player
 * at 1.5–2.5× the brightness of the block under their feet: the white blob
 * on the lantern floor, and the glowing swimmer beside an underwater lamp.
 * Following the fragment program step for step keeps the object and the
 * ground it stands on in agreement under every sky and in every water.
 *
 * Skipped on purpose, because a whole object has none of the inputs: vertex
 * AO, the per-axis face shade, the bright-texture sun reduction, cone
 * lights, and the emissive bypass. Zero cluster light is an exact identity
 * through the blend, matching the shader's guarded cluster stage.
 */
export declare function composeEntityLight(s: EntityLightSample, out: Color): Color;
//# sourceMappingURL=entity-light.d.ts.map