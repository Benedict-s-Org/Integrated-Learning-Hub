import type { CSSProperties, ReactNode } from 'react';
import {
  sessionStatusMessage,
  type VoxelSessionState,
} from '../sessionState';

const overlay: CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  background: 'rgba(0,0,0,0.55)',
  color: '#fff',
  zIndex: 40,
  fontFamily: 'system-ui, sans-serif',
  textAlign: 'center',
  padding: 24,
};

const banner: CSSProperties = {
  position: 'absolute',
  top: 12,
  left: '50%',
  transform: 'translateX(-50%)',
  background: 'rgba(20,20,20,0.85)',
  color: '#fff',
  padding: '8px 16px',
  borderRadius: 6,
  zIndex: 35,
  fontFamily: 'system-ui, sans-serif',
  fontSize: 14,
};

const button: CSSProperties = {
  padding: '10px 18px',
  borderRadius: 8,
  border: 'none',
  background: '#2a7a4b',
  color: '#fff',
  fontSize: 15,
  cursor: 'pointer',
  fontFamily: 'system-ui, sans-serif',
};

const secondaryBtn: CSSProperties = {
  ...button,
  background: '#3a3a3a',
};

export type SessionOverlaysProps = {
  session: VoxelSessionState;
  onEnterWorld: () => void;
  onResume: () => void;
  onReconnectHere: () => void;
  onRejoin: () => void;
  onToggleFullscreen: () => void;
  fullscreen?: boolean;
};

function Center({ children }: { children: ReactNode }) {
  return (
    <div data-testid="voxel-overlay" style={overlay}>
      {children}
    </div>
  );
}

export function SessionOverlays({
  session,
  onEnterWorld,
  onResume,
  onReconnectHere,
  onRejoin,
  onToggleFullscreen,
  fullscreen = false,
}: SessionOverlaysProps) {
  const status = sessionStatusMessage(session);

  if (session.phase === 'idle' && !session.entered) {
    return (
      <Center>
        <p style={{ margin: 0, fontSize: 16 }}>Learning Community</p>
        <button type="button" style={button} onClick={onEnterWorld}>
          Enter World
        </button>
        <button type="button" style={secondaryBtn} onClick={onToggleFullscreen}>
          {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        </button>
      </Center>
    );
  }

  if (session.phase === 'error' && session.errorKind === 'unsupported') {
    return (
      <Center>
        <p data-testid="voxel-unsupported">{status}</p>
      </Center>
    );
  }

  if (session.phase === 'error') {
    return (
      <Center>
        <p data-testid="voxel-error-message">{status}</p>
        {(session.errorKind === 'rateLimited' || session.errorKind === 'server') && (
          <p style={{ margin: 0, opacity: 0.8, fontSize: 13 }}>Please wait…</p>
        )}
        {session.errorKind === 'signedOut' && (
          <button type="button" style={button} onClick={() => { window.location.href = '/'; }}>
            Sign in
          </button>
        )}
      </Center>
    );
  }

  if (session.phase === 'replaced') {
    return (
      <Center>
        <p>{status}</p>
        <button type="button" style={button} onClick={onReconnectHere}>
          Reconnect here
        </button>
      </Center>
    );
  }

  if (session.phase === 'kicked') {
    return (
      <Center>
        <p>{status}</p>
        <button type="button" style={button} onClick={onRejoin}>
          Rejoin
        </button>
      </Center>
    );
  }

  if (
    session.phase === 'fetchingTicket' ||
    session.phase === 'connecting' ||
    session.phase === 'loadingChunks'
  ) {
    return (
      <Center>
        <p data-testid="voxel-loading-status">{status}</p>
      </Center>
    );
  }

  if (session.phase === 'reconnecting' || session.phase === 'disconnected') {
    return (
      <div data-testid="voxel-reconnect-banner" style={banner} role="status">
        {status ?? 'Reconnecting…'}
      </div>
    );
  }

  if (session.phase === 'ready' && session.entered && !session.pointerLocked) {
    return (
      <Center>
        <button type="button" style={button} onClick={onResume}>
          Click to resume
        </button>
        <button type="button" style={secondaryBtn} onClick={onToggleFullscreen}>
          {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        </button>
      </Center>
    );
  }

  return null;
}
