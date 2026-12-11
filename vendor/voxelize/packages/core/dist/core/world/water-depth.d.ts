import { BufferGeometry, type Camera, Mesh, type Renderer, type Texture, Vector2 } from "three/webgpu";
import { type ChunkMaterial } from "./chunk-materials";
/** The uniforms every chunk material shares with the pass. */
export type WaterDepthUniforms = {
    waterDepth: {
        value: Texture;
    };
    waterDepthState: {
        value: number;
    };
    /** The size of the target the panes draw into, to turn pixels into UVs. */
    waterDepthViewport: {
        value: Vector2;
    };
    /** The camera's near and far planes, to compare depths as distances. */
    waterDepthClip: {
        value: Vector2;
    };
    /**
     * Behind each pixel, the nearest place the water held by a window ends:
     * its back faces (the far wall, the surface from below) near every
     * section of water with a pane face in view. Read by the window's own
     * fragments for the run of water they show.
     */
    waterExitDepth: {
        value: Texture;
    };
    waterExitReady: {
        value: number;
    };
};
/** Where a chunk mesh's section sits, in sections. */
export type SectionCoords = [cx: number, level: number, cz: number];
/** Whether a water mesh has a face against a window. */
export declare function holdsPaneFaces(geometry: BufferGeometry): boolean;
/** {@link holdsPaneFaces} for a geometry's packed light words. */
export declare function lightsHoldPaneFaces(lights: ArrayLike<number>): boolean;
/**
 * The sections whose water can stand between the camera and a pane: the
 * pane's own and every one around it. Water that is not touching a pane's
 * section can only be in front of it through air the pane looks out of,
 * which leaves the pane in front of that water on screen.
 */
export declare function sectionsAround([cx, level, cz]: SectionCoords): string[];
/**
 * The draw ranges a pane mesh and its lifted child take for a render: the
 * mesh (before the water) keeps what is behind it and the child (after the
 * water) the rest. With nothing drawn, every fragment counts as behind and
 * the child draws nothing; with no water near, the mesh does.
 */
export declare function paneDrawCounts(state: number): {
    pane: number;
    lifted: number;
};
/**
 * Which side of the water each blended see-through fragment draws on,
 * decided per pixel.
 *
 * Water writes no depth and composites a copy of everything drawn before it
 * as its refraction, so a pane fragment behind the nearest water face has to
 * draw before the water, inside that copy, and one in front of it after the
 * water, or the water paints over it. Which one a face is depends on where
 * the camera stands: the floor of a glass tunnel under a pool is behind the
 * surface seen from above and in front of the water seen from inside the
 * tunnel, so no answer per face holds.
 *
 * Before the frame, `render` draws the depth of the water near the panes in
 * view into a texture, with the water's own vertex shader so the waves
 * match. Every pane mesh then draws twice from the same buffers: itself,
 * before the water, keeping the fragments behind that depth, and its lifted
 * child, after the water, keeping the rest. A material fork per side carries
 * the test, so neither draw changes a uniform mid-frame.
 */
export declare class WaterDepthPass {
    private readonly uniforms;
    private readonly sectionOf;
    private readonly scene;
    /** Each water mesh's stand-in in the depth scene, by section. */
    private readonly water;
    private readonly panes;
    /**
     * GPU-drawn water (`gpu-terrain-bucket.ts`): every section of a fluid in
     * one mesh, whose stand-in shares its geometry and culls it for this
     * pass's camera before drawing. Its sections hold no pane faces (those
     * keep their own meshes, and the exit pass with them).
     */
    private readonly buckets;
    private readonly depthMaterials;
    private readonly exitMaterials;
    /** Per section, how many of its water meshes have a face against a window. */
    private readonly windowed;
    /** Every section around a windowed one; rebuilt when `windowed` changes. */
    private exitSections;
    private readonly forks;
    private target;
    private exitTarget;
    private drawnCamera;
    private readonly drawnView;
    private readonly drawnProjection;
    private checkedFrame;
    private shown;
    private readonly frustum;
    private readonly viewProjection;
    private readonly size;
    private readonly near;
    constructor(uniforms: WaterDepthUniforms, sectionOf: (mesh: Mesh) => SectionCoords);
    /** A water mesh: its depth is drawn while a pane near it is in view. */
    addWater(mesh: Mesh): void;
    /** A GPU-drawn fluid's mesh; `cull` packs its sections for a camera. */
    addGpuWater(mesh: Mesh, cull: (renderer: Renderer, camera: Camera) => void): void;
    removeGpuWater(mesh: Mesh): void;
    /**
     * A blended see-through mesh: it takes the fork that keeps what is behind
     * the water, and a child that draws the rest after the water. Returns the
     * child.
     */
    addPane(mesh: Mesh): Mesh;
    /** The child that draws `mesh`'s part in front of the water, if a pane. */
    liftedOf(mesh: Mesh): Mesh | null;
    /**
     * Before a pane mesh draws: which of its two draws run. Checks once a
     * render that the depth was drawn for this very camera; for another
     * camera, or one that has moved since, every pane falls back to drawing
     * before the water.
     */
    prepareDraw(renderer: Renderer, camera: Camera, mesh: Mesh, lifted: Mesh): void;
    /** The depth drawn by the last {@link render}, while it holds water. */
    get depthTexture(): Texture | null;
    /**
     * Draws the depth of the water near the panes in view (`"panes"`), or of
     * all the water in view (`"all"`), for `camera`. Call it once a frame,
     * before the scene renders with that camera.
     */
    render(renderer: Renderer, camera: Camera, scope?: "panes" | "all"): void;
    /**
     * Where the water held by the windows in view ends behind each pixel: the
     * nearest back face of the water around every section with a pane face.
     * A ray in through a window leaves through one of them (the far wall,
     * the surface from below) unless something in the tank stops it first,
     * which the frame's own depth answers. Water with no window near draws
     * nothing here, so an open sea costs no second pass.
     */
    private renderExit;
    /**
     * Links the depth programs of every fluid in `fluids` before any of its
     * water is in the scene. A stand-in's material is made when its first
     * water mesh arrives, so a fluid first met in play (a lava lake the
     * player walks up to) linked its two programs in that frame, and the
     * GPU process's link held up the frame's next upload for 150-250 ms.
     * Compiled the way {@link render} draws them: against this pass's own
     * scene (no lights, no fog) with a render target bound.
     */
    compileFor(renderer: Renderer, camera: Camera, fluids: Iterable<ChunkMaterial>): Promise<void>;
    dispose(): void;
    private checkRender;
    private targetOfSize;
    private exitTargetOfSize;
    /**
     * The water's own vertex shader (its waves move the surface) over a
     * fragment stage that writes nothing but depth. Both sides: the nearest
     * water face is the surface's top from above and its underside from
     * below, where the water itself draws back faces.
     */
    private depthMaterialFor;
    /** {@link depthMaterialFor}, drawing only the water's back faces. */
    private exitMaterialFor;
    private forksOf;
}
//# sourceMappingURL=water-depth.d.ts.map