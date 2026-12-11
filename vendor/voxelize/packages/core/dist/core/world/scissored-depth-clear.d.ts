import { type Renderer, type RenderTarget } from "three/webgpu";
/**
 * Clears the depth of the bound render target inside its viewport only.
 *
 * A WebGPU clear is a render pass's load op: `renderer.clear()` and
 * `autoClear` both wipe the whole attachment, whatever the scissor (WebGL's
 * `gl.clear` stopped at the scissor box). A target that keeps several
 * cells, each redrawn on its own (a shadow atlas), clears a cell by drawing
 * over it instead: a full-screen quad, which the target's viewport and
 * scissor confine to the cell, writing the clear depth everywhere it lands
 * and no colour.
 */
export declare class ScissoredDepthClear {
    private readonly depth;
    private readonly material;
    private readonly quad;
    private readonly prepared;
    constructor();
    /**
     * Builds the quad's pipeline for targets in `target`'s formats ahead of
     * its first clear, which would otherwise build it in the frame (and the
     * frames a pipeline takes draw no clear). Once per renderer.
     */
    prepare(renderer: Renderer, target: RenderTarget): Promise<void>;
    /** Clears the depth under the bound target's viewport to the clear depth. */
    clear(renderer: Renderer): void;
    dispose(): void;
}
//# sourceMappingURL=scissored-depth-clear.d.ts.map