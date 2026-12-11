import type { CSSProperties } from 'react';

const wrap: CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: 18,
  height: 18,
  transform: 'translate(-50%, -50%)',
  pointerEvents: 'none',
  zIndex: 20,
};

const arm: CSSProperties = {
  position: 'absolute',
  background: 'rgba(255,255,255,0.9)',
  boxShadow: '0 0 0 1px rgba(0,0,0,0.35)',
};

/** Center crosshair — English-free visual only. */
export function Crosshair() {
  return (
    <div data-testid="voxel-crosshair" aria-hidden style={wrap}>
      <span style={{ ...arm, left: 8, top: 0, width: 2, height: 18 }} />
      <span style={{ ...arm, left: 0, top: 8, width: 18, height: 2 }} />
    </div>
  );
}
