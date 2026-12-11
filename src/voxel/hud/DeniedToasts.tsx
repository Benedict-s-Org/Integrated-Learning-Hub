import type { CSSProperties } from 'react';

export type ToastItem = {
  id: string;
  message: string;
};

const stack: CSSProperties = {
  position: 'absolute',
  top: 72,
  left: '50%',
  transform: 'translateX(-50%)',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  zIndex: 30,
  pointerEvents: 'none',
};

const toast: CSSProperties = {
  background: 'rgba(20,20,20,0.85)',
  color: '#fff',
  padding: '8px 14px',
  borderRadius: 6,
  fontSize: 14,
  fontFamily: 'system-ui, sans-serif',
  whiteSpace: 'nowrap',
};

export function DeniedToasts({ items }: { items: ToastItem[] }) {
  if (items.length === 0) return null;
  return (
    <div data-testid="voxel-denied-toasts" aria-live="polite" style={stack}>
      {items.map((item) => (
        <div key={item.id} data-testid="voxel-denied-toast" style={toast}>
          {item.message}
        </div>
      ))}
    </div>
  );
}
