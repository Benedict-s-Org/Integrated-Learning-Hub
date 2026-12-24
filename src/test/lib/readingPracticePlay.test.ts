import { describe, expect, it } from 'vitest';
import {
  canStartReadingPlay,
  filterQuestionsForPracticeMode,
  resolveReadingPlaySession,
  shouldMarkReadingAssignmentComplete,
} from '@/lib/reading/practicePlay';

const ASSIGNMENT_ID = '11111111-1111-4111-8111-111111111111';
const PRACTICE_ID = '22222222-2222-4222-8222-222222222222';

describe('reading practice shared play loader', () => {
  it('loads rearrange and aplus-coordinates questions for unscramble only', () => {
    expect(
      filterQuestionsForPracticeMode(
        [
          { id: '1', interaction_type: 'rearrange' },
          { id: '2', interaction_type: 'aplus-coordinates' },
          { id: '3', interaction_type: 'proofreading' },
          { id: '4', interaction_type: 'full-typing' },
          { id: '5', interaction_type: 'passage-crop' },
        ],
        'unscramble',
      ).map((question) => question.id),
    ).toEqual(['1', '2']);
  });

  it('loads only proofreading questions for proofreading', () => {
    expect(
      filterQuestionsForPracticeMode(
        [
          { id: '1', interaction_type: 'aplus-coordinates' },
          { id: '2', interaction_type: 'proofreading' },
        ],
        'proofreading',
      ).map((question) => question.id),
    ).toEqual(['2']);
  });

  it('loads only full-typing questions for advanced', () => {
    expect(
      filterQuestionsForPracticeMode(
        [
          { id: '1', interaction_type: 'rearrange' },
          { id: '2', interaction_type: 'aplus-coordinates' },
          { id: '3', interaction_type: 'full-typing' },
        ],
        'advanced',
      ).map((question) => question.id),
    ).toEqual(['3']);
  });
});

describe('reading practice play session rules', () => {
  it('lets admin preview start without an assignment id', () => {
    expect(
      canStartReadingPlay({
        isPreview: true,
        assignmentId: null,
      }),
    ).toBe(true);
  });

  it('blocks student play without a valid assignment id', () => {
    expect(canStartReadingPlay({ isPreview: false, assignmentId: null })).toBe(false);
    expect(canStartReadingPlay({ isPreview: false, assignmentId: PRACTICE_ID })).toBe(true);
    expect(canStartReadingPlay({ isPreview: false, assignmentId: 'not-an-id' })).toBe(false);
    expect(
      canStartReadingPlay({
        isPreview: false,
        assignmentId: PRACTICE_ID,
        practiceId: PRACTICE_ID,
      }),
    ).toBe(false);
  });

  it('does not mark an assignment complete during admin preview', () => {
    expect(
      shouldMarkReadingAssignmentComplete({
        isPreview: true,
        assignmentId: ASSIGNMENT_ID,
      }),
    ).toBe(false);
  });

  it('marks a student assignment complete only with a valid assignment id', () => {
    expect(
      shouldMarkReadingAssignmentComplete({
        isPreview: false,
        assignmentId: ASSIGNMENT_ID,
      }),
    ).toBe(true);
    expect(
      shouldMarkReadingAssignmentComplete({
        isPreview: false,
        assignmentId: null,
      }),
    ).toBe(false);
  });

  it('resolves stored practice mode and matching questions for preview and play', () => {
    const session = resolveReadingPlaySession({
      storedMode: 'advanced',
      questions: [
        { interaction_type: 'aplus-coordinates', order_index: 0 },
        { interaction_type: 'full-typing', order_index: 1 },
      ],
      isPreview: true,
    });

    expect(session.mode).toBe('advanced');
    expect(session.questions).toHaveLength(1);
    expect(session.questions[0].interaction_type).toBe('full-typing');
    expect(session.status).toBe('ready');
  });

  it('returns empty status when no matching questions load', () => {
    const session = resolveReadingPlaySession({
      storedMode: 'proofreading',
      questions: [{ interaction_type: 'full-typing', order_index: 0 }],
      isPreview: true,
    });

    expect(session.status).toBe('empty');
    expect(session.questions).toEqual([]);
  });

  it('returns guardrail status when a student has no valid assignment id', () => {
    const session = resolveReadingPlaySession({
      storedMode: 'unscramble',
      questions: [{ interaction_type: 'rearrange', order_index: 0 }],
      isPreview: false,
      assignmentId: null,
      practiceId: PRACTICE_ID,
    });

    expect(session.status).toBe('guardrail');
  });
});
