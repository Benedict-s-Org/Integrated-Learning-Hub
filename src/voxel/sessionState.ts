/**
 * Learning Community voxel session UI state machine (PLAN D7 / Phase 2 §2.3–§3).
 */

export type VoxelErrorKind =
  | 'denied'
  | 'unsupported'
  | 'rateLimited'
  | 'signedOut'
  | 'server';

export type VoxelSessionPhase =
  | 'idle'
  | 'fetchingTicket'
  | 'connecting'
  | 'loadingChunks'
  | 'ready'
  | 'disconnected'
  | 'reconnecting'
  | 'replaced'
  | 'kicked'
  | 'error';

export type VoxelSessionState = {
  phase: VoxelSessionPhase;
  errorKind?: VoxelErrorKind;
  errorMessage?: string;
  retryAfterSeconds?: number;
  reconnectAttempt: number;
  autoReconnect: boolean;
  kickReason?: string;
  chunkLoaded: number;
  chunkTotal: number;
  pointerLocked: boolean;
  renderPaused: boolean;
  entered: boolean;
};

export type VoxelSessionEvent =
  | { type: 'START' }
  | { type: 'TICKET_OK' }
  | { type: 'CONNECTED' }
  | { type: 'CHUNKS_PROGRESS'; loaded: number; total: number }
  | { type: 'READY' }
  | { type: 'DISCONNECTED' }
  | { type: 'RECONNECTING'; attempt: number }
  | { type: 'WS_CLOSE'; code: number; reason?: string }
  | {
      type: 'ERROR';
      kind: VoxelErrorKind;
      message?: string;
      retryAfterSeconds?: number;
    }
  | { type: 'UNSUPPORTED' }
  | { type: 'RATE_LIMIT_TICK' }
  | { type: 'POINTER_LOCK'; locked: boolean }
  | { type: 'VISIBILITY'; hidden: boolean }
  | { type: 'ENTERED' }
  | { type: 'RESET' };

export const INITIAL_VOXEL_SESSION: VoxelSessionState = {
  phase: 'idle',
  reconnectAttempt: 0,
  autoReconnect: true,
  chunkLoaded: 0,
  chunkTotal: 0,
  pointerLocked: false,
  renderPaused: false,
  entered: false,
};

/** Phase 2 §2.4: first 5 attempts at 3s, then 3→6→12… capped at 30s. */
export function nextReconnectDelayMs(attempt: number): number {
  if (attempt <= 5) return 3000;
  const exp = attempt - 5; // 1 → 6s, 2 → 12s, …
  return Math.min(3000 * 2 ** exp, 30000);
}

export function mapTicketErrorToEvent(error: {
  status: 401 | 403 | 429 | 'network' | number | string;
  retryAfter?: number;
  message?: string;
  code?: string;
}): Extract<VoxelSessionEvent, { type: 'ERROR' }> {
  if (error.status === 401) {
    return {
      type: 'ERROR',
      kind: 'signedOut',
      message: error.message ?? 'Your session has expired. Please sign in again.',
    };
  }
  if (error.status === 403) {
    const suspended = error.code === 'account_suspended';
    return {
      type: 'ERROR',
      kind: 'denied',
      message:
        error.message ??
        (suspended
          ? 'Your account is suspended. Please contact your teacher.'
          : "You don't have access to the Learning Community yet. Ask your teacher."),
    };
  }
  if (error.status === 429) {
    return {
      type: 'ERROR',
      kind: 'rateLimited',
      message: error.message ?? 'Too many attempts. Please wait and try again.',
      retryAfterSeconds: error.retryAfter ?? 60,
    };
  }
  return {
    type: 'ERROR',
    kind: 'server',
    message: error.message ?? 'The world is temporarily unavailable. Retrying…',
  };
}

