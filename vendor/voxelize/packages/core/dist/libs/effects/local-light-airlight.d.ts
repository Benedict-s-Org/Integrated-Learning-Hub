import { Matrix4, type PerspectiveCamera, type TextureNode, Vector3 } from "three/webgpu";
import { type LocalLightAirlight } from "../../core/world/local-lights/airlight";
import type { Vec2Node, Vec4Node } from "../../core/world/shading/types";
/**
 * Lamp light in the air: along each view ray, the light the air scatters
 * toward the eye from the few local lights the camera can see, integrated
 * in closed form up to the surface the ray hits. A ray passing near a torch
 * collects warmth that thickens toward the source; a ray that ends on a
 * wall before reaching the light collects only the air in front of the
 * wall. No ray march, one node in the frame's effect chain, and an early
 * out when no member glows (daylight, no lights in view, strength 0).
 *
 * It reads the uniform set a {@link LocalLightAirlight} maintains; the
 * camera's matrices are copied on every {@link update}, since a screen pass
 * draws with its own camera, not the scene's.
 */
export declare class LocalLightAirlightEffect {
    private readonly camera;
    private readonly airlight;
    readonly uniforms: {
        inverseProjection: import("../..").ValueUniform<Matrix4>;
        cameraWorld: import("../..").ValueUniform<Matrix4>;
        cameraPosition: import("../..").ValueUniform<Vector3>;
        near: import("../..").ValueUniform<0.1>;
        far: import("../..").ValueUniform<1000>;
        skyDistance: import("../..").ValueUniform<192>;
    };
    constructor(camera: PerspectiveCamera, airlight: LocalLightAirlight, options?: {
        skyDistance?: number;
    });
    /** Copies the scene camera the effect reconstructs rays from. */
    update(): void;
    /**
     * The frame's colour with the air light added. `depth` is the scene's
     * depth texture, read at `uv` (a target uv).
     */
    apply(color: Vec4Node, depth: TextureNode, uv: Vec2Node): Vec4Node;
}
//# sourceMappingURL=local-light-airlight.d.ts.map