import type { ExerciseType } from './types';
import { EXERCISE_TYPES } from './types';

const LEGACY_TO_HUB: Record<string, ExerciseType> = {
  spelling: 'spelling',
  memorization: 'memorization',
  proofreading: 'proofreading',
  reading: 'reading',
  srs: 'srs',
  spaced_repetition: 'srs',
  learning_system: 'learning_system',
  study_plan: 'study_plan',
  offline_manual: 'offline_manual',
  flashcards: 'flashcards',
  mindmap: 'mindmap',
  quiz: 'quiz',
};

/** Map legacy RPC / UI type strings onto hub `exercise_type`. */
export function toHubExerciseType(legacyOrHub: string): ExerciseType {
  const key = legacyOrHub.trim().toLowerCase();
  const mapped = LEGACY_TO_HUB[key];
  if (!mapped) {
    throw new Error(`Unknown assignment exercise type: ${legacyOrHub}`);
  }
  return mapped;
}

/**
 * Map hub type to the string older student/admin RPCs still emit
 * (`srs` → `spaced_repetition`).
 */
export function toLegacyAssignmentType(hub: ExerciseType): string {
  if (hub === 'srs') return 'spaced_repetition';
  return hub;
}

export function isExerciseType(value: string): value is ExerciseType {
  return (EXERCISE_TYPES as readonly string[]).includes(value);
}