export function reduceVoxelSession(
  state: VoxelSessionState,
  event: VoxelSessionEvent,
): VoxelSessionState {
  switch (event.type) {
    case 'RESET':
      return { ...INITIAL_VOXEL_SESSION };

    case 'UNSUPPORTED':
      return {
        ...state,
        phase: 'error',
        errorKind: 'unsupported',
        errorMessage: 'Your browser does not support 3D (WebGL2).',
        autoReconnect: false,
      };

    case 'START':
      return {
        ...state,
        phase: 'fetchingTicket',
        errorKind: undefined,
        errorMessage: undefined,
        retryAfterSeconds: undefined,
        kickReason: undefined,
        autoReconnect: true,
        reconnectAttempt: 0,
        entered: true,
      };

    case 'TICKET_OK':
      if (state.phase !== 'fetchingTicket' && state.phase !== 'reconnecting') {
        return state;
      }
      return { ...state, phase: 'connecting' };

    case 'CONNECTED':
      if (state.phase !== 'connecting' && state.phase !== 'reconnecting') {
        return state;
      }
      return {
        ...state,
        phase: 'loadingChunks',
        reconnectAttempt: 0,
      };

    case 'CHUNKS_PROGRESS':
      return {
        ...state,
        phase: state.phase === 'ready' ? 'ready' : 'loadingChunks',
        chunkLoaded: event.loaded,
        chunkTotal: event.total,
      };

    case 'READY':
      return {
        ...state,
        phase: 'ready',
        reconnectAttempt: 0,
        autoReconnect: true,
      };

    case 'DISCONNECTED':
      if (state.phase === 'replaced' || state.phase === 'kicked' || state.phase === 'error') {
        return state;
      }
      return {
        ...state,
        phase: 'disconnected',
        pointerLocked: false,
      };

    case 'RECONNECTING':
      if (!state.autoReconnect) return state;
      if (state.phase === 'replaced' || state.phase === 'kicked') return state;
      return {
        ...state,
        phase: 'reconnecting',
        reconnectAttempt: event.attempt,
      };

    case 'WS_CLOSE': {
      if (event.code === 4001) {
        return {
          ...state,
          phase: 'replaced',
          autoReconnect: false,
          pointerLocked: false,
          errorKind: undefined,
        };
      }
      if (event.code === 4002) {
        return {
          ...state,
          phase: 'kicked',
          autoReconnect: false,
          pointerLocked: false,
          kickReason: event.reason?.trim() || undefined,
        };
      }
      // Normal / abnormal network close → reconnect path
      if (!state.autoReconnect) return state;
      return {
        ...state,
        phase: 'disconnected',
        pointerLocked: false,
      };
    }

    case 'ERROR':
      return {
        ...state,
        phase: 'error',
        errorKind: event.kind,
        errorMessage: event.message,
        retryAfterSeconds: event.retryAfterSeconds,
        autoReconnect: event.kind === 'rateLimited' || event.kind === 'server',
        pointerLocked: false,
      };

    case 'RATE_LIMIT_TICK': {
      if (state.phase !== 'error' || state.errorKind !== 'rateLimited') return state;
      const next = Math.max(0, (state.retryAfterSeconds ?? 0) - 1);
      return { ...state, retryAfterSeconds: next };
    }

    case 'POINTER_LOCK':
      return { ...state, pointerLocked: event.locked };

    case 'VISIBILITY':
      return { ...state, renderPaused: event.hidden };

    case 'ENTERED':
      return { ...state, entered: true };

    default:
      return state;
  }
}

export function sessionStatusMessage(state: VoxelSessionState): string | null {
  switch (state.phase) {
    case 'idle':
      return null;
    case 'fetchingTicket':
      return 'Getting access…';
    case 'connecting':
      return 'Connecting…';
    case 'loadingChunks': {
      if (state.chunkTotal > 0) {
        return `Loading world… ${state.chunkLoaded}/${state.chunkTotal}`;
      }
      return 'Loading world…';
    }
    case 'ready':
      return null;
    case 'disconnected':
      return 'Disconnected.';
    case 'reconnecting':
      if (state.reconnectAttempt > 5) {
        return 'Still trying to reconnect…';
      }
      return 'Reconnecting…';
    case 'replaced':
      return 'You opened the world in another tab.';
    case 'kicked': {
      const base = 'You were removed from the world by a teacher.';
      return state.kickReason ? `${base} ${state.kickReason}` : base;
    }
    case 'error': {
      switch (state.errorKind) {
        case 'unsupported':
          return 'Your browser does not support 3D (WebGL2).';
        case 'signedOut':
          return state.errorMessage ?? 'Your session has expired. Please sign in again.';
        case 'denied':
          return (
            state.errorMessage ??
            "You don't have access to the Learning Community yet. Ask your teacher."
          );
        case 'rateLimited': {
          const n = state.retryAfterSeconds ?? 0;
          return `Too many attempts. Please wait ${n} seconds.`;
        }
        case 'server':
        default:
          return (
            state.errorMessage ?? 'The world is temporarily unavailable. Retrying…'
          );
      }
    }
    default:
      return null;
  }
}

/** Map createVoxelClient `state` events onto the UI machine. */
export function eventFromClientState(
  clientState: string,
): VoxelSessionEvent | null {
  switch (clientState) {
    case 'idle':
      return null;
    case 'fetchingTicket':
      return { type: 'START' };
    case 'connecting':
      return { type: 'TICKET_OK' };
    case 'loadingChunks':
      return { type: 'CONNECTED' };
    case 'ready':
      return { type: 'READY' };
    case 'disconnected':
      return { type: 'DISCONNECTED' };
    case 'reconnecting':
      return { type: 'RECONNECTING', attempt: 1 };
    case 'error':
      return { type: 'ERROR', kind: 'server' };
    default:
      return null;
  }
}
