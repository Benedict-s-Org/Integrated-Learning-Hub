import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
} from 'react';
import { VoxelTicketError, type VoxelTicketPayload } from '@/services/voxelTicketService';
import {
  createVoxelClient,
  type CreateVoxelClientOptions,
  type VoxelClient,
} from './createVoxelClient';
import { DEFAULT_BLOCKS_REGISTRY, getHotbarBlocks, type BlocksRegistry } from './blocks';
import {
  DeniedToastGate,
  deniedMessageForCode,
  type LcDeniedPayload,
} from './deniedToast';
import { Crosshair } from './hud/Crosshair';
import { DeniedToasts, type ToastItem } from './hud/DeniedToasts';
import { Hotbar } from './hud/Hotbar';
import { SessionOverlays } from './hud/SessionOverlays';
import { TouchControls, isTouchDevice } from './hud/TouchControls';
import { ZoneIndicator } from './hud/ZoneIndicator';
import {
  INITIAL_VOXEL_SESSION,
  eventFromClientState,
  mapTicketErrorToEvent,
  nextReconnectDelayMs,
  reduceVoxelSession,
  type VoxelSessionEvent,
  type VoxelSessionState,
} from './sessionState';
import { supportsWebGL2 } from './webgl';
import { DEFAULT_ZONES, zoneLabelAt, type ZonesFile } from './zones';

const rootStyle: CSSProperties = {
  position: 'relative',
  width: '100%',
  height: '100%',
  minHeight: 360,
  background: '#1a1a1a',
  overflow: 'hidden',
  userSelect: 'none',
};

const canvasHostStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
};

const fullscreenBtn: CSSProperties = {
  position: 'absolute',
  top: 16,
  right: 16,
  zIndex: 25,
  padding: '6px 10px',
  borderRadius: 6,
  border: 'none',
  background: 'rgba(0,0,0,0.45)',
  color: '#fff',
  cursor: 'pointer',
  fontFamily: 'system-ui, sans-serif',
  fontSize: 13,
};

export type VoxelWorldProps = {
  createClient?: (options?: CreateVoxelClientOptions) => VoxelClient;
  fetchTicket?: () => Promise<VoxelTicketPayload>;
  checkWebGL2?: () => boolean;
  blocks?: BlocksRegistry;
  zones?: ZonesFile;
  /** Test hooks: fire WS close codes (4001 replaced / 4002 kicked). */
  closeHandlerRef?: MutableRefObject<((code: number, reason?: string) => void) | null>;
  /** Test hooks: fire `lc:denied` payloads. */
  deniedHandlerRef?: MutableRefObject<((payload: LcDeniedPayload) => void) | null>;
  /** Optional player position for zone HUD (display-only). */
  playerPositionRef?: MutableRefObject<{ x: number; y: number; z: number } | null>;
};

function requestPointerLockOn(el: HTMLElement | null) {
  if (!el) return;
  const anyEl = el as HTMLElement & {
    requestPointerLock?: () => void;
  };
  try {
    anyEl.requestPointerLock?.();
  } catch {
    /* ignore — browser may require gesture / deny */
  }
}

function toggleFullscreen(el: HTMLElement | null) {
  if (!el) return;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
  };
  const active = document.fullscreenElement ?? doc.webkitFullscreenElement;
  if (active) {
    void (document.exitFullscreen?.() ?? doc.webkitExitFullscreen?.());
    return;
  }
  const req =
    el.requestFullscreen?.bind(el) ??
    (el as HTMLElement & { webkitRequestFullscreen?: () => void }).webkitRequestFullscreen?.bind(
      el,
    );
  void req?.();
}

/**
 * Learning Community 3D canvas + HUD (PLAN 3.4–3.5 / D7).
 * Mount/unmount is StrictMode-safe: dispose is idempotent via createVoxelClient.
 */
