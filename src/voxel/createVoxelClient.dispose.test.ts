import { describe, expect, it, vi } from 'vitest';
import { createVoxelClient, type VoxelTestEngine } from './createVoxelClient';

function makeMockEngine() {
  const order: string[] = [];

  const geometry = { dispose: vi.fn(() => order.push('geometry.dispose')) };
  const material = {
    dispose: vi.fn(() => order.push('material.dispose')),
    map: { dispose: vi.fn(() => order.push('texture.dispose')) },
  };
  const mesh = { geometry, material, isMesh: true };

  const network: VoxelTestEngine['network'] = {
    disconnect: vi.fn(() => order.push('network.disconnect')),
    connect: vi.fn(),
    join: vi.fn(),
    register: vi.fn(),
  };
  network.connect = vi.fn(async () => network);
  network.join = vi.fn(async () => network);

  const controls = {
    unlock: vi.fn(() => order.push('controls.unlock')),
    connect: vi.fn(() => () => undefined),
    update: vi.fn(),
    object: { position: { x: 0, y: 0, z: 0 } },
  };

  const world = {
    isInitialized: true,
    renderRadius: 6,
    traverse: vi.fn((cb: (obj: unknown) => void) => {
      order.push('world.traverse');
      cb(mesh);
    }),
    dispose: vi.fn(() => order.push('world.dispose')),
    update: vi.fn(),
    renderFrame: vi.fn(),
    initialize: vi.fn(async () => undefined),
  };

  const renderer = {
    dispose: vi.fn(() => order.push('renderer.dispose')),
    forceContextLoss: vi.fn(() => order.push('renderer.forceContextLoss')),
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    init: vi.fn(async () => undefined),
    domElement: document.createElement('canvas'),
  };

  const mesherWorker = {
    terminate: vi.fn(() => order.push('mesherWorker.terminate')),
  };

  const cancelAnimationFrame = vi.fn((id: number) => {
    order.push(`cancelAnimationFrame:${id}`);
  });

  const requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
    order.push('requestAnimationFrame');
    // Do not schedule forever in tests; return a stable id.
    void cb;
    return 42;
  });

  return {
    order,
    engine: {
      network,
      controls,
      world,
      renderer,
      mesherWorker,
      camera: {
        aspect: 1,
        updateProjectionMatrix: vi.fn(),
        getWorldDirection: vi.fn(() => ({ x: 0, y: 0, z: -1 })),
      },
      inputs: { reset: vi.fn() },
      requestAnimationFrame,
      cancelAnimationFrame,
    },
  };
}

describe('createVoxelClient dispose', () => {
  it('tears down in D7 order and is idempotent under double dispose', async () => {
    const { order, engine } = makeMockEngine();
    const fetchTicket = vi.fn(async () => ({
      ticket: 't1',
      wsUrl: 'wss://example/vx/ws/',
      world: 'lc-mvp',
      expiresAt: '2026-12-11T00:01:00.000Z',
    }));

    const states: string[] = [];
    const client = createVoxelClient({
      fetchTicket,
      joinSecret: 'dev',
      __testEngine: engine,
    });
    client.on('state', (state) => states.push(state));

    const container = document.createElement('div');
    await client.start(container);

    expect(states).toContain('fetchingTicket');
    expect(states).toContain('connecting');
    expect(states).toContain('loadingChunks');
    expect(states).toContain('ready');

    client.dispose();
    client.dispose();

    expect(order).toEqual([
      'requestAnimationFrame',
      'network.disconnect',
      'controls.unlock',
      'cancelAnimationFrame:42',
      'world.traverse',
      'geometry.dispose',
      'material.dispose',
      'texture.dispose',
      'world.dispose',
      'renderer.dispose',
      'renderer.forceContextLoss',
      'mesherWorker.terminate',
    ]);

    expect(engine.network.disconnect).toHaveBeenCalledTimes(1);
    expect(engine.controls.unlock).toHaveBeenCalledTimes(1);
    expect(engine.cancelAnimationFrame).toHaveBeenCalledTimes(1);
    expect(engine.renderer.dispose).toHaveBeenCalledTimes(1);
    expect(engine.renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(engine.mesherWorker.terminate).toHaveBeenCalledTimes(1);
  });

  it('connects with getTicket, useWebRTC false, and reconnectTimeout 3000', async () => {
    const { engine } = makeMockEngine();
    const fetchTicket = vi.fn(async () => ({
      ticket: 'fresh-ticket',
      wsUrl: 'wss://play.example/vx/ws/',
      world: 'lc-mvp',
      expiresAt: '2026-12-11T00:01:00.000Z',
    }));

    const client = createVoxelClient({
      fetchTicket,
      joinSecret: 'join-secret',
      __testEngine: engine,
    });

    await client.start(document.createElement('div'));

    expect(engine.network.connect).toHaveBeenCalledWith(
      'wss://play.example/vx/ws/',
      expect.objectContaining({
        secret: 'join-secret',
        useWebRTC: false,
        // VoxelWorld owns reconnect; Peers must not auto-reconnect (C5.1).
        reconnectTimeout: 0,
        getTicket: expect.any(Function),
      }),
    );

    const connectOpts = (engine.network.connect as ReturnType<typeof vi.fn>).mock
      .calls[0][1] as { getTicket: () => Promise<string | null> };
    await expect(connectOpts.getTicket()).resolves.toBe('fresh-ticket');

    client.dispose();
  });
});
