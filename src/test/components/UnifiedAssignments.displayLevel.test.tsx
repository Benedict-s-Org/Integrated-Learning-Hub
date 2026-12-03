import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { UnifiedAssignments } from '../../components/UnifiedAssignments/UnifiedAssignments';

const rpcMock = vi.fn();
const authState = {
  user: {
    id: 'student-1',
    role: 'user',
    memorization_level: 3,
    spelling_level: 2,
    proofreading_level: 2,
  },
  isUserView: false,
};

vi.mock('../../lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => authState,
}));

describe('UnifiedAssignments display level', () => {
  beforeEach(() => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValue({
      data: [
        {
          assignment_id: 'm1',
          assignment_type: 'memorization',
          title: 'RD7 Part C',
          assigned_at: '2026-12-03T00:00:00Z',
          assigned_by_username: 'teacher',
          due_date: null,
          completed: false,
          completed_at: null,
          is_overdue: false,
          assignment_level: 1,
          content_data: {
            content_id: 'c1',
            original_text: 'Hello world',
            selected_word_indices: [0],
            practice_mode: 'memorization,shuffledGame,dictation',
          },
        },
        {
          assignment_id: 'ls1',
          assignment_type: 'learning_system',
          title: 'Learning System practice',
          assigned_at: '2026-11-12T00:00:00Z',
          assigned_by_username: 'teacher',
          due_date: null,
          completed: false,
          completed_at: null,
          is_overdue: false,
          assignment_level: 1,
          content_data: { grade_key: 'P.4' },
        },
      ],
      error: null,
    });
  });

  it('shows student memorization level and mode buttons; hides learning_system LV badge', async () => {
    render(
      <UnifiedAssignments
        onLoadMemorization={vi.fn()}
        onLoadSpelling={vi.fn()}
        onLoadProofreading={vi.fn()}
        onLoadSpacedRepetition={vi.fn()}
        onLoadLearningSystem={vi.fn()}
        onLoadReading={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('RD7 Part C')).toBeInTheDocument();
    });

    expect(screen.getByText('LV 3')).toBeInTheDocument();
    expect(screen.queryByText('LV 1')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /classic/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /game/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dictation/i })).toBeInTheDocument();
  });
});
