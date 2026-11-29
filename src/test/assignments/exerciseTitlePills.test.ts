import { describe, expect, it } from 'vitest';
import { buildExerciseTitlePills } from '@/lib/assignments/exerciseTitlePills';
import type { AdminAssignmentRow } from '@/lib/assignments/fetchAssignmentOverview';

function row(partial: Partial<AdminAssignmentRow> & { title: string }): AdminAssignmentRow {
  return {
    assignment_id: partial.assignment_id || Math.random().toString(36).slice(2),
    assignment_type: partial.assignment_type || 'memorization',
    student_id: partial.student_id || 's1',
    student_username: 'u',
    student_display_name: 'Student',
    title: partial.title,
    assigned_at: partial.assigned_at || '2026-11-01T00:00:00Z',
    assigned_by_username: 'admin',
    due_date: null,
    completed: partial.completed ?? false,
    completed_at: null,
    is_overdue: false,
    assigned_class: partial.assigned_class ?? '4A',
    status: partial.status ?? (partial.completed ? 'completed' : 'pending'),
    score: null,
    source: 'teacher',
  };
}

describe('buildExerciseTitlePills', () => {
  it('dedupes titles, counts assignees, sorts by latest assigned_at', () => {
    const pills = buildExerciseTitlePills([
      row({ title: 'Older', assigned_at: '2026-11-01T00:00:00Z', completed: false }),
      row({ title: 'RD7 Part C', assigned_at: '2026-11-20T00:00:00Z', completed: false }),
      row({ title: 'RD7 Part C', assigned_at: '2026-11-21T00:00:00Z', completed: true }),
      row({ title: 'RD7 Part C', assigned_at: '2026-11-10T00:00:00Z', completed: false }),
    ]);

    expect(pills.map((p) => p.title)).toEqual(['RD7 Part C', 'Older']);
    expect(pills[0].assignedCount).toBe(3);
    expect(pills[0].incompleteCount).toBe(2);
    expect(pills[0].latestAssignedAt).toBe('2026-11-21T00:00:00Z');
  });
});
