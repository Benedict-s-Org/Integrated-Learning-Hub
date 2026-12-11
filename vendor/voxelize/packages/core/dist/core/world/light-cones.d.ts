import { type Color, Material, Object3D, Vector3, Vector4 } from "three/webgpu";
/**
 * Engine-side budget and falloff shaping for dynamic spot-light cones
 * (flashlights, vehicle headlights). The cone list is rebuilt every frame by
 * the game; shaders iterate a small fixed array so the cost stays flat.
 */
export declare const LIGHT_CONES: Readonly<{
    /**
     * Hard cap on simultaneous cones. Eight covers the intended loadout: the
     * local player's flashlight plus a scene's worth of mounted fixtures — or
     * nearby players' flashlights and one vehicle's two headlights. Emitters
     * beyond the budget are dropped farthest-first by the game driver. Raising
     * this is not free — the shader breaks out at the live cone count, so
     * empty scenes cost nothing extra, but every scattering cone adds
     * `scatterSamples` taps per fragment.
     */
    maxCones: 8;
    /**
     * Fixed sample count of the per-cone in-scattering estimate, spread over
     * the stretch of the view ray inside the cone (found exactly, so none land
     * outside it). Four samples there read as a continuous volumetric beam
     * without a real ray march; spread over the whole ray they streaked.
     */
    scatterSamples: 4;
    /**
     * The voxel-native look of a submerged beam's scattered shaft. It fades
     * in with the cone origin's submersion: in dry air the
     * faint glow rounded up to the first flat band and drew a hard-edged oval,
     * so a dry shaft stays smooth.
     *
     * - `scatterTexelsPerBlock`: each scatter sample is moved to the centre of
     *   the texel cell it falls in (a 1/N-block grid) before the cone is
     *   evaluated, so the shaft's edges step on the block texel grid.
     * - `scatterBands`: each cone's scattered term is rounded to this many
     *   flat levels, evenly spaced in sqrt(term / ceiling); the faintest tail
     *   rounds to zero. Off (0) by default: the flat levels drew hard rings
     *   and a ragged stepped edge across the floor, where the snapped grain
     *   alone keeps the beam voxel-native.
     * - `scatterCeiling`: the most a cone's scattered term may add, as a
     *   fraction of the cone's own colour times intensity, so a submerged
     *   beam glows murky instead of whiting out. It is also the top band.
     */
    scatterTexelsPerBlock: 16;
    scatterBands: 0;
    scatterCeiling: 0.3;
    /**
     * Wrap term of the diffuse response inside the cone, so surfaces facing
     * away from the beam still catch a rim of light instead of clipping black.
     */
    lambertWrap: 0.25;
    /** Numerical guard for angular falloff denominators. */
    minCosDelta: 0.001;
}>;
/**
 * One cone's scattered term under `style` (the shader's
 * `lightConeScatterStyled`, per channel peak), for tests and tooling.
 */
export declare function styleLightConeScatter(scatter: number, style: {
    x: number;
    y: number;
    z: number;
}): number;
/**
 * Whether a material takes the light cones per pixel. Set by everything
 * that shades with them (`lightConeShading` in shading/light-cones.ts);
 * {@link auditLightCones} reports any drawn,
 * world-lit mesh without it, so a new material cannot quietly skip the
 * beam the way a custom creature material once did.
 */
export declare function markLightConesCovered(material: Material): void;
/** Marked by whatever shades it with the cones (shading/light-cones.ts). */
export declare function isLightConesCovered(material: Material): boolean;
/**
 * Exempt a material, or an object and everything under it, from
 * {@link auditLightCones}, with the reason it should not catch a beam (the
 * sky, a full-screen pass, an overlay, FX lit on the CPU). The reason stays
 * in the code next to what it exempts, so every exemption is a decision
 * someone can read.
 */
export declare function exemptFromLightCones(target: Material | Object3D, reason: string): void;
export type LightConeAuditEntry = {
    /** Names from the scene root down to the mesh. */
    path: string;
    material: string;
};
/**
 * Every visible mesh under `root` drawn with a material that neither takes
 * the light cones nor is exempt from them. Lines, points and sprites are
 * skipped (they have no surface to light), as are instanced meshes drawing
 * no instances, self-illuminated materials and additive glows, which
 * already shine past the dark.
 */
export declare function auditLightCones(root: Object3D): LightConeAuditEntry[];
export type LightConeInput = {
    origin: Vector3;
    direction: Vector3;
    color: Color;
    intensity: number;
    /** Full outer cone angle in degrees. */
    angleDeg: number;
    /** Inner (full-brightness) cone angle as a fraction of the outer angle. */
    innerRatio: number;
    range: number;
    scatterStrength: number;
    /** 0 above water to 1 submerged; drives extinction and beam glow. */
    submersion: number;
};
/**
 * The live cones, packed four `vec4` per cone so they bind as one buffer:
 * `(origin.xyz, submersion)`, `(direction.xyz, 0)`, `(colour x intensity,
 * 0)`, `(cosOuter, 1 / (cosInner - cosOuter), range, scatterStrength)`.
 */
export type LightConeUniforms = ReturnType<typeof createLightConeUniforms>;
export declare const LIGHT_CONE_STRIDE = 4;
declare function createLightConeUniforms(): {
    coneCount: import("./shading").ValueUniform<0>;
    cones: import("./shading").ArrayUniform<Vector4, "vec4">;
};
/**
 * Owns the shared cone uniform storage. The game clears and refills it every
 * frame (`beginFrame` + `pushCone`); every material shading with these
 * uniforms (`lightConeShading`) sees the same values with zero copying.
 */
export declare class LightCones {
    readonly uniforms: LightConeUniforms;
    beginFrame(): void;
    pushCone(input: LightConeInput): boolean;
}
export {};
//# sourceMappingURL=light-cones.d.ts.map