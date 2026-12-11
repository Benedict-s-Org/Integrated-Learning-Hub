import { Object3D } from "three/webgpu";
/**
 * A lone full cube lit as the chunk mesher lights it standing in a cell, for
 * a one-voxel box that moves through the world on the chunk materials (a
 * block falling, say): every face corner's occlusion and smooth light from
 * the 26 cells round the cell it is in, the water it touches, and the
 * diagonal each face's quad splits along. Relit cell by cell as it moves, it
 * darkens as it passes into the dark exactly as a block placed in each cell
 * would, and where it comes to rest it matches the block meshed there.
 *
 * A port of the opaque full-cube case of the mesher's
 * `compute_face_ao_and_light` (`crates/mesher/src/mesher/lighting.rs`) and
 * `quad_flips` (`greedy.rs`). The mesher's
 * `a_lone_cube_in_a_lit_corner_bakes_its_pinned_corners` and the test beside
 * this file pin the same corners; change one, change both.
 */
/** The cells round the cube, by offset from it. The cube's own cell is the
 * cube: opaque and unlit, whatever the world holds there while it moves. */
export type LoneCubeNeighborhood = {
    isOpaque(dx: number, dy: number, dz: number): boolean;
    /** Sunlight, red, green, blue. */
    lights(dx: number, dy: number, dz: number): readonly [number, number, number, number];
    /** Whether the cell holds a fluid or is waterlogged. */
    isWet(dx: number, dy: number, dz: number): boolean;
};
export type LoneCubeCorner = {
    ao: number;
    light: number;
};
/**
 * The occlusion (0..3) and packed light the mesher bakes into the corner
 * of the cube at `corner` (each 0 or 1) on the face toward `dir`.
 */
export declare function loneCubeCorner(dir: readonly [number, number, number], corner: readonly [number, number, number], cells: LoneCubeNeighborhood): LoneCubeCorner;
/**
 * Whether a quad's four corners (in emission order) split along their
 * `1-2` diagonal rather than `0-3` (the mesher's `quad_flips`).
 */
export declare function loneCubeQuadFlips(aos: readonly number[], lights: readonly number[]): boolean;
/**
 * Relights every quad of a one-voxel box of a full opaque cube (its lowest
 * corner at the box's origin) as the mesher lights that cube in the cell
 * `cells` describes: the light and occlusion bits of each vertex, the
 * water-contact bit, the split of each quad and the light twist that rides
 * it. Everything else each vertex carries (tint, greedy and stack bits)
 * stays as the box was baked. Returns how many quads it relit.
 */
export declare function relightLoneCube(box: Object3D, cells: LoneCubeNeighborhood): number;
/**
 * Relights a box of full opaque cubes moving as one (a layer of blocks
 * falling, say) the way `relightLoneCube` relights one: each quad corner
 * is lit as the cube it is a corner of, in the cell `cellsAt` describes for
 * that cube's offset in the box. The neighborhood holds the box's other
 * cubes as opaque, so a face between two of them stays dark and a corner
 * beside one occludes. A greedy quad spanning several cubes is lit at its
 * corners and blends between them, as any merged face does.
 */
export declare function relightVoxelBox(box: Object3D, cellsAt: (cell: readonly [number, number, number]) => LoneCubeNeighborhood): number;
//# sourceMappingURL=lone-cube-light.d.ts.map