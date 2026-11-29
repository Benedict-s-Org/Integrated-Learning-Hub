import { supabase } from '@/lib/supabase';
import { isArchivedClassName } from '@/utils/archiveClassExporter';
import { getUserClasses } from '@/lib/users/classMembership';
import type { ExerciseType } from './types';
import { toHubExerciseType } from './exerciseTypeMap';

export type TypeStats = {
  total: number;
  completed: number;
  in_progress: number;
  ongoing?: number;
  overdue: number;
  completion_rate: number;
  avg_score?: number | null;
};

export type AssignmentOverviewPayload = {
  memorization?: TypeStats;
  spelling?: TypeStats;
  proofreading?: TypeStats;
  spaced_repetition?: TypeStats;
  reading?: TypeStats;
  learning_system?: TypeStats;
  study_plan?: TypeStats;
  offline_manual?: TypeStats;
  total_across_all_types?: {
    total: number;
    completed: number;
    in_progress: number;
    overdue: number;
  };
};

export type AdminAssignmentRow = {
  assignment_id: string;
  assignment_type: string;
  student_id: string;
  student_username: string;
  student_display_name: string;
  title: string;
  assigned_at: string;
  assigned_by_username: string | null;
  due_date: string | null;
  completed: boolean;
  completed_at: string | null;
  is_overdue: boolean;
  assignment_level?: number | null;
  assigned_class?: string | null;
  status?: string | null;
  score?: number | null;
  source?: string | null;
};

export async function fetchAssignmentOverview(): Promise<AssignmentOverviewPayload> {
  const { data, error } = await (supabase.rpc as any)('get_all_assignments_overview');
  if (error) throw error;
  return (data || {}) as AssignmentOverviewPayload;
}

export async function fetchAdminAssignments(params: {
  filterType?: string | 'all';
  filterStatus?: string | 'all';
  filterStudentId?: string | 'all';
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}): Promise<AdminAssignmentRow[]> {
  const filterType =
    !params.filterType || params.filterType === 'all'
      ? null
      : params.filterType === 'srs'
        ? 'spaced_repetition'
        : params.filterType;

  const { data, error } = await (supabase.rpc as any)('get_all_assignments_admin_view', {
    filter_type: filterType,
    filter_status:
      !params.filterStatus || params.filterStatus === 'all' ? null : params.filterStatus,
    filter_student_id:
      !params.filterStudentId || params.filterStudentId === 'all'
        ? null
        : params.filterStudentId,
    sort_by: params.sortBy || 'assigned_at',
    sort_order: params.sortOrder || 'desc',
  });
  if (error) throw error;

  // Legacy `class` until users.classes[] migration is applied.
  const { data: userData } = await supabase.from('users').select('id, class').eq('role', 'user');
  const nonArchived = new Set(
    (userData || [])
      .filter((u: any) => {
        const names = getUserClasses(u);
        return names.length === 0 || names.some((c) => !isArchivedClassName(c));
      })
      .map((u: any) => u.id as string),
  );

  return ((data as AdminAssignmentRow[]) || []).filter((row) => nonArchived.has(row.student_id));
}

export function filterMissingRows(rows: AdminAssignmentRow[]): AdminAssignmentRow[] {
  return rows.filter(
    (r) =>
      r.status === 'pending' ||
      (!r.completed && r.status !== 'ongoing') ||
      r.is_overdue,
  );
}

export function displayTypeLabel(type: string): string {
  try {
    const hub = toHubExerciseType(type);
    const labels: Record<ExerciseType, string> = {
      spelling: 'Spelling',
      memorization: 'Memorization',
      proofreading: 'Proofreading',
      reading: 'Reading',
      srs: 'SRS',
      learning_system: 'Learning System',
      study_plan: 'Study Plan',
      offline_manual: 'Offline Manual',
      flashcards: 'Flashcards',
      mindmap: 'Mindmap',
      quiz: 'Quiz',
    };
    return labels[hub];
  } catch {
    return type;
  }
}
