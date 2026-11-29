import { supabase } from '@/lib/supabase';
import type { AssignmentSource, ExerciseType } from './types';
import { PHASE2_ENABLED_TYPES } from './types';

export type CreateAssignmentsInput = {
  exerciseType: ExerciseType;
  exerciseId?: string | null;
  title?: string | null;
  dueDate?: string | null;
  targetUserIds?: string[];
  targetClassNames?: string[];
  metadata?: Record<string, unknown>;
  rewardCoins?: number | null;
  source?: AssignmentSource;
};

export type CreateAssignmentsResult = {
  inserted: number;
  assignmentIds: string[];
};

export function assertAssignableType(type: ExerciseType): void {
  if (!(PHASE2_ENABLED_TYPES as readonly string[]).includes(type)) {
    throw new Error(`Exercise type ${type} is not available yet`);
  }
}

export async function createAssignmentsUnified(
  input: CreateAssignmentsInput,
): Promise<CreateAssignmentsResult> {
  assertAssignableType(input.exerciseType);

  const hasUsers = (input.targetUserIds?.length ?? 0) > 0;
  const hasClasses = (input.targetClassNames?.length ?? 0) > 0;
  if (!hasUsers && !hasClasses) {
    throw new Error('Select at least one student or class.');
  }

  const { data, error } = await (supabase.rpc as any)('create_assignments_unified', {
    p_exercise_type: input.exerciseType,
    p_exercise_id: input.exerciseId ?? null,
    p_title: input.title ?? null,
    p_due_date: input.dueDate ?? null,
    p_target_user_ids: input.targetUserIds?.length ? input.targetUserIds : null,
    p_target_class_names: input.targetClassNames?.length ? input.targetClassNames : null,
    p_metadata: input.metadata ?? {},
    p_reward_coins: input.rewardCoins ?? null,
    p_source: input.source ?? 'teacher',
  });

  if (error) throw error;

  const payload = (data ?? {}) as { inserted?: number; assignment_ids?: string[] };
  return {
    inserted: Number(payload.inserted ?? 0),
    assignmentIds: Array.isArray(payload.assignment_ids) ? payload.assignment_ids : [],
  };
}
