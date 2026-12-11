/** Browser capability check for Learning Community 3D (D7). */
export function supportsWebGL2(
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
): boolean {
  try {
    const canvas = createCanvas();
    const gl =
      canvas.getContext('webgl2') ||
      (canvas.getContext as (type: string) => RenderingContext | null)('webgl2');
    return Boolean(gl);
  } catch {
    return false;
  }
}