export function VoxelWorld({
  createClient = createVoxelClient,
  fetchTicket,
  checkWebGL2 = supportsWebGL2,
  blocks = DEFAULT_BLOCKS_REGISTRY,
  zones = DEFAULT_ZONES,
  closeHandlerRef,
  deniedHandlerRef,
  playerPositionRef,
}: VoxelWorldProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const clientRef = useRef<VoxelClient | null>(null);
  const disposedRef = useRef(false);
  const toastGateRef = useRef(new DeniedToastGate());
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rateLimitTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionRef = useRef<VoxelSessionState>(INITIAL_VOXEL_SESSION);

  const [session, setSession] = useState<VoxelSessionState>(INITIAL_VOXEL_SESSION);
  const [selectedSlot, setSelectedSlot] = useState(1);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [zoneLabel, setZoneLabel] = useState('Spawn Plaza');
  const [fullscreen, setFullscreen] = useState(false);
  const [touchMode] = useState(() => isTouchDevice());

  const dispatch = useCallback((event: VoxelSessionEvent) => {
    setSession((prev) => {
      const next = reduceVoxelSession(prev, event);
      sessionRef.current = next;
      return next;
    });
  }, []);

  const clearReconnectTimer = () => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const clearRateLimitTimer = () => {
    if (rateLimitTimerRef.current) {
      clearInterval(rateLimitTimerRef.current);
      rateLimitTimerRef.current = null;
    }
  };

  const disposeClient = useCallback(() => {
    clearReconnectTimer();
    clearRateLimitTimer();
    const client = clientRef.current;
    clientRef.current = null;
    try {
      client?.dispose();
    } catch {
      /* dispose must never throw on unmount */
    }
  }, []);

  const pushDeniedToast = useCallback((payload: LcDeniedPayload) => {
    const code = payload.code ?? 'protected';
    const now = Date.now();
    if (!toastGateRef.current.allow(code, now)) return;
    const message = deniedMessageForCode(code, payload.message);
    const id = `${code}-${now}`;
    setToasts((prev) => [...prev.slice(-4), { id, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2200);
  }, []);

  const startWorldRef = useRef<
    (opts?: { isReconnect?: boolean; attempt?: number }) => Promise<void>
  >(async () => undefined);

  const handleWsClose = useCallback(
    (code: number, reason?: string) => {
      dispatch({ type: 'WS_CLOSE', code, reason });
      if (code === 4001 || code === 4002) {
        clearReconnectTimer();
        disposeClient();
        return;
      }
      if (!sessionRef.current.autoReconnect) return;
      const attempt = (sessionRef.current.reconnectAttempt || 0) + 1;
      dispatch({ type: 'RECONNECTING', attempt });
      clearReconnectTimer();
      const delay = nextReconnectDelayMs(attempt);
      reconnectTimerRef.current = setTimeout(() => {
        void startWorldRef.current({ isReconnect: true, attempt });
      }, delay);
    },
    [dispatch, disposeClient],
  );

  const startWorld = useCallback(
    async (opts?: { isReconnect?: boolean; attempt?: number }) => {
      if (disposedRef.current) return;
      if (!checkWebGL2()) {
        dispatch({ type: 'UNSUPPORTED' });
        return;
      }

      disposeClient();
      if (opts?.isReconnect) {
        dispatch({
          type: 'RECONNECTING',
          attempt: opts.attempt ?? sessionRef.current.reconnectAttempt + 1,
        });
      } else {
        dispatch({ type: 'START' });
      }

      const wrappedFetch = async (): Promise<VoxelTicketPayload> => {
        try {
          if (fetchTicket) return await fetchTicket();
          const { fetchVoxelTicket } = await import('@/services/voxelTicketService');
          return await fetchVoxelTicket();
        } catch (err) {
          if (err instanceof VoxelTicketError) {
            const event = mapTicketErrorToEvent(err);
            dispatch(event);
            if (event.kind === 'rateLimited') {
              clearRateLimitTimer();
              rateLimitTimerRef.current = setInterval(() => {
                dispatch({ type: 'RATE_LIMIT_TICK' });
                if ((sessionRef.current.retryAfterSeconds ?? 0) <= 0) {
                  clearRateLimitTimer();
                  void startWorldRef.current({ isReconnect: true });
                }
              }, 1000);
            }
          } else {
            dispatch({
              type: 'ERROR',
              kind: 'server',
              message: err instanceof Error ? err.message : 'Could not join the world.',
            });
          }
          throw err;
        }
      };

      const client = createClient({
        fetchTicket: wrappedFetch,
        blocks,
      });
      clientRef.current = client;

      const unsubs = [
        client.on('state', (clientState) => {
          if (disposedRef.current) return;
          // Ticket errors already mapped; ignore generic client error state if we have a typed one.
          if (clientState === 'error' && sessionRef.current.phase === 'error') return;
          const mapped = eventFromClientState(clientState);
          if (mapped) dispatch(mapped);
        }),
        client.on('chunkProgress', ({ loaded, total }) => {
          if (disposedRef.current) return;
          dispatch({ type: 'CHUNKS_PROGRESS', loaded, total });
        }),
        client.on('error', ({ message }) => {
          if (disposedRef.current) return;
          if (sessionRef.current.phase === 'error') return;
          dispatch({ type: 'ERROR', kind: 'server', message });
        }),
        client.on('denied', (payload) => {
          if (disposedRef.current) return;
          const bridge = (
            window as Window & { __LH_VOXEL_E2E__?: { lastDenied?: LcDeniedPayload | null } }
          ).__LH_VOXEL_E2E__;
          if (bridge) bridge.lastDenied = payload;
          pushDeniedToast(payload);
        }),
        client.on('close', ({ code, reason }) => {
          if (disposedRef.current) return;
          handleWsClose(code, reason);
        }),
      ];

      const host = hostRef.current;
      if (!host) {
        unsubs.forEach((u) => u());
        return;
      }

      try {
        await client.start(host);
        if (disposedRef.current) {
          client.dispose();
          return;
        }
        requestPointerLockOn(host);
        dispatch({ type: 'POINTER_LOCK', locked: true });
      } catch (err) {
        if (sessionRef.current.phase !== 'error') {
          if (err instanceof VoxelTicketError) {
            dispatch(mapTicketErrorToEvent(err));
          } else {
            dispatch({
              type: 'ERROR',
              kind: 'server',
              message: err instanceof Error ? err.message : 'Could not join the world.',
            });
          }
        }
        unsubs.forEach((u) => u());
      }
    },
    [
      blocks,
      checkWebGL2,
      createClient,
      dispatch,
      disposeClient,
      fetchTicket,
      handleWsClose,
      pushDeniedToast,
    ],
  );

  startWorldRef.current = startWorld;

  // Expose close / denied handlers for tests and future network wiring.
  useEffect(() => {
    if (closeHandlerRef) closeHandlerRef.current = handleWsClose;
    if (deniedHandlerRef) deniedHandlerRef.current = pushDeniedToast;
    return () => {
      if (closeHandlerRef) closeHandlerRef.current = null;
      if (deniedHandlerRef) deniedHandlerRef.current = null;
    };
  }, [closeHandlerRef, deniedHandlerRef, handleWsClose, pushDeniedToast]);

  // Playwright E2E bridge (only when Vite is started with VITE_VOXEL_E2E=1).
  useEffect(() => {
    if (import.meta.env.VITE_VOXEL_E2E !== '1') return;
    const api = {
      getPhase: () => sessionRef.current.phase,
      getErrorKind: () => sessionRef.current.errorKind ?? null,
      lastDenied: null as LcDeniedPayload | null,
      updateVoxel: (vx: number, vy: number, vz: number, type: number) => {
        clientRef.current?.debug.updateVoxel(vx, vy, vz, type);
      },
      peerCount: () => clientRef.current?.debug.peerCount() ?? 0,
      isDisposed: () => clientRef.current?.debug.isDisposed() ?? true,
      hasLiveSocket: () => clientRef.current?.debug.hasLiveSocket() ?? false,
      getClientId: () => clientRef.current?.debug.getClientId() ?? null,
      simulateClose: (code: number, reason?: string) => handleWsClose(code, reason),
      pushDenied: (payload: LcDeniedPayload) => {
        api.lastDenied = payload;
        pushDeniedToast(payload);
      },
    };
    (window as Window & { __LH_VOXEL_E2E__?: typeof api }).__LH_VOXEL_E2E__ = api;
    return () => {
      const w = window as Window & { __LH_VOXEL_E2E__?: typeof api };
      if (w.__LH_VOXEL_E2E__ === api) {
        delete w.__LH_VOXEL_E2E__;
      }
    };
  }, [handleWsClose, pushDeniedToast]);

  // WebGL2 gate on mount
  useEffect(() => {
    disposedRef.current = false;
    if (!checkWebGL2()) {
      dispatch({ type: 'UNSUPPORTED' });
    }
    return () => {
      disposedRef.current = true;
      disposeClient();
    };
  }, [checkWebGL2, dispatch, disposeClient]);

  // Pointer lock + fullscreen + visibility + hotkeys
  useEffect(() => {
    const onPointerLockChange = () => {
      const locked = document.pointerLockElement != null;
      dispatch({ type: 'POINTER_LOCK', locked });
    };
    const onFullscreenChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };
    const onVisibility = () => {
      const hidden = document.visibilityState === 'hidden';
      dispatch({ type: 'VISIBILITY', hidden });
      const canvas = hostRef.current?.querySelector('canvas');
      if (canvas) {
        // Soft pause: hide canvas work when tab hidden (engine RAF pause is C3.1 follow-up).
        (canvas as HTMLCanvasElement).style.visibility = hidden ? 'hidden' : 'visible';
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        toggleFullscreen(rootRef.current);
        return;
      }
      if (e.key >= '1' && e.key <= '9') {
        setSelectedSlot(Number(e.key));
      }
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [dispatch]);

  // Zone indicator polling (display-only)
  useEffect(() => {
    if (session.phase !== 'ready') return;
    const id = window.setInterval(() => {
      const pos = playerPositionRef?.current;
      if (!pos) {
        setZoneLabel(zoneLabelAt(zones, 0, 10, 0));
        return;
      }
      setZoneLabel(zoneLabelAt(zones, pos.x, pos.y, pos.z));
    }, 250);
    return () => clearInterval(id);
  }, [playerPositionRef, session.phase, zones]);

  const onEnterWorld = () => {
    requestPointerLockOn(hostRef.current);
    void startWorld();
  };

  const onResume = () => {
    requestPointerLockOn(hostRef.current);
    dispatch({ type: 'POINTER_LOCK', locked: true });
  };

  const onReconnectHere = () => {
    dispatch({ type: 'RESET' });
    void startWorld();
  };

  const onRejoin = () => {
    dispatch({ type: 'RESET' });
    void startWorld();
  };

  const showHud =
    session.phase === 'ready' ||
    session.phase === 'reconnecting' ||
    session.phase === 'disconnected';

  return (
    <div
      ref={rootRef}
      data-testid="voxel-world"
      data-phase={session.phase}
      data-error-kind={session.errorKind ?? ''}
      data-render-paused={session.renderPaused ? '1' : '0'}
      style={rootStyle}
    >
      <div ref={hostRef} data-testid="voxel-canvas-host" style={canvasHostStyle} />

      {showHud && (
        <>
          <Crosshair />
          {touchMode && (
            <TouchControls
              onMove={(movement) => clientRef.current?.setMovement?.(movement)}
              onLook={(dx, dy) => clientRef.current?.rotateCamera?.(dx, dy)}
              onJump={(pressed) => clientRef.current?.setMovement?.({ up: pressed })}
              onBreak={() => clientRef.current?.breakBlock?.()}
              onPlace={() => {
                const block = getHotbarBlocks(blocks).find((b) => b.hotbar === selectedSlot);
                if (block) clientRef.current?.placeBlock?.(block.id);
              }}
            />
          )}
          <Hotbar
            registry={blocks}
            selectedSlot={selectedSlot}
            onSelectSlot={setSelectedSlot}
          />
          <ZoneIndicator label={zoneLabel} />
        </>
      )}

      <DeniedToasts items={toasts} />

      {session.phase === 'ready' && session.pointerLocked && (
        <button
          type="button"
          style={fullscreenBtn}
          onClick={() => toggleFullscreen(rootRef.current)}
        >
          {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        </button>
      )}

      <SessionOverlays
        session={session}
        onEnterWorld={onEnterWorld}
        onResume={onResume}
        onReconnectHere={onReconnectHere}
        onRejoin={onRejoin}
        onToggleFullscreen={() => toggleFullscreen(rootRef.current)}
        fullscreen={fullscreen}
      />
    </div>
  );
}

export default VoxelWorld;
