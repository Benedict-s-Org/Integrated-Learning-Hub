/**
 * A tileable caustic web (after Dave Hoskins' water caustic): bright where
 * an iterated warp's focus lines meet, repeating every three blocks. Shared
 * by the seabed caustics, the surface underside and the client's light
 * shafts, so all show one pattern on one clock. Returns 0..1.
 */
export declare const waterCausticWeb: import("three/tsl").FnNode<[import("three").Vector2 | import("three/webgpu").Node<"vec2">, number | import("three/webgpu").Node<"float"> | import("three/webgpu").Node<"uint">], import("three/webgpu").Node<"float">>;
//# sourceMappingURL=water-caustics.d.ts.map