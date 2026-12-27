import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';

export type TouchMovementState = {
  front: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
};

export type TouchControlsProps = {
  onMove: (movement: TouchMovementState) => void;
  onLook: (dx: number, dy: number) => void;
  onJump: (pressed: boolean) => void;
  onBreak: () => void;
  onPlace: () => void;
};

const DEADZONE = 0.22;
const JOYSTICK_RADIUS = 44;

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(pointer: coarse)').matches) return true;
  } catch {
    /* ignore */
  }
  return 'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
}

const layerStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  zIndex: 18,
  userSelect: 'none',
  WebkitUserSelect: 'none',
};

const lookPadStyle: CSSProperties = {
  position: 'absolute',
  top: 0,
  right: 0,
  bottom: 0,
  left: '40%',
  pointerEvents: 'auto',
  touchAction: 'none',
};

const joystickBaseStyle: CSSProperties = {
  position: 'absolute',
  left: 24,
  bottom: 78,
  width: 112,
  height: 112,
  borderRadius: '50%',
  background: 'rgba(15, 23, 42, 0.42)',
  border: '2px solid rgba(255, 255, 255, 0.35)',
  pointerEvents: 'auto',
  touchAction: 'none',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  boxSizing: 'border-box',
};

const actionsStyle: CSSProperties = {
  position: 'absolute',
  right: 20,
  bottom: 78,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  gap: 10,
  pointerEvents: 'auto',
  touchAction: 'manipulation',
};

const actionRowStyle: CSSProperties = {
  display: 'flex',
  gap: 10,
};

const actionBtnStyle: CSSProperties = {
  minWidth: 62,
  minHeight: 54,
  padding: '0 14px',
  borderRadius: 12,
  border: '2px solid rgba(255, 255, 255, 0.4)',
  background: 'rgba(15, 23, 42, 0.55)',
  color: '#fff',
  fontSize: 13,
  fontWeight: 600,
  fontFamily: 'system-ui, sans-serif',
  touchAction: 'none',
  WebkitTapHighlightColor: 'transparent',
  cursor: 'pointer',
};

/**
 * Landscape iPad / touch overlay reusing Voxelize movement, camera, and voxel
 * actions via independent pointer IDs for simultaneous multi-touch input.
 */
export function TouchControls({ onMove, onLook, onJump, onBreak, onPlace }: TouchControlsProps) {
  const joyPointerIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number } | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const updateJoystick = (clientX: number, clientY: number) => {
    const origin = joyOriginRef.current;
    if (!origin) return;
    const rawDx = clientX - origin.x;
    const rawDy = clientY - origin.y;
    const dist = Math.hypot(rawDx, rawDy);
    const scale = dist > JOYSTICK_RADIUS ? JOYSTICK_RADIUS / dist : 1;
    const clampedX = rawDx * scale;
    const clampedY = rawDy * scale;
    const normX = clampedX / JOYSTICK_RADIUS;
    const normY = clampedY / JOYSTICK_RADIUS;

    setKnobOffset({ x: clampedX, y: clampedY });
    onMove({
      front: normY < -DEADZONE,
      back: normY > DEADZONE,
      left: normX < -DEADZONE,
      right: normX > DEADZONE,
    });
  };

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    joyOriginRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove({ front: false, back: false, left: false, right: false });
  };

  const handleJoyDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== null) return;
    joyPointerIdRef.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    resetJoystick();
  };

  const handleLookDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== null) return;
    lookPointerIdRef.current = e.pointerId;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleLookMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerIdRef.current || !lookLastRef.current) return;
    const dx = e.clientX - lookLastRef.current.x;
    const dy = e.clientY - lookLastRef.current.y;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
    if (dx !== 0 || dy !== 0) {
      onLook(dx, dy);
    }
  };

  const handleLookUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerIdRef.current) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    lookPointerIdRef.current = null;
    lookLastRef.current = null;
  };

  const handleJumpDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (jumpPointerIdRef.current !== null) return;
    jumpPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onJump(true);
  };

  const handleJumpUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (e.pointerId !== jumpPointerIdRef.current) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    jumpPointerIdRef.current = null;
    onJump(false);
  };

  return (
    <div data-testid="voxel-touch-controls" style={layerStyle}>
      {/* Right-side swipe area for camera rotation */}
      <div
        data-testid="voxel-touch-look"
        aria-label="Camera look pad"
        style={lookPadStyle}
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Left virtual joystick for WASD movement */}
      <div
        data-testid="voxel-touch-joystick"
        role="application"
        aria-label="Movement joystick"
        style={joystickBaseStyle}
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
      >
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.72)',
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Right-side action buttons: Break, Place, Jump */}
      <div style={actionsStyle}>
        <div style={actionRowStyle}>
          <button
            type="button"
            data-testid="voxel-touch-break"
            aria-label="Break block"
            style={actionBtnStyle}
            onPointerDown={(e) => {
              e.stopPropagation();
              onBreak();
            }}
          >
            Break
          </button>
          <button
            type="button"
            data-testid="voxel-touch-place"
            aria-label="Place block"
            style={{
              ...actionBtnStyle,
              background: 'rgba(15, 118, 110, 0.75)',
              borderColor: 'rgba(153, 246, 228, 0.6)',
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onPlace();
            }}
          >
            Place
          </button>
        </div>
        <button
          type="button"
          data-testid="voxel-touch-jump"
          aria-label="Jump"
          style={{ ...actionBtnStyle, minWidth: 134 }}
          onPointerDown={handleJumpDown}
          onPointerUp={handleJumpUp}
          onPointerCancel={handleJumpUp}
        >
          Jump
        </button>
      </div>
    </div>
  );
}
