import { describe, expect, it } from 'vitest';
import {
  formatReadingPracticeModeLabel,
  inferPracticeModeFromQuestions,
  mapInteractionTypeToPracticeMode,
  mapPracticeModeToInteractionType,
  questionMatchesPracticeMode,
  resolveReadingPracticeMode,
  resolveStoredOrInferredPracticeMode,
  summarizePracticeQuestions,
} from '@/lib/reading/practiceMode';

describe('reading practice mode mapping', () => {
  it('maps rearrange and aplus-coordinates to unscramble', () => {
    expect(mapInteractionTypeToPracticeMode('rearrange')).toBe('unscramble');
    expect(mapInteractionTypeToPracticeMode('aplus-coordinates')).toBe('unscramble');
  });

  it('maps proofreading and full-typing to their practice modes', () => {
    expect(mapInteractionTypeToPracticeMode('proofreading')).toBe('proofreading');
    expect(mapInteractionTypeToPracticeMode('full-typing')).toBe('advanced');
  });

  it('falls back unknown or empty interaction types to unscramble', () => {
    expect(mapInteractionTypeToPracticeMode(null)).toBe('unscramble');
    expect(mapInteractionTypeToPracticeMode('passage-crop')).toBe('unscramble');
  });
});

describe('reading practice mode backfill', () => {
  it('uses unscramble when a practice has no questions', () => {
    expect(inferPracticeModeFromQuestions([])).toBe('unscramble');
  });

  it('uses the shared mode when every question maps to the same mode', () => {
    expect(
      inferPracticeModeFromQuestions([
        { interaction_type: 'rearrange', order_index: 1, created_at: '2026-03-01T00:00:00Z' },
        { interaction_type: 'aplus-coordinates', order_index: 2, created_at: '2026-03-02T00:00:00Z' },
      ]),
    ).toBe('unscramble');

    expect(
      inferPracticeModeFromQuestions([
        { interaction_type: 'proofreading', order_index: 0, created_at: '2026-03-01T00:00:00Z' },
        { interaction_type: 'proofreading', order_index: 1, created_at: '2026-03-02T00:00:00Z' },
      ]),
    ).toBe('proofreading');

    expect(
      inferPracticeModeFromQuestions([
        { interaction_type: 'full-typing', order_index: 0, created_at: '2026-03-01T00:00:00Z' },
      ]),
    ).toBe('advanced');
  });

  it('uses the first question by order_index, then created_at, when modes are mixed', () => {
    expect(
      inferPracticeModeFromQuestions([
        { interaction_type: 'proofreading', order_index: 2, created_at: '2026-03-01T00:00:00Z' },
        { interaction_type: 'full-typing', order_index: 1, created_at: '2026-03-03T00:00:00Z' },
        { interaction_type: 'rearrange', order_index: 1, created_at: '2026-03-02T00:00:00Z' },
      ]),
    ).toBe('unscramble');
  });
});

describe('reading practice mode display', () => {
  it('formats stored modes as Unscramble, Proofreading, and Advanced', () => {
    expect(formatReadingPracticeModeLabel('unscramble')).toBe('Unscramble');
    expect(formatReadingPracticeModeLabel('proofreading')).toBe('Proofreading');
    expect(formatReadingPracticeModeLabel('advanced')).toBe('Advanced');
  });

  it('never returns Proofread or Advance', () => {
    expect(formatReadingPracticeModeLabel('proofreading')).not.toBe('Proofread');
    expect(formatReadingPracticeModeLabel('advanced')).not.toBe('Advance');
  });

  it('prefers payload practice_mode over the first question interaction_type', () => {
    expect(
      resolveReadingPracticeMode({
        practice_mode: 'advanced',
        interaction_type: 'proofreading',
      }),
    ).toBe('advanced');
  });

  it('falls back to interaction_type only when practice_mode is missing', () => {
    expect(resolveReadingPracticeMode({ interaction_type: 'full-typing' })).toBe('advanced');
    expect(resolveReadingPracticeMode({})).toBe('unscramble');
  });
});

describe('reading practice mode persistence helpers', () => {
  it('saves each locked mode to the matching interaction_type', () => {
    expect(mapPracticeModeToInteractionType('unscramble')).toBe('aplus-coordinates');
    expect(mapPracticeModeToInteractionType('proofreading')).toBe('proofreading');
    expect(mapPracticeModeToInteractionType('advanced')).toBe('full-typing');
  });

  it('treats rearrange and aplus-coordinates as matching unscramble questions', () => {
    expect(questionMatchesPracticeMode('rearrange', 'unscramble')).toBe(true);
    expect(questionMatchesPracticeMode('aplus-coordinates', 'unscramble')).toBe(true);
    expect(questionMatchesPracticeMode('proofreading', 'unscramble')).toBe(false);
    expect(questionMatchesPracticeMode('full-typing', 'advanced')).toBe(true);
  });

  it('counts matching questions separately from hidden leftover questions', () => {
    expect(
      summarizePracticeQuestions(
        [
          { interaction_type: 'aplus-coordinates' },
          { interaction_type: 'rearrange' },
          { interaction_type: 'proofreading' },
          { interaction_type: 'full-typing' },
        ],
        'unscramble',
      ),
    ).toEqual({ matchingCount: 2, hiddenCount: 2 });
  });

  it('ignores passage-crop rows when counting practice questions', () => {
    expect(
      summarizePracticeQuestions(
        [
          { interaction_type: 'aplus-coordinates' },
          { interaction_type: 'passage-crop' },
          { interaction_type: 'proofreading' },
        ],
        'unscramble',
      ),
    ).toEqual({ matchingCount: 1, hiddenCount: 1 });
  });

  it('prefers a stored practice_mode over inferred question modes', () => {
    expect(
      resolveStoredOrInferredPracticeMode('advanced', [
        { interaction_type: 'proofreading', order_index: 0, created_at: '2026-03-01T00:00:00Z' },
      ]),
    ).toBe('advanced');
  });

  it('falls back to the backfill rule when stored practice_mode is missing', () => {
    expect(
      resolveStoredOrInferredPracticeMode(null, [
        { interaction_type: 'full-typing', order_index: 0, created_at: '2026-03-01T00:00:00Z' },
      ]),
    ).toBe('advanced');
    expect(resolveStoredOrInferredPracticeMode(undefined, [])).toBe('unscramble');
  });
});
