import { describe, expect, it } from 'vitest';
import { letterCLower } from '@/components/ipad/CursivePractice/letterBlueprints/c_lower';
import {
  APPROACH_BEATS,
  STAGE1_TIMING_SCALE,
  approachProgress,
  getGuideGridPosition,
  strokeWidthUnit,
} from '@/components/ipad/CursivePractice/mvp/guidePath';
import { MvpJudgeEngine } from '@/components/ipad/CursivePractice/mvp/mvpJudgeEngine';
import { shouldAcceptPointer } from '@/components/ipad/CursivePractice/mvp/pointerGate';

const start = letterCLower.strokes[0].points[letterCLower.strokes[0].keyPoints[0].pointIndex];
const leftTurn = letterCLower.strokes[0].points[letterCLower.strokes[0].keyPoints[1].pointIndex];
const bottom = letterCLower.strokes[0].points[letterCLower.strokes[0].keyPoints[2].pointIndex];
const link = letterCLower.strokes[0].points[letterCLower.strokes[0].keyPoints[3].pointIndex];

describe('approach circle and guide orb', () => {
  it('starts the approach circle 2 beats early and finishes shrinking on the beat', () => {
    expect(APPROACH_BEATS).toBe(2);
    expect(approachProgress(-2, 0)).toBeNull();
    expect(approachProgress(-1.999, 0)).toBeCloseTo(1, 2);
    expect(approachProgress(-1, 0)).toBeCloseTo(0.5, 5);
    expect(approachProgress(0, 0)).toBeCloseTo(0, 5);
    expect(approachProgress(0.01, 0)).toBeNull();
  });

  it('parks the orb on the start point during count-in, then moves along key beats', () => {
    const parked = getGuideGridPosition(letterCLower, -1);
    expect(parked.x).toBeCloseTo(start[0], 5);
    expect(parked.y).toBeCloseTo(start[1], 5);

    const atStart = getGuideGridPosition(letterCLower, 0);
    expect(atStart.x).toBeCloseTo(start[0], 5);
    expect(atStart.y).toBeCloseTo(start[1], 5);

    const atLeft = getGuideGridPosition(letterCLower, 1);
    expect(atLeft.x).toBeCloseTo(leftTurn[0], 5);
    expect(atLeft.y).toBeCloseTo(leftTurn[1], 5);

    const atBottom = getGuideGridPosition(letterCLower, 2);
    expect(atBottom.x).toBeCloseTo(bottom[0], 5);
    expect(atBottom.y).toBeCloseTo(bottom[1], 5);

    const atLink = getGuideGridPosition(letterCLower, 2.5);
    expect(atLink.x).toBeCloseTo(link[0], 5);
    expect(atLink.y).toBeCloseTo(link[1], 5);
  });

  it('moves the orb between key points as writing beat advances', () => {
    const mid = getGuideGridPosition(letterCLower, 0.5);
    expect(mid.x).toBeLessThan(start[0]);
    expect(mid.x).toBeGreaterThan(leftTurn[0] - 0.05);
  });
});

describe('basic MVP judgement', () => {
  it('uses a stroke-width unit of one sixth of the x-height and stage-1 timing x1.5', () => {
    expect(strokeWidthUnit()).toBeCloseTo(1 / 6, 8);
    expect(STAGE1_TIMING_SCALE).toBe(1.5);
  });

  it('awards Awesome when time and position are both tight', () => {
    const engine = new MvpJudgeEngine(letterCLower);
    const result = engine.considerHit(0, start[0], start[1]);
    expect(result?.label).toBe('Awesome!');
    expect(engine.score).toBe(300);
    expect(engine.combo).toBe(1);
  });

  it('takes the worse of time grade and position grade', () => {
    const engine = new MvpJudgeEngine(letterCLower);
    const result = engine.considerHit(0.4, start[0], start[1]);
    expect(result?.label).toBe('Great!');
  });

  it('marks Keep Going when the hit is outside the nice window', () => {
    const engine = new MvpJudgeEngine(letterCLower);
    const result = engine.considerHit(1.0, start[0], start[1]);
    expect(result?.label).toBe('Keep Going!');
    expect(engine.combo).toBe(0);
  });

  it('marks Keep Going if the pen lifts before the next key point', () => {
    const engine = new MvpJudgeEngine(letterCLower);
    engine.considerHit(0, start[0], start[1]);
    const miss = engine.notePenLift(0.4);
    expect(miss?.label).toBe('Keep Going!');
    expect(engine.combo).toBe(0);
  });

  it('auto-misses a key point after the late window if the pen never arrived', () => {
    const engine = new MvpJudgeEngine(letterCLower);
    const missed = engine.tick(0.8);
    expect(missed[0]?.label).toBe('Keep Going!');
  });
});

describe('single-pointer gate', () => {
  it('accepts the first pointer and ignores a second finger or palm', () => {
    expect(shouldAcceptPointer(null, 1)).toBe(true);
    expect(shouldAcceptPointer(1, 1)).toBe(true);
    expect(shouldAcceptPointer(1, 2)).toBe(false);
  });
});
