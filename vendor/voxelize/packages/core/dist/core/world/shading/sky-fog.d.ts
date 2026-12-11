import type { ChunkUniforms, ShaderLightingUniforms } from "./chunk-uniforms";
import type { FloatNode, Vec2Node, Vec3Node } from "./types";
/** The inputs every fogged surface reads: the chunk set and the beam. */
export type SkyFogInputs = Pick<ChunkUniforms, "fogColor" | "fogNear" | "fogFar" | "fogHeightOrigin" | "fogHeightDensity" | "fogVerticalBlend" | "aerialHaze" | "skyFogTopColor" | "skyFogMiddleColor" | "skyFogBottomColor" | "skyFogOffset" | "skyFogVoidOffset" | "skyFogExponent" | "skyFogExponent2" | "skyFogDimension" | "skyFogStrength" | "skyGlowSunDirection" | "skyGlowColor" | "skySunHaloColor" | "skyMoonHaloColor" | "skySunDiscColor" | "skyMoonDiscColor" | "skyDiscRadii" | "skyMoonFace" | "cameraSubmersion" | "cameraWaterPlaneY" | "underwaterAmbient" | "underwaterViewScale"> & Pick<ShaderLightingUniforms, "directSunlight">;
/** The sky's own light: its glow toward the sun and moon, and their discs. */
export type SkyGlowInputs = Pick<SkyFogInputs, "skyGlowSunDirection" | "skyGlowColor" | "skySunHaloColor" | "skyMoonHaloColor" | "skySunDiscColor" | "skyMoonDiscColor" | "skyDiscRadii" | "skyMoonFace" | "directSunlight">;
/**
 * How much of the moon's face is lit at a point on its disc: 0 in shadow,
 * 1 in light. The disc is shaded as the sphere it stands for, so the
 * terminator is the ellipse a real moon shows and a crescent has horns.
 * `across` is the point's offset across the terminator in disc radii, and
 * `mu` the cosine of its angle off the centre of the face (1 at the centre,
 * 0 at the limb). `phase` is the light's direction in that frame, (across,
 * toward the eye): (0, 1) a full moon, (0, -1) a new one, (1, 0) the
 * positive half lit. A host that draws the moon shades it with this, and so
 * does the fog that carries the moon, so the two never disagree.
 */
export declare const moonPhaseLit: (across: FloatNode, mu: FloatNode, phase: Vec2Node) => FloatNode;
/**
 * One texel of a moon drawn in pixels, decided at the texel's centre `q`
 * (in disc radii) and held across it: `inside` the disc or not, `lit` or
 * in shadow, with no shades between. `mu` is the cosine of the centre's
 * angle off the face. Texel `k` of a face `n` texels across has its centre
 * at `(k + 0.5) / (n / 2)`, counted from the middle of the face. As with
 * {@link moonPhaseLit}, the host's moon and the fog's are both made of
 * this, texel for texel.
 */
export declare const moonTexelFace: (q: Vec2Node, phase: Vec2Node) => {
    inside: FloatNode;
    lit: FloatNode;
    mu: FloatNode;
};
/**
 * The sky's own light along a unit ray. The sky dome draws it and every
 * fogged surface tints toward it, so a ridge hazed into a sunset glows
 * exactly like the sky behind it.
 */
export declare function skyGlow(u: SkyGlowInputs): {
    glow: (ray: Vec3Node) => Vec3Node;
    discs: (ray: Vec3Node) => Vec3Node;
};
/** The sky's fog over one world's uniforms: its glow, gradient and haze. */
export declare function skyFog(u: SkyFogInputs): {
    glow: (ray: Vec3Node) => Vec3Node;
    discs: (ray: Vec3Node) => Vec3Node;
    dome: (ray: Vec3Node) => Vec3Node;
    fogFactor: (worldPosition: Vec3Node, flatDistance?: FloatNode) => FloatNode;
    fogTint: (ray: Vec3Node, withGlow: boolean) => Vec3Node;
    haze: (color: Vec3Node, ray: Vec3Node, factor: FloatNode, isSolid?: boolean) => Vec3Node;
    underwater: (color: Vec3Node, worldPosition: Vec3Node, isEmission?: boolean) => Vec3Node;
    air: (worldPosition: Vec3Node, reveal: FloatNode, flatDistance?: FloatNode) => FloatNode;
    apply: (color: Vec3Node, worldPosition: Vec3Node, reveal: FloatNode, isEmission?: boolean, flatDistance?: FloatNode, isSolid?: boolean) => Vec3Node;
};
export type SkyFogShading = ReturnType<typeof skyFog>;
/** The inputs of the fog the camera looks through under water. */
export type UnderwaterFogInputs = {
    cameraSubmersion: FloatNode;
    cameraWaterPlaneY: FloatNode;
    underwaterAmbient: Vec3Node;
    underwaterViewScale: FloatNode;
};
/**
 * Per-channel (Beer-Lambert) fog along the camera's underwater view path,
 * clamped at the waterline plane so geometry above the surface only takes
 * the submerged segment. Emission loses light along the ray but gains no
 * ambient water light. Mixed in by the camera's submersion, so dry it is
 * the colour unchanged.
 */
export declare function underwaterFog(u: UnderwaterFogInputs): (color: Vec3Node, worldPosition: Vec3Node, isEmission?: boolean) => Vec3Node;
/**
 * The world's fog as a scene fog node (`Scene.fogNode`): every node
 * material in the world that leaves `fog` on (the default) takes the same
 * sky fog and camera water the chunks wear, after its own shading. Additive
 * materials only fade, adding no fog colour. Materials that apply the fog
 * themselves (chunks, entity pools, the sky) turn `fog` off.
 */
export declare function worldFogNode(u: SkyFogInputs): import("three/webgpu").JoinNode<"vec4">;
//# sourceMappingURL=sky-fog.d.ts.map