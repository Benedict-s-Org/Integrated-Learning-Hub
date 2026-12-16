import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MutableRefObject } from 'react';
import { VoxelWorld } from './VoxelWorld';
import type { VoxelClient, VoxelClientEventMap } from './createVoxelClient';
import { VoxelTicketError } from '@/services/voxelTicketService';
import type { LcDeniedPayload } from './deniedToast';
import { DEFAULT_BLOCKS_REGISTRY } from './blocks';

function makeMockClient(overrides?: {
  startImpl?: (container: HTMLElement) => Promise<void>;
}): {
  client: VoxelClient;
  dispose: ReturnType<typeof vi.fn>;
  emit: <K extends keyof VoxelClientEventMap>(event: K, payload: VoxelClientEventMap[K]) => void;
} {
  const listeners: {
    [K in keyof VoxelClientEventMap]: Set<(payload: VoxelClientEventMap[K]) => void>;
  } = {
    state: new Set(),
    chunkProgress: new Set(),
    error: new Set(),
    denied: new Set(),
    close: new Set(),
  };

  const emit = <K extends keyof VoxelClientEventMap>(
    event: K,
    payload: VoxelClientEventMap[K],
  ) => {
    for (const cb of listeners[event]) cb(payload);
  };

  const dispose = vi.fn();

  const client: VoxelClient = {
    start: overrides?.startImpl ?? (async (container) => {
      const canvas = document.createElement('canvas');
      container.appendChild(canvas);
      emit('state', 'fetchingTicket');
      emit('state', 'connecting');
      emit('state', 'loadingChunks');
      emit('chunkProgress', { loaded: 1, total: 4 });
      emit('state', 'ready');
    }),
    dispose,
    on: (event, cb) => {
      listeners[event].add(cb);
      return () => listeners[event].delete(cb);
    },
    debug: {
      updateVoxel: vi.fn(),
      peerCount: () => 0,
      isDisposed: () => false,
      hasLiveSocket: () => false,
      getClientId: () => null,
    },
  };

  return { client, dispose, emit };
}

