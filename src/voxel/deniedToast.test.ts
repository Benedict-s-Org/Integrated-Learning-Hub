import { describe, expect, it, vi, afterEach } from 'vitest';
import { DeniedToastGate, deniedMessageForCode } from './deniedToast';

describe('deniedMessageForCode', () => {
  it('maps Phase 4 reason codes from shared/voxel/messages.json', () => {
    expect(deniedMessageForCode('protected')).toBe('Protected');
    expect(deniedMessageForCode('not_owner')).toBe('Not your block');
    expect(deniedMessageForCode('outside_zone')).toBe('Outside build zone');
    expect(deniedMessageForCode('height_limit')).toBe('Build height limit reached');
    expect(deniedMessageForCode('block_not_allowed')).toBe("You can't use this block");
    expect(deniedMessageForCode('rate_limited')).toBe('Slow down a little');
    expect(deniedMessageForCode('ownership_error')).toBe(
      'Could not save your block. Please try again.',
    );
    expect(deniedMessageForCode('maintenance')).toBe('Building is paused for maintenance.');
  });

  it('falls back to provided message or generic Protected', () => {
    expect(deniedMessageForCode('unknown', 'Custom')).toBe('Custom');
    expect(deniedMessageForCode('unknown')).toBe('Protected');
  });
});

describe('DeniedToastGate', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('deduplicates the same code within 1 second', () => {
    vi.useFakeTimers();
    const gate = new DeniedToastGate();
    expect(gate.allow('not_owner', 1000)).toBe(true);
    expect(gate.allow('not_owner', 1500)).toBe(false);
    expect(gate.allow('not_owner', 2000)).toBe(true);
    expect(gate.allow('protected', 2100)).toBe(true);
  });
});
