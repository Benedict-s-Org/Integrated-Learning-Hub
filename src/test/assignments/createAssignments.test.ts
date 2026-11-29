import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();

vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args),
  },
}));

import {
  assertAssignableType,
  createAssignmentsUnified,
} from '@/lib/assignments/createAssignments';

describe('assertAssignableType', () => {
  it('allows Phase 2 enabled types', () => {
    expect(() => assertAssignableType('spelling')).not.toThrow();
    expect(() => assertAssignableType('offline_manual')).not.toThrow();
  });

  it('rejects quiz flashcards mindmap', () => {
    expect(() => assertAssignableType('quiz')).toThrow(/not available/i);
    expect(() => assertAssignableType('flashcards')).toThrow(/not available/i);
    expect(() => assertAssignableType('mindmap')).toThrow(/not available/i);
  });
});

describe('createAssignmentsUnified', () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it('throws when no students or classes selected', async () => {
    await expect(
      createAssignmentsUnified({ exerciseType: 'spelling', exerciseId: 'p1' }),
    ).rejects.toThrow(/at least one student or class/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('calls create_assignments_unified with expected payload', async () => {
    rpc.mockResolvedValue({
      data: { inserted: 2, assignment_ids: ['a', 'b'] },
      error: null,
    });

    const result = await createAssignmentsUnified({
      exerciseType: 'learning_system',
      targetUserIds: ['u1', 'u2'],
      metadata: { grade_key: 'P.3' },
      title: 'LS set',
    });

    expect(rpc).toHaveBeenCalledWith('create_assignments_unified', {
      p_exercise_type: 'learning_system',
      p_exercise_id: null,
      p_title: 'LS set',
      p_due_date: null,
      p_target_user_ids: ['u1', 'u2'],
      p_target_class_names: null,
      p_metadata: { grade_key: 'P.3' },
      p_reward_coins: null,
      p_source: 'teacher',
    });
    expect(result).toEqual({ inserted: 2, assignmentIds: ['a', 'b'] });
  });
});
