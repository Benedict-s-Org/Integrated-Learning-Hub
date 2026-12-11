import type { Texture } from "three/webgpu";
/**
 * Writes rows `startRow .. startRow + rowCount` of `texture` from `data`,
 * its full CPU array (`bytesPerTexel` bytes per texel, rows `width` texels
 * wide, unflipped).
 */
export declare function writeTextureRows(renderer: unknown, texture: Texture, data: ArrayBufferView, width: number, bytesPerTexel: number, startRow: number, rowCount: number): boolean;
/**
 * Copies `image` into `texture` at texel (x, y), flipped as the texture's
 * own upload flips, its alpha premultiplied as the texture's is.
 */
export declare function writeTextureImage(renderer: unknown, texture: Texture, image: CanvasImageSource | OffscreenCanvas, x: number, y: number, width: number, height: number): boolean;
/** Rebuilds a resident texture's mip chain from its level 0. */
export declare function regenerateMipmaps(renderer: unknown, texture: Texture): boolean;
//# sourceMappingURL=gpu-texture-writes.d.ts.map