import type { CSSProperties } from 'react';

const style: CSSProperties = {
  position: 'absolute',
  top: 16,
  left: 16,
  padding: '6px 10px',
  background: 'rgba(0,0,0,0.45)',
  color: '#fff',
  borderRadius: 6,
  fontSize: 13,
  fontFamily: 'system-ui, sans-serif',
  zIndex: 20,
  pointerEvents: 'none',
};

/** Display-only zone label (server enforces build rules). */
export function ZoneIndicator({ label }: { label: string }) {
  return (
    <div data-testid="voxel-zone-indicator" style={style}>
      {label}
    </div>
  );
}
