import { describe, expect, it } from 'vitest';
import {
  INITIAL_VOXEL_SESSION,
  mapTicketErrorToEvent,
  nextReconnectDelayMs,
  reduceVoxelSession,
  sessionStatusMessage,
  type VoxelSessionState,
} from './sessionState';

describe('reduceVoxelSession', () => {
  it('starts idle', () => {
    expect(INITIAL_VOXEL_SESSION.phase).toBe('idle');
  });

  it('idle → fetchingTicket → connecting → loadingChunks → ready', () => {
    let s = INITIAL_VOXEL_SESSION;
    s = reduceVoxelSession(s, { type: 'START' });
    expect(s.phase).toBe('fetchingTicket');
    s = reduceVoxelSession(s, { type: 'TICKET_OK' });
    expect(s.phase).toBe('connecting');
    s = reduceVoxelSession(s, { type: 'CONNECTED' });
    expect(s.phase).toBe('loadingChunks');
    s = reduceVoxelSession(s, { type: 'CHUNKS_PROGRESS', loaded: 2, total: 8 });
    expect(s.phase).toBe('loadingChunks');
    expect(s.chunkLoaded).toBe(2);
    expect(s.chunkTotal).toBe(8);
    s = reduceVoxelSession(s, { type: 'READY' });
    expect(s.phase).toBe('ready');
  });

  it('ready → disconnected → reconnecting', () => {
    let s: VoxelSessionState = { ...INITIAL_VOXEL_SESSION, phase: 'ready' };
    s = reduceVoxelSession(s, { type: 'DISCONNECTED' });
    expect(s.phase).toBe('disconnected');
    s = reduceVoxelSession(s, { type: 'RECONNECTING', attempt: 1 });
    expect(s.phase).toBe('reconnecting');
    expect(s.reconnectAttempt).toBe(1);
  });

  it('close 4001 → replaced (no auto-reconnect)', () => {
    let s: VoxelSessionState = { ...INITIAL_VOXEL_SESSION, phase: 'ready' };
    s = reduceVoxelSession(s, { type: 'WS_CLOSE', code: 4001 });
    expect(s.phase).toBe('replaced');
    expect(s.autoReconnect).toBe(false);
  });

  it('close 4002 → kicked with reason', () => {
    let s: VoxelSessionState = { ...INITIAL_VOXEL_SESSION, phase: 'ready' };
    s = reduceVoxelSession(s, { type: 'WS_CLOSE', code: 4002, reason: 'griefing' });
    expect(s.phase).toBe('kicked');
    expect(s.kickReason).toBe('griefing');
    expect(s.autoReconnect).toBe(false);
  });

  it('maps ticket errors to error kinds', () => {
    expect(mapTicketErrorToEvent({ status: 401 }).type).toBe('ERROR');
    expect(
      (mapTicketErrorToEvent({ status: 401 }) as { kind: string }).kind,
    ).toBe('signedOut');
    expect(
      (mapTicketErrorToEvent({ status: 403 }) as { kind: string }).kind,
    ).toBe('denied');
    expect(
      (mapTicketErrorToEvent({ status: 429, retryAfter: 12 }) as { kind: string; retryAfterSeconds?: number })
        .kind,
    ).toBe('rateLimited');
    expect(
      (mapTicketErrorToEvent({ status: 429, retryAfter: 12 }) as { retryAfterSeconds?: number })
        .retryAfterSeconds,
    ).toBe(12);
    expect(
      (mapTicketErrorToEvent({ status: 'network' }) as { kind: string }).kind,
    ).toBe('server');
  });

  it('ERROR sets error phase and kind', () => {
    let s = reduceVoxelSession(INITIAL_VOXEL_SESSION, { type: 'START' });
    s = reduceVoxelSession(s, {
      type: 'ERROR',
      kind: 'denied',
      message: "You don't have access to the Learning Community yet. Ask your teacher.",
    });
    expect(s.phase).toBe('error');
    expect(s.errorKind).toBe('denied');
  });

  it('UNSUPPORTED from WebGL2 check', () => {
    const s = reduceVoxelSession(INITIAL_VOXEL_SESSION, { type: 'UNSUPPORTED' });
    expect(s.phase).toBe('error');
    expect(s.errorKind).toBe('unsupported');
  });

  it('RATE_LIMIT_TICK decrements countdown', () => {
    let s = reduceVoxelSession(INITIAL_VOXEL_SESSION, {
      type: 'ERROR',
      kind: 'rateLimited',
      message: 'Too many attempts.',
      retryAfterSeconds: 3,
    });
    s = reduceVoxelSession(s, { type: 'RATE_LIMIT_TICK' });
    expect(s.retryAfterSeconds).toBe(2);
    s = reduceVoxelSession(s, { type: 'RATE_LIMIT_TICK' });
    s = reduceVoxelSession(s, { type: 'RATE_LIMIT_TICK' });
    expect(s.retryAfterSeconds).toBe(0);
  });

  it('pointer lock and pause flags', () => {
    let s: VoxelSessionState = { ...INITIAL_VOXEL_SESSION, phase: 'ready' };
    s = reduceVoxelSession(s, { type: 'POINTER_LOCK', locked: true });
    expect(s.pointerLocked).toBe(true);
    s = reduceVoxelSession(s, { type: 'POINTER_LOCK', locked: false });
    expect(s.pointerLocked).toBe(false);
    s = reduceVoxelSession(s, { type: 'VISIBILITY', hidden: true });
    expect(s.renderPaused).toBe(true);
    s = reduceVoxelSession(s, { type: 'VISIBILITY', hidden: false });
    expect(s.renderPaused).toBe(false);
  });
});

