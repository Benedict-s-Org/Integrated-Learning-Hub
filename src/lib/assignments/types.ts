export type ExerciseType =
  | 'spelling'
  | 'memorization'
  | 'proofreading'
  | 'reading'
  | 'srs'
  | 'learning_system'
  | 'study_plan'
  | 'offline_manual'
  | 'flashcards'
  | 'mindmap'
  | 'quiz';

export type AssignmentStatus = 'pending' | 'completed' | 'ongoing';

export type AssignmentSource = 'teacher' | 'auto_recommend' | 'offline_manual';

export const EXERCISE_TYPES: readonly ExerciseType[] = [
  'spelling',
  'memorization',
  'proofreading',
  'reading',
  'srs',
  'learning_system',
  'study_plan',
  'offline_manual',
  'flashcards',
  'mindmap',
  'quiz',
] as const;

export const ONGOING_EXERCISE_TYPES: readonly ExerciseType[] = [
  'srs',
  'study_plan',
] as const;

export const PHASE2_ENABLED_TYPES: readonly ExerciseType[] = [
  'spelling',
  'memorization',
  'proofreading',
  'reading',
  'srs',
  'learning_system',
  'study_plan',
  'offline_manual',
] as const;
