import { describe, expect, it } from 'vitest';
import {
  CREATE_SET_BPM_DEFAULT,
  CREATE_SET_BPM_MAX,
  CREATE_SET_BPM_MIN,
  clampCreateSetBpm,
} from '@/components/ipad/CursivePractice/createSet/bpm';
import {
  canDrawCreateSetPath,
  canStartCreateSetPlayback,
  validateTargetWord,
} from '@/components/ipad/CursivePractice/createSet/targetWord';
import {
  createSetGridUnitsPerBeat,
  createSetPathLength,
  createSetPlaybackBeats,
  pointAlongCreateSetPath,
  type CreateSetStroke,
} from '@/components/ipad/CursivePractice/createSet/strokePath';

const shortStroke: CreateSetStroke = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
];

const twoStrokes: CreateSetStroke[] = [
  [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ],
  [
    { x: 3, y: 0 },
    { x: 3, y: 1 },
  ],
];

describe('Create Set target word validation', () => {
  it('accepts one English word in any letter case', () => {
    expect(validateTargetWord('cat')).toEqual({ ok: true, word: 'cat', error: null });
    expect(validateTargetWord('Cat')).toEqual({ ok: true, word: 'Cat', error: null });
  });

  it('rejects empty text, any spaces, numbers, and symbols with English errors', () => {
    expect(validateTargetWord('')).toEqual({
      ok: false,
      word: '',
      error: 'Enter an English word.',
    });
    expect(validateTargetWord('   ')).toEqual({
      ok: false,
      word: '   ',
      error: 'Use English letters only.',
    });
    expect(validateTargetWord(' cat')).toEqual({
      ok: false,
      word: ' cat',
      error: 'Use English letters only.',
    });
    expect(validateTargetWord('cat ')).toEqual({
      ok: false,
      word: 'cat ',
      error: 'Use English letters only.',
    });
    expect(validateTargetWord('cat dog')).toEqual({
      ok: false,
      word: 'cat dog',
      error: 'Use English letters only.',
    });
    expect(validateTargetWord('cat2')).toEqual({
      ok: false,
      word: 'cat2',
      error: 'Use English letters only.',
    });
    expect(validateTargetWord('cat!')).toEqual({
      ok: false,
      word: 'cat!',
      error: 'Use English letters only.',
    });
  });

  it('blocks drawing, Preview, and Test until the word is valid and path has real length', () => {
    const invalid = validateTargetWord('c a');
    const valid = validateTargetWord('cat');
    const twoIsolatedDots: CreateSetStroke[] = [[{ x: 0, y: 0 }], [{ x: 1, y: 0 }]];
    const strokeWithDot: CreateSetStroke[] = [shortStroke, [{ x: 0.5, y: 1.3 }]];

    expect(canDrawCreateSetPath(invalid)).toBe(false);
    expect(canStartCreateSetPlayback(invalid, [shortStroke])).toBe(false);
    expect(canDrawCreateSetPath(valid)).toBe(true);
    expect(canStartCreateSetPlayback(valid, [])).toBe(false);
    expect(canStartCreateSetPlayback(valid, [[{ x: 0, y: 0 }]])).toBe(false);
    expect(canStartCreateSetPlayback(valid, twoIsolatedDots)).toBe(false);
    expect(canStartCreateSetPlayback(valid, [[{ x: 0, y: 0 }, { x: 0, y: 0 }]])).toBe(false);
    expect(canStartCreateSetPlayback(valid, [shortStroke])).toBe(true);
    expect(canStartCreateSetPlayback(valid, strokeWithDot)).toBe(true);
  });
});

describe('Create Set BPM clamp', () => {
  it('defaults to 66 and clamps to 40–120', () => {
    expect(CREATE_SET_BPM_DEFAULT).toBe(66);
    expect(CREATE_SET_BPM_MIN).toBe(40);
    expect(CREATE_SET_BPM_MAX).toBe(120);
    expect(clampCreateSetBpm(undefined)).toBe(66);
    expect(clampCreateSetBpm(Number.NaN)).toBe(66);
    expect(clampCreateSetBpm(66)).toBe(66);
    expect(clampCreateSetBpm(12)).toBe(40);
    expect(clampCreateSetBpm(180)).toBe(120);
    expect(clampCreateSetBpm(80.4)).toBe(80);
  });
});

describe('Create Set path length and constant-speed orb', () => {
  it('measures total length across multiple strokes and ignores pen lifts as a reset', () => {
    expect(createSetPathLength([shortStroke])).toBeCloseTo(1, 5);
    expect(createSetPathLength(twoStrokes)).toBeCloseTo(2, 5);
  });

  it('moves 1 grid unit per beat at 66 BPM and scales that rate with BPM', () => {
    expect(createSetGridUnitsPerBeat(66)).toBeCloseTo(1, 5);
    expect(createSetGridUnitsPerBeat(132)).toBeCloseTo(2, 5);
    expect(createSetGridUnitsPerBeat(33)).toBeCloseTo(0.5, 5);
    expect(createSetPlaybackBeats([shortStroke], 66)).toBeCloseTo(1, 5);
    expect(createSetPlaybackBeats(twoStrokes, 66)).toBeCloseTo(2, 5);
    expect(createSetPlaybackBeats([shortStroke], 33)).toBeCloseTo(2, 5);
  });

  it('interpolates at constant speed and continues onto the next stroke after a pen lift', () => {
    expect(pointAlongCreateSetPath(twoStrokes, 0, 66)).toEqual({ x: 0, y: 0 });
    expect(pointAlongCreateSetPath(twoStrokes, 0.5, 66)).toEqual({ x: 0.5, y: 0 });
    expect(pointAlongCreateSetPath(twoStrokes, 1, 66)).toEqual({ x: 3, y: 0 });
    expect(pointAlongCreateSetPath(twoStrokes, 1.5, 66)).toEqual({ x: 3, y: 0.5 });
    expect(pointAlongCreateSetPath(twoStrokes, 2, 66)).toEqual({ x: 3, y: 1 });
    expect(pointAlongCreateSetPath(twoStrokes, 9, 66)).toEqual({ x: 3, y: 1 });
    expect(pointAlongCreateSetPath(twoStrokes, -1, 66)).toEqual({ x: 0, y: 0 });
  });
});
