import { type Renderer, type RenderTarget, type Texture } from "three/webgpu";
/** The inputs the copy writes for the chunk materials. */
export type SceneDepthUniforms = {
    sceneDepth: {
        value: Texture;
    };
    sceneDepthReady: {
        value: number;
    };
};
/**
 * Why a frame's depth could not be copied, or null when it can be: a copy
 * reads the depth attachment of the target the scene draws into, which the
 * canvas keeps to itself, a multisampled target keeps per sample, and
 * WebGPU copies only from a 32-bit float depth (never `depth24plus`).
 */
export declare function sceneDepthSkipReason(source: RenderTarget | null): "canvas" | "no-depth-texture" | "multisampled" | "not-copyable" | null;
/**
 * A copy of the scene's depth as the water starts to draw. A tank window fogs
 * the run of water between itself and the first thing behind it, and a
 * surface hazes by how far under it that thing lies; its depth is in this
 * copy.
 *
 * The water cannot read the scene target's own depth texture: while the
 * water draws, that texture is the depth attachment of the bound target
 * (the scene's, or with order-independent transparency the accumulation,
 * which shares it), and sampling it there is a feedback loop. So it is
 * copied once a frame: from inside the render when the copy is asked for
 * mid-pass (three ends the pass, copies, and resumes it), else texture to
 * texture, after what the passes so far submitted.
 */
export declare class SceneDepthCopy {
    private readonly uniforms;
    private copy;
    private copiedFrame;
    constructor(uniforms: SceneDepthUniforms);
    /**
     * Copies the depth of `source`, the target bound right now, unless this
     * frame already copied it.
     */
    capture(renderer: Renderer, source: RenderTarget | null): void;
    skip(): void;
    dispose(): void;
    private copyFor;
}
//# sourceMappingURL=scene-depth-copy.d.ts.map