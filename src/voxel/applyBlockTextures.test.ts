import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  applyDefaultBlockTextures,
  attachGpuLossListeners,
  getClampedPixelRatio,
  MAX_DEVICE_PIXEL_RATIO,
} from './applyBlockTextures';
import { DEFAULT_BLOCKS_REGISTRY } from './blocks';

describe('applyBlockTextures', () => {
  const originalDpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');

  afterEach(() => {
    if (originalDpr) {
      Object.defineProperty(window, 'devicePixelRatio', originalDpr);
    }
  });

  it('registers solid-color textures for all shared blocks', () => {
    const applyBlockTexture = vi.fn();
    const count = applyDefaultBlockTextures({ applyBlockTexture }, DEFAULT_BLOCKS_REGISTRY);
    const expected = DEFAULT_BLOCKS_REGISTRY.blocks.filter((b) => Boolean(b.color)).length;
    expect(count).toBe(expected);
    expect(applyBlockTexture).toHaveBeenCalledTimes(expected);
    expect(applyBlockTexture.mock.calls[0]?.[1]).toBe('*');
  });

  it('skips blocks that throw during registration', () => {
    const applyBlockTexture = vi.fn((id: number | string) => {
      if (id === 1) throw new Error('missing block');
    });
    const count = applyDefaultBlockTextures(
      { applyBlockTexture },
      {
        schema: 1,
        blocks: [
          {
            id: 1,
            name: 'missing',
            label: 'Missing',
            color: '#112233',
            studentPlace: true,
            studentBreak: 'own',
            adminOnly: false,
          },
          {
            id: 2,
            name: 'grass',
            label: 'Grass',
            color: '#44aa55',
            studentPlace: true,
            studentBreak: 'own',
            adminOnly: false,
          },
        ],
      },
    );
    expect(count).toBe(1);
  });

  it('caps devicePixelRatio at MAX_DEVICE_PIXEL_RATIO', () => {
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 3.5 });
    expect(getClampedPixelRatio()).toBe(MAX_DEVICE_PIXEL_RATIO);
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 1.5 });
    expect(getClampedPixelRatio()).toBe(1.5);
  });

  it('notifies on webglcontextlost and WebGPU device.lost until cleaned up', async () => {
    const canvas = document.createElement('canvas');
    const onLost = vi.fn();
    let resolveLost!: (info: { message?: string; reason?: string }) => void;
    const lost = new Promise<{ message?: string; reason?: string }>((resolve) => {
      resolveLost = resolve;
    });

    const cleanup = attachGpuLossListeners(canvas, { backend: { device: { lost } } }, onLost);

    const event = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onLost).toHaveBeenCalledTimes(1);

    resolveLost({ reason: 'destroyed', message: 'GPU reset' });
    await Promise.resolve();
    expect(onLost).toHaveBeenCalledTimes(2);
    expect(onLost.mock.calls[1]?.[0]).toContain('GPU reset');

    cleanup();
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    expect(onLost).toHaveBeenCalledTimes(2);
  });
});
