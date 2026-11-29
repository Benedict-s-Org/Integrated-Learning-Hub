import type { AdminAssignmentRow } from './fetchAssignmentOverview';

export type ExerciseTitlePill = {
  title: string;
  assignedCount: number;
  incompleteCount: number;
  latestAssignedAt: string;
};

/**
 * Build unique exercise-title pills from assignment rows already scoped
 * by type / class (and other list filters the caller applied).
 * Sorted by newest assignment time first.
 */
export function buildExerciseTitlePills(
  rows: AdminAssignmentRow[],
): ExerciseTitlePill[] {
  const map = new Map<string, ExerciseTitlePill>();

  for (const row of rows) {
    const title = (row.title || '').trim() || 'Untitled';
    const existing = map.get(title);
    const incomplete =
      row.status === 'ongoing'
        ? false
        : !row.completed && row.status !== 'completed';
    const assignedAt = row.assigned_at || '';

    if (!existing) {
      map.set(title, {
        title,
        assignedCount: 1,
        incompleteCount: incomplete ? 1 : 0,
        latestAssignedAt: assignedAt,
      });
      continue;
    }

    existing.assignedCount += 1;
    if (incomplete) existing.incompleteCount += 1;
    if (assignedAt && assignedAt > existing.latestAssignedAt) {
      existing.latestAssignedAt = assignedAt;
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.latestAssignedAt === b.latestAssignedAt) {
      return a.title.localeCompare(b.title);
    }
    return a.latestAssignedAt < b.latestAssignedAt ? 1 : -1;
  });
}

export const EXERCISE_PILL_COLLAPSE_LIMIT = 8;