describe('nextReconnectDelayMs', () => {
  it('uses 3s for the first 5 attempts, then exponential backoff capped at 30s', () => {
    expect(nextReconnectDelayMs(1)).toBe(3000);
    expect(nextReconnectDelayMs(5)).toBe(3000);
    expect(nextReconnectDelayMs(6)).toBe(6000);
    expect(nextReconnectDelayMs(7)).toBe(12000);
    expect(nextReconnectDelayMs(8)).toBe(24000);
    expect(nextReconnectDelayMs(9)).toBe(30000);
    expect(nextReconnectDelayMs(20)).toBe(30000);
  });
});

describe('sessionStatusMessage', () => {
  it('returns Phase 2 English copy', () => {
    expect(
      sessionStatusMessage({
        ...INITIAL_VOXEL_SESSION,
        phase: 'error',
        errorKind: 'unsupported',
      }),
    ).toBe('Your browser does not support 3D (WebGL2).');
    expect(
      sessionStatusMessage({
        ...INITIAL_VOXEL_SESSION,
        phase: 'error',
        errorKind: 'signedOut',
      }),
    ).toBe('Your session has expired. Please sign in again.');
    expect(
      sessionStatusMessage({
        ...INITIAL_VOXEL_SESSION,
        phase: 'replaced',
      }),
    ).toBe('You opened the world in another tab.');
    expect(
      sessionStatusMessage({
        ...INITIAL_VOXEL_SESSION,
        phase: 'kicked',
        kickReason: 'griefing',
      }),
    ).toContain('You were removed from the world by a teacher.');
    expect(
      sessionStatusMessage({
        ...INITIAL_VOXEL_SESSION,
        phase: 'reconnecting',
        reconnectAttempt: 6,
      }),
    ).toBe('Still trying to reconnect…');
    expect(
      sessionStatusMessage({
        ...INITIAL_VOXEL_SESSION,
        phase: 'error',
        errorKind: 'rateLimited',
        retryAfterSeconds: 9,
      }),
    ).toBe('Too many attempts. Please wait 9 seconds.');
  });
});
