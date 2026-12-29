import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { TouchControls } from './TouchControls';

function mockRect(el: HTMLElement, left = 0, top = 0, width = 112, height = 112) {
  el.getBoundingClientRect = () => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  });
}

function pointerEvent(
  el: HTMLElement,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  props: { pointerId: number; clientX?: number; clientY?: number },
) {
  const ev = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: props.clientX ?? 0,
    clientY: props.clientY ?? 0,
  });
  Object.defineProperty(ev, 'pointerId', { value: props.pointerId });
  act(() => {
    el.dispatchEvent(ev);
  });
}

describe('TouchControls', () => {
  it('supports simultaneous joystick movement and right-side camera swipe', () => {
    const onMove = vi.fn();
    const onLook = vi.fn();
    const onJump = vi.fn();
    const onBreak = vi.fn();
    const onPlace = vi.fn();

    render(
      <TouchControls
        onMove={onMove}
        onLook={onLook}
        onJump={onJump}
        onBreak={onBreak}
        onPlace={onPlace}
      />,
    );

    const joystick = screen.getByTestId('voxel-touch-joystick');
    const lookPad = screen.getByTestId('voxel-touch-look');
    mockRect(joystick, 0, 0, 112, 112);

    // Start joystick drag forward-right (pointerId 1)
    pointerEvent(joystick, 'pointerdown', { pointerId: 1, clientX: 56, clientY: 56 });
    pointerEvent(joystick, 'pointermove', { pointerId: 1, clientX: 86, clientY: 16 });
    expect(onMove).toHaveBeenLastCalledWith({
      front: true,
      back: false,
      left: false,
      right: true,
    });

    // Simultaneous look swipe (pointerId 2) while joystick is still active
    pointerEvent(lookPad, 'pointerdown', { pointerId: 2, clientX: 600, clientY: 300 });
    pointerEvent(lookPad, 'pointermove', { pointerId: 2, clientX: 625, clientY: 290 });
    expect(onLook).toHaveBeenCalledWith(25, -10);

    // Release look swipe; joystick stays independent until released
    pointerEvent(lookPad, 'pointerup', { pointerId: 2, clientX: 625, clientY: 290 });
    pointerEvent(joystick, 'pointerup', { pointerId: 1, clientX: 86, clientY: 16 });
    expect(onMove).toHaveBeenLastCalledWith({
      front: false,
      back: false,
      left: false,
      right: false,
    });
  });

  it('handles jump hold/release and break/place buttons', () => {
    const onMove = vi.fn();
    const onLook = vi.fn();
    const onJump = vi.fn();
    const onBreak = vi.fn();
    const onPlace = vi.fn();

    render(
      <TouchControls
        onMove={onMove}
        onLook={onLook}
        onJump={onJump}
        onBreak={onBreak}
        onPlace={onPlace}
      />,
    );

    const jumpBtn = screen.getByTestId('voxel-touch-jump');
    pointerEvent(jumpBtn, 'pointerdown', { pointerId: 3 });
    expect(onJump).toHaveBeenLastCalledWith(true);
    pointerEvent(jumpBtn, 'pointerup', { pointerId: 3 });
    expect(onJump).toHaveBeenLastCalledWith(false);

    pointerEvent(screen.getByTestId('voxel-touch-break'), 'pointerdown', { pointerId: 4 });
    expect(onBreak).toHaveBeenCalledTimes(1);

    pointerEvent(screen.getByTestId('voxel-touch-place'), 'pointerdown', { pointerId: 5 });
    expect(onPlace).toHaveBeenCalledTimes(1);
  });
});
