import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AssignedMemorizations from '../../components/AssignedMemorizations/AssignedMemorizations';

const rpcMock = vi.fn();

vi.mock('../../lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'student-1', role: 'student' },
    isUserView: false,
  }),
}));

describe('AssignedMemorizations multi-mode launch', () => {
  beforeEach(() => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValue({
      data: [
        {
          assignment_id: 'assign-1',
          assignment_type: 'memorization',
          title: 'River Poem',
          assigned_at: '2026-03-01T00:00:00Z',
          due_date: null,
          completed: false,
          completed_at: null,
          assigned_by_username: 'teacher',
          content_data: {
            content_id: 'content-1',
            original_text: 'The river runs.',
            selected_word_indices: [1, 2],
            practice_mode: 'memorization,shuffledGame,dictation',
          },
        },
      ],
      error: null,
    });
  });

  it('shows Classic, Game, and Dictation and passes the chosen mode', async () => {
    const onLoadContent = vi.fn();
    render(<AssignedMemorizations onLoadContent={onLoadContent} />);

    await waitFor(() => {
      expect(screen.getByText('River Poem')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /classic/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /game/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dictation/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /dictation/i }));
    expect(onLoadContent).toHaveBeenCalledWith(
      expect.objectContaining({
        practiceMode: 'dictation',
        assignmentId: 'assign-1',
        title: 'River Poem',
      })
    );
  });
});
