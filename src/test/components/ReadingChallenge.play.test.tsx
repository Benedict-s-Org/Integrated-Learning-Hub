import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReadingChallenge } from '../../components/reading/ReadingChallenge';

const ASSIGNMENT_ID = '11111111-1111-4111-8111-111111111111';
const PRACTICE_ID = '22222222-2222-4222-8222-222222222222';

const rpcMock = vi.fn();
const practiceState = {
  practice_mode: 'advanced' as string | null,
  title: 'Advanced Practice',
  passage_image_url: '',
};
let questionRows: Array<Record<string, unknown>> = [];

function createQuery(table: string) {
  const query: any = {
    select: () => query,
    eq: () => query,
    in: () => query,
    order: async () => {
      if (table === 'reading_questions') {
        return { data: questionRows, error: null };
      }
      return { data: [], error: null };
    },
    single: async () => {
      if (table === 'reading_practices') {
        return {
          data: {
            id: PRACTICE_ID,
            ...practiceState,
          },
          error: null,
        };
      }
      return { data: { id: 'student-1' }, error: null };
    },
    insert: async () => ({ data: null, error: null }),
  };
  return query;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => createQuery(table),
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}));

vi.mock('@/components/assessment/analysis/geminiClient', () => ({
  verifySentenceWithAI: vi.fn(async (userAnswer: string, correctAnswer: string) => ({
    isCorrect: userAnswer.trim().toLowerCase() === correctAnswer.trim().toLowerCase(),
    explanation: '',
  })),
}));

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

describe('ReadingChallenge play and preview', () => {
  beforeEach(() => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValue({ error: null });
    practiceState.practice_mode = 'advanced';
    practiceState.title = 'Advanced Practice';
    questionRows = [
      {
        id: 'q-advanced',
        question_text: 'Type the sentence',
        correct_answer: 'The cat sat.',
        interaction_type: 'full-typing',
        level: 1,
        metadata: {},
        evidence_coords: null,
        order_index: 0,
      },
    ];
  });

  it('opens admin preview in the stored Advanced mode without a mode switcher', async () => {
    render(
      <ReadingChallenge
        practiceId={PRACTICE_ID}
        studentId="student-1"
        isPreview
        onComplete={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    expect(await screen.findByText(/type the entire sentence exactly/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /advance mode/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^unscramble$/i })).not.toBeInTheDocument();
    expect(screen.getByText('Advanced')).toBeInTheDocument();
  });

  it('opens proofreading preview instead of defaulting to Unscramble', async () => {
    practiceState.practice_mode = 'proofreading';
    practiceState.title = 'Proofreading Practice';
    questionRows = [
      {
        id: 'q-proof',
        question_text: 'Find the error',
        correct_answer: 'went',
        error_sentence: 'She go home.',
        error: 'go',
        interaction_type: 'proofreading',
        level: 1,
        metadata: {},
        evidence_coords: null,
        order_index: 0,
      },
    ];

    render(
      <ReadingChallenge
        practiceId={PRACTICE_ID}
        studentId="student-1"
        isPreview
        onComplete={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    expect(await screen.findByText('She')).toBeInTheDocument();
    expect(screen.getByText('go')).toBeInTheDocument();
    expect(screen.getByText('Proofreading')).toBeInTheDocument();
    expect(screen.queryByText(/type the entire sentence exactly/i)).not.toBeInTheDocument();
  });

  it('shows an empty state and Back when no matching questions load', async () => {
    const onExit = vi.fn();
    questionRows = [
      {
        id: 'q-hidden',
        question_text: 'Hidden leftover',
        correct_answer: 'Hidden',
        interaction_type: 'proofreading',
        level: 1,
        metadata: {},
        evidence_coords: null,
        order_index: 0,
      },
    ];

    render(
      <ReadingChallenge
        practiceId={PRACTICE_ID}
        studentId="student-1"
        isPreview
        onComplete={vi.fn()}
        onExit={onExit}
      />,
    );

    expect(await screen.findByText(/this practice has no questions yet/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(onExit).toHaveBeenCalled();
  });

  it('blocks student play without a valid assignment id', async () => {
    const onExit = vi.fn();

    render(
      <ReadingChallenge
        practiceId={PRACTICE_ID}
        studentId="student-1"
        onComplete={vi.fn()}
        onExit={onExit}
      />,
    );

    expect(await screen.findByText(/this reading assignment is unavailable/i)).toBeInTheDocument();
    expect(screen.queryByText(/type the entire sentence exactly/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back to reading practice/i }));
    expect(onExit).toHaveBeenCalled();
  });

  it('does not mark an assignment complete when admin preview finishes', async () => {
    const onComplete = vi.fn();

    render(
      <ReadingChallenge
        practiceId={PRACTICE_ID}
        studentId="student-1"
        isPreview
        assignmentId={ASSIGNMENT_ID}
        onComplete={onComplete}
        onExit={vi.fn()}
      />,
    );

    const input = await screen.findByPlaceholderText(/type your answer here/i);
    fireEvent.change(input, { target: { value: 'The cat sat.' } });
    fireEvent.click(screen.getByRole('button', { name: /check answer/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /next challenge/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /next challenge/i }));

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('marks a student assignment complete with the real assignment id', async () => {
    const onComplete = vi.fn();

    render(
      <ReadingChallenge
        practiceId={PRACTICE_ID}
        studentId="student-1"
        assignmentId={ASSIGNMENT_ID}
        onComplete={onComplete}
        onExit={vi.fn()}
      />,
    );

    const input = await screen.findByPlaceholderText(/type your answer here/i);
    fireEvent.change(input, { target: { value: 'The cat sat.' } });
    fireEvent.click(screen.getByRole('button', { name: /check answer/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /next challenge/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /next challenge/i }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith('mark_assignment_complete', {
        p_assignment_id: ASSIGNMENT_ID,
        p_assignment_type: 'reading',
      });
    });
    expect(onComplete).toHaveBeenCalled();
  });
});
