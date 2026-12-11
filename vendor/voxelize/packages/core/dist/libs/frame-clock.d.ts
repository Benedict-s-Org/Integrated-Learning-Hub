/**
 * Say which refresh the frame now being drawn is for: the timestamp the
 * browser passed to the animation-frame callback. `null` once it is drawn.
 */
export declare function setFrameTime(timestamp: number | null): void;
/**
 * The display's refresh interval in ms as the frames show it, or 0 while it
 * is not known: no host has called {@link setFrameTime} twice yet, or the
 * page is not paced by a display.
 */
export declare function frameRefreshMs(): number;
/**
 * The pace frames are really coming at: the mean gap between the last ones,
 * in ms, or 0 before two frames have been seen. Equal to
 * {@link frameRefreshMs} on a page that holds its display's refresh, longer
 * on one that does not.
 */
export declare function framePaceMs(): number;
/**
 * How many ms of main-thread work still fit before the frame after the
 * newest one is due, read at `now` (the wall clock). Work that can wait (a
 * backlog drained a slice a frame) asks this for its slice, so a frame that
 * began late or ran long gets a short one and the display's refresh is held
 * whatever else is going on.
 *
 * `null` when there is nothing to plan against: no host feeds the frame
 * clock, the page is unpaced, or frames have stopped (a hidden tab). The
 * caller then falls back to its own fixed allowance.
 */
export declare function frameRoomMs(now?: number): number | null;
/** Forgets every frame seen. For tests. */
export declare function resetFrameClock(): void;
/**
 * The time to step by: the frame's own time while one is being drawn, the
 * wall clock otherwise. Same clock as `performance.now()`.
 */
export declare function frameNow(): number;
/**
 * A step in seconds from a timer fed by {@link frameNow}, never negative and
 * never longer than `maxSeconds`. A timer that last ticked on the wall clock
 * (outside a frame) can sit a little after the next frame's own time.
 */
export declare function frameStep(seconds: number, maxSeconds?: number): number;
//# sourceMappingURL=frame-clock.d.ts.map