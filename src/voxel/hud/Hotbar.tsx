import type { CSSProperties } from 'react';
import { getHotbarBlocks, type BlocksRegistry, type BlockDef } from '../blocks';

export type HotbarProps = {
  registry: BlocksRegistry;
  selectedSlot: number; // 1–9
  onSelectSlot?: (slot: number) => void;
};

const bar: CSSProperties = {
  position: 'absolute',
  left: '50%',
  bottom: 16,
  transform: 'translateX(-50%)',
  display: 'flex',
  gap: 6,
  padding: 6,
  maxWidth: 'calc(100vw - 24px)',
  overflowX: 'auto',
  background: 'rgba(0,0,0,0.45)',
  borderRadius: 10,
  zIndex: 20,
  pointerEvents: 'auto',
  touchAction: 'manipulation',
  WebkitOverflowScrolling: 'touch',
};

const slotBase: CSSProperties = {
  width: 44,
  height: 44,
  minWidth: 44,
  minHeight: 44,
  flexShrink: 0,
  borderRadius: 6,
  border: '2px solid rgba(255,255,255,0.35)',
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  color: '#fff',
  fontSize: 11,
  fontWeight: 600,
  fontFamily: 'system-ui, sans-serif',
  cursor: 'pointer',
  paddingBottom: 2,
  boxSizing: 'border-box',
  touchAction: 'manipulation',
  WebkitTapHighlightColor: 'transparent',
};

function slotStyle(block: BlockDef, selected: boolean): CSSProperties {
  return {
    ...slotBase,
    background: block.color || '#555',
    borderColor: selected ? '#fff' : 'rgba(255,255,255,0.35)',
    boxShadow: selected ? '0 0 0 2px rgba(255,255,255,0.5)' : undefined,
  };
}

/** Hotbar slots 1–9 backed by blocks.ts `hotbar` field. */
export function Hotbar({ registry, selectedSlot, onSelectSlot }: HotbarProps) {
  const blocks = getHotbarBlocks(registry);
  return (
    <div data-testid="voxel-hotbar" role="toolbar" aria-label="Block hotbar" style={bar}>
      {blocks.map((block) => {
        const slot = block.hotbar as number;
        return (
          <button
            key={block.id}
            type="button"
            data-testid={`voxel-hotbar-slot-${slot}`}
            aria-label={block.label}
            aria-pressed={selectedSlot === slot}
            title={`${slot}: ${block.label}`}
            style={slotStyle(block, selectedSlot === slot)}
            onClick={() => onSelectSlot?.(slot)}
          >
            {slot}
          </button>
        );
      })}
    </div>
  );
}
