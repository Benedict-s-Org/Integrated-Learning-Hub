import { describe, expect, it, vi } from 'vitest';
import { createVoxelClient, type VoxelTestEngine } from './createVoxelClient';
import type { LcDeniedPayload } from './deniedToast';

describe('createVoxelClient lc:denied', () => {
  it('reverts local prediction and emits denied', async () => {
    const deniedHandlers = new Map<string, Array<(payload: unknown) => void>>();
    const updateVoxel = vi.fn();

    const events = {
      on: (name: string, handler: (payload: unknown) => void) => {
        const list = deniedHandlers.get(name) ?? [];
        list.push(handler);
        deniedHandlers.set(name, list);
      },
      off: vi.fn(),
    };

    const network: VoxelTestEngine['network'] = {
      disconnect: vi.fn(),
      connect: vi.fn(),
      join: vi.fn(),
      register: vi.fn(),
    };
    network.connect = vi.fn(async () => network);
    network.join = vi.fn(async () => network);

    const client = createVoxelClient({
      fetchTicket: async () => ({
        ticket: 't',
        wsUrl: 'ws://x',
        world: 'lc-mvp',
        expiresAt: '2099-01-01T00:00:00Z',
      }),
      __testEngine: {
        network,
        controls: {
          unlock: vi.fn(),
          connect: vi.fn(() => () => undefined),
          object: { position: { x: 0, y: 0, z: 0 } },
        },
        world: {
          isInitialized: true,
          renderRadius: 6,
          traverse: vi.fn(),
          dispose: vi.fn(),
          initialize: vi.fn(async () => undefined),
          updateVoxel,
        },
        renderer: {
          dispose: vi.fn(),
          forceContextLoss: vi.fn(),
          domElement: document.createElement('canvas'),
        },
        camera: {
          aspect: 1,
          updateProjectionMatrix: vi.fn(),
          getWorldDirection: vi.fn(),
        },
        events,
        requestAnimationFrame: vi.fn(() => 1),
        cancelAnimationFrame: vi.fn(),
      },
    });

    const seen: LcDeniedPayload[] = [];
    client.on('denied', (payload) => seen.push(payload));

    const host = document.createElement('div');
    document.body.appendChild(host);
    await client.start(host);

    expect(network.register).toHaveBeenCalledWith(events);

    const handlers = deniedHandlers.get('lc:denied') ?? [];
    expect(handlers.length).toBe(1);
    handlers[0]({
      type: 'lc:denied',
      code: 'not_owner',
      message: 'Not your block',
      pos: [1, 2, 3],
      prev: 0,
    });

    expect(updateVoxel).toHaveBeenCalledWith(1, 2, 3, 0, { source: 'server' });
    expect(seen).toEqual([
      {
        type: 'lc:denied',
        code: 'not_owner',
        message: 'Not your block',
        pos: [1, 2, 3],
        prev: 0,
      },
    ]);

    client.dispose();
  });
});
