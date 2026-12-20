import { describe, expect, it } from 'vitest';
import { letterCLower } from '@/components/ipad/CursivePractice/letterBlueprints/c_lower';
import {
  COUNT_IN_BEATS,
  MVP_LETTER_C_ID,
  MVP_LETTER_C_BPM,
  beatDurationSeconds,
  countInLabel,
  songBeatFromElapsed,
  writingBeatFromSongBeat,
} from '@/components/ipad/CursivePractice/mvp/rhythmClockMath';
import {
  canvasToGrid,
  createGridLayout,
  gridToCanvas,
} from '@/components/ipad/CursivePractice/mvp/cursiveGridLayout';

describe('MVP letter c blueprint', () => {
  it('uses lowercase c, round family, 3 beats, and counterclockwise main stroke', () => {
    expect(letterCLower.id).toBe('c_lower');
    expect(letterCLower.char).toBe('c');
    expect(letterCLower.family).toBe('round');
    expect(letterCLower.beats).toBe(3);
    expect(letterCLower.strokes).toHaveLength(1);
    expect(letterCLower.strokes[0].type).toBe('main');
    expect(letterCLower.strokes[0].direction).toBe('counterclockwise');
  });

  it('stores 20–60 path points on the four-line grid', () => {
    const points = letterCLower.strokes[0].points;
    expect(points.length).toBeGreaterThanOrEqual(20);
    expect(points.length).toBeLessThanOrEqual(60);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(letterCLower.width + 0.05);
      expect(y).toBeGreaterThanOrEqual(-0.05);
      expect(y).toBeLessThanOrEqual(1.15);
    }
  });

  it('starts near the baseline and places S/T/T/L key points on the spec beats', () => {
    const { points, keyPoints } = letterCLower.strokes[0];
    expect(points[0][1]).toBeLessThanOrEqual(0.12);

    expect(keyPoints.map((kp) => kp.kind)).toEqual(['start', 'turn', 'turn', 'link']);
    expect(keyPoints.map((kp) => kp.beat)).toEqual([0, 1, 2, 2.5]);

    const start = points[keyPoints[0].pointIndex];
    const leftTurn = points[keyPoints[1].pointIndex];
    const bottom = points[keyPoints[2].pointIndex];
    const link = points[keyPoints[3].pointIndex];

    expect(start[1]).toBeGreaterThanOrEqual(0.85);
    expect(start[0]).toBeGreaterThan(leftTurn[0]);
    expect(bottom[1]).toBeLessThanOrEqual(0.12);
    expect(link[0]).toBeGreaterThan(bottom[0]);
    expect(link[1]).toBeGreaterThan(bottom[1]);
  });
});

describe('four-line grid conversion', () => {
  it('maps baseline 0, midline 1, top 2, and descender -1 with y flipped for canvas', () => {
    const layout = createGridLayout(1024, 768);
    const baseline = gridToCanvas(0, 0, layout);
    const midline = gridToCanvas(0, 1, layout);
    const top = gridToCanvas(0, 2, layout);
    const descender = gridToCanvas(0, -1, layout);

    expect(layout.unitPx).toBeGreaterThan(0);
    expect(midline.y).toBeCloseTo(baseline.y - layout.unitPx, 5);
    expect(top.y).toBeCloseTo(baseline.y - 2 * layout.unitPx, 5);
    expect(descender.y).toBeCloseTo(baseline.y + layout.unitPx, 5);
    expect(midline.x).toBeCloseTo(baseline.x, 5);
  });

  it('round-trips grid coordinates through canvas pixels', () => {
    const layout = createGridLayout(800, 600);
    const sample = { x: 0.62, y: 0.98 };
    const pixel = gridToCanvas(sample.x, sample.y, layout);
    const back = canvasToGrid(pixel.x, pixel.y, layout);
    expect(back.x).toBeCloseTo(sample.x, 5);
    expect(back.y).toBeCloseTo(sample.y, 5);
  });

  it('keeps the four-line writing band inside the canvas', () => {
    const layout = createGridLayout(640, 480);
    expect(layout.originX).toBeGreaterThan(0);
    expect(layout.topY).toBeGreaterThan(0);
    expect(layout.descenderY).toBeLessThan(480);
  });
});

describe('AudioContext master-clock math', () => {
  it('uses 66 BPM and 4 count-in beats for the MVP card', () => {
    expect(MVP_LETTER_C_ID).toBe('mvp-letter-c');
    expect(MVP_LETTER_C_BPM).toBe(66);
    expect(COUNT_IN_BEATS).toBe(4);
    expect(beatDurationSeconds(66)).toBeCloseTo(60 / 66, 8);
  });

  it('converts elapsed audio time into song beat without using frame counts', () => {
    expect(songBeatFromElapsed(0, 66)).toBe(0);
    expect(songBeatFromElapsed(60 / 66, 66)).toBeCloseTo(1, 8);
    expect(songBeatFromElapsed(4 * (60 / 66), 66)).toBeCloseTo(4, 8);
  });

  it('treats count-in as negative writing beats, then Go at writing beat 0', () => {
    expect(writingBeatFromSongBeat(0)).toBe(-4);
    expect(writingBeatFromSongBeat(3)).toBe(-1);
    expect(writingBeatFromSongBeat(4)).toBe(0);
  });

  it('labels the 4-beat count-in as 1, 2, 3, 4, then Go', () => {
    expect(countInLabel(-0.01)).toBe('Ready');
    expect(countInLabel(0)).toBe('1');
    expect(countInLabel(0.99)).toBe('1');
    expect(countInLabel(1)).toBe('2');
    expect(countInLabel(2)).toBe('3');
    expect(countInLabel(3)).toBe('4');
    expect(countInLabel(4)).toBe('Go!');
    expect(countInLabel(4.4)).toBe('Go!');
    expect(countInLabel(5)).toBeNull();
  });
});
