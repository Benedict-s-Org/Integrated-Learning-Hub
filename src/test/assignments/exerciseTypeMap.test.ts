import { describe, it, expect } from 'vitest';
import {
  toHubExerciseType,
  toLegacyAssignmentType,
  isExerciseType,
} from '@/lib/assignments/exerciseTypeMap';

describe('toHubExerciseType', () => {
  it('maps spaced_repetition to srs', () => {
    expect(toHubExerciseType('spaced_repetition')).toBe('srs');
  });

  it('keeps srs as srs', () => {
    expect(toHubExerciseType('srs')).toBe('srs');
  });

  it('maps known digital types', () => {
    expect(toHubExerciseType('spelling')).toBe('spelling');
    expect(toHubExerciseType('Reading')).toBe('reading');
    expect(toHubExerciseType('learning_system')).toBe('learning_system');
  });

  it('throws on unknown type', () => {
    expect(() => toHubExerciseType('unknown_module')).toThrow(
      /Unknown assignment exercise type/i,
    );
  });
});

describe('toLegacyAssignmentType', () => {
  it('maps srs back to spaced_repetition', () => {
    expect(toLegacyAssignmentType('srs')).toBe('spaced_repetition');
  });

  it('leaves other hub types unchanged', () => {
    expect(toLegacyAssignmentType('spelling')).toBe('spelling');
    expect(toLegacyAssignmentType('offline_manual')).toBe('offline_manual');
  });
});

describe('isExerciseType', () => {
  it('accepts allow-list values only', () => {
    expect(isExerciseType('quiz')).toBe(true);
    expect(isExerciseType('spaced_repetition')).toBe(false);
  });
});