describe('VoxelWorld', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'requestPointerLock', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      configurable: true,
      value: vi.fn(async () => undefined),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows WebGL2 unsupported message when check fails', () => {
    render(<VoxelWorld checkWebGL2={() => false} createClient={() => makeMockClient().client} />);
    expect(
      screen.getByText('Your browser does not support 3D (WebGL2).'),
    ).toBeInTheDocument();
  });

  it('shows Enter World and starts client on gesture', async () => {
    const { client } = makeMockClient();
    const createClient = vi.fn(() => client);

    const { unmount } = render(
      <VoxelWorld
        checkWebGL2={() => true}
        createClient={createClient}
        fetchTicket={async () => ({
          ticket: 't',
          wsUrl: 'ws://localhost/vx/ws/',
          world: 'lc-mvp',
          expiresAt: new Date().toISOString(),
        })}
      />,
    );

    expect(screen.getByRole('button', { name: 'Enter World' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enter World' }));

    await waitFor(() => {
      expect(createClient).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByTestId('voxel-world')).toHaveAttribute('data-phase', 'ready');
    });
    expect(screen.getByTestId('voxel-hotbar')).toBeInTheDocument();
    expect(screen.getByTestId('voxel-crosshair')).toBeInTheDocument();
    expect(screen.getByTestId('voxel-zone-indicator')).toBeInTheDocument();

    // hotbar 1–9 from blocks registry
    for (let i = 1; i <= 9; i++) {
      expect(screen.getByTestId(`voxel-hotbar-slot-${i}`)).toBeInTheDocument();
    }
    expect(DEFAULT_BLOCKS_REGISTRY.blocks.filter((b) => b.hotbar === 1)[0]?.label).toBe('Dirt');
    unmount();
  });

  it('disposes client on unmount (idempotent)', async () => {
    const { client, dispose } = makeMockClient();
    const { unmount } = render(
      <VoxelWorld
        checkWebGL2={() => true}
        createClient={() => client}
        fetchTicket={async () => ({
          ticket: 't',
          wsUrl: 'ws://x',
          world: 'lc-mvp',
          expiresAt: '2099-01-01T00:00:00Z',
        })}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enter World' }));
    await waitFor(() => expect(screen.getByTestId('voxel-world')).toHaveAttribute('data-phase', 'ready'));

    unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
    // Client dispose itself is idempotent; calling again must not throw
    expect(() => client.dispose()).not.toThrow();
  });

  it('maps 403 ticket errors to denied overlay', async () => {
    render(
      <VoxelWorld
        checkWebGL2={() => true}
        createClient={() =>
          makeMockClient({
            startImpl: async () => {
              throw new VoxelTicketError(
                403,
                "You don't have access to the Learning Community yet. Ask your teacher.",
                { code: 'no_access' },
              );
            },
          }).client
        }
        fetchTicket={async () => {
          throw new VoxelTicketError(
            403,
            "You don't have access to the Learning Community yet. Ask your teacher.",
            { code: 'no_access' },
          );
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enter World' }));
    await waitFor(() => {
      expect(screen.getByTestId('voxel-world')).toHaveAttribute('data-phase', 'error');
      expect(screen.getByTestId('voxel-world')).toHaveAttribute('data-error-kind', 'denied');
    });
    expect(
      screen.getByText("You don't have access to the Learning Community yet. Ask your teacher."),
    ).toBeInTheDocument();
  });

  it('shows replaced overlay on close 4001 without auto-reconnect', async () => {
    const closeHandlerRef: MutableRefObject<((code: number, reason?: string) => void) | null> = {
      current: null,
    };

    render(
      <VoxelWorld
        checkWebGL2={() => true}
        createClient={() => makeMockClient().client}
        fetchTicket={async () => ({
          ticket: 't',
          wsUrl: 'ws://x',
          world: 'lc-mvp',
          expiresAt: '2099-01-01T00:00:00Z',
        })}
        closeHandlerRef={closeHandlerRef}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enter World' }));
    await waitFor(() => expect(closeHandlerRef.current).toBeTruthy());
    await waitFor(() =>
      expect(screen.getByTestId('voxel-world')).toHaveAttribute('data-phase', 'ready'),
    );

    act(() => {
      closeHandlerRef.current?.(4001);
    });

    expect(screen.getByText('You opened the world in another tab.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reconnect here' })).toBeInTheDocument();
  });

  it('shows kicked overlay on close 4002', async () => {
    const closeHandlerRef: MutableRefObject<((code: number, reason?: string) => void) | null> = {
      current: null,
    };

    render(
      <VoxelWorld
        checkWebGL2={() => true}
        createClient={() => makeMockClient().client}
        fetchTicket={async () => ({
          ticket: 't',
          wsUrl: 'ws://x',
          world: 'lc-mvp',
          expiresAt: '2099-01-01T00:00:00Z',
        })}
        closeHandlerRef={closeHandlerRef}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enter World' }));
    await waitFor(() => expect(closeHandlerRef.current).toBeTruthy());
    await waitFor(() =>
      expect(screen.getByTestId('voxel-world')).toHaveAttribute('data-phase', 'ready'),
    );

    act(() => {
      closeHandlerRef.current?.(4002, 'griefing');
    });

    expect(
      screen.getByText(/You were removed from the world by a teacher\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rejoin' })).toBeInTheDocument();
  });

  it('dedupes lc:denied toasts per code within 1s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const deniedHandlerRef: MutableRefObject<((payload: LcDeniedPayload) => void) | null> = {
      current: null,
    };

    render(
      <VoxelWorld
        checkWebGL2={() => true}
        createClient={() => makeMockClient().client}
        fetchTicket={async () => ({
          ticket: 't',
          wsUrl: 'ws://x',
          world: 'lc-mvp',
          expiresAt: '2099-01-01T00:00:00Z',
        })}
        deniedHandlerRef={deniedHandlerRef}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enter World' }));
    await waitFor(() => expect(deniedHandlerRef.current).toBeTruthy());

    act(() => {
      deniedHandlerRef.current?.({ code: 'not_owner', message: 'Not your block' });
      deniedHandlerRef.current?.({ code: 'not_owner', message: 'Not your block' });
      deniedHandlerRef.current?.({ code: 'protected' });
    });

    expect(screen.getAllByTestId('voxel-denied-toast')).toHaveLength(2);
    expect(screen.getByText('Not your block')).toBeInTheDocument();
    expect(screen.getByText('Protected')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('updates renderPaused on visibilitychange', async () => {
    render(
      <VoxelWorld
        checkWebGL2={() => true}
        createClient={() => makeMockClient().client}
      />,
    );

    expect(screen.getByTestId('voxel-world')).toHaveAttribute('data-render-paused', '0');

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByTestId('voxel-world')).toHaveAttribute('data-render-paused', '1');
  });

  it('shows Click to resume when pointer lock is released', async () => {
    render(
      <VoxelWorld
        checkWebGL2={() => true}
        createClient={() => makeMockClient().client}
        fetchTicket={async () => ({
          ticket: 't',
          wsUrl: 'ws://x',
          world: 'lc-mvp',
          expiresAt: '2099-01-01T00:00:00Z',
        })}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enter World' }));
    await waitFor(() =>
      expect(screen.getByTestId('voxel-world')).toHaveAttribute('data-phase', 'ready'),
    );

    // Simulate Esc releasing pointer lock
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      get: () => null,
    });
    act(() => {
      document.dispatchEvent(new Event('pointerlockchange'));
    });

    expect(screen.getByRole('button', { name: 'Click to resume' })).toBeInTheDocument();
  });
});
