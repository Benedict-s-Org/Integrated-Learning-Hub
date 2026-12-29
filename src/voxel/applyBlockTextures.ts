import * as THREE from 'three/webgpu';
import { DEFAULT_BLOCKS_REGISTRY, type BlocksRegistry } from './blocks';

export const MAX_DEVICE_PIXEL_RATIO = 2;

export function getClampedPixelRatio(): number {
  const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return Math.min(Math.max(raw, 1), MAX_DEVICE_PIXEL_RATIO);
}

type BlockTextureTarget = {
  applyBlockTexture: (idOrName: number | string, faceNames: string, source: unknown) => void;
};

/**
 * Registers solid-color textures for blocks from `shared/voxel/blocks.json` so
 * `@voxelize/core` does not fall back to the magenta/black checkerboard.
 * Must be called after `world.initialize()`.
 */
export function applyDefaultBlockTextures(
  world: BlockTextureTarget,
  registry: BlocksRegistry = DEFAULT_BLOCKS_REGISTRY,
): number {
  let applied = 0;
  for (const block of registry.blocks) {
    if (!block.color) continue;
    const rgbHex = /^#[0-9a-fA-F]{8}$/.test(block.color) ? block.color.slice(0, 7) : block.color;
    try {
      world.applyBlockTexture(block.id, '*', new THREE.Color(rgbHex));
      applied += 1;
    } catch {
      // Skip blocks not present in the active server registry.
    }
  }
  return applied;
}

type MaybeWebGPURenderer = {
  backend?: {
    device?: {
      lost?: Promise<{ message?: string; reason?: string }>;
    };
  };
};

/**
 * Watches both WebGL context loss and WebGPU device loss so the UI can stop
 * rendering and surface an error instead of staying in `ready`.
 */
export function attachGpuLossListeners(
  canvas: HTMLCanvasElement,
  renderer: MaybeWebGPURenderer | null | undefined,
  onLost: (reason: string) => void,
): () => void {
  let active = true;

  const handleWebGLContextLost = (event: Event) => {
    event.preventDefault();
    if (!active) return;
    onLost('WebGL graphics context was lost. Close extra tabs and reload.');
  };

  canvas.addEventListener('webglcontextlost', handleWebGLContextLost);

  const lostPromise = renderer?.backend?.device?.lost;
  if (lostPromise && typeof lostPromise.then === 'function') {
    void lostPromise.then((info) => {
      if (!active) return;
      const detail = info?.message?.trim() || info?.reason || 'device lost';
      onLost(`WebGPU graphics device was lost (${detail}). Close extra tabs and reload.`);
    });
  }

  return () => {
    active = false;
    canvas.removeEventListener('webglcontextlost', handleWebGLContextLost);
  };
}
