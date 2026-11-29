import type { LearningSystemGradeKey } from './types';

import { normalizeClasses } from '@/lib/users/classMembership';

/**
 * Derive Learning System grade key from users.classes (or legacy class string).
 * Equal multi-class: first successfully parsed class wins (DEC-20261102-12 + multi-class).
 * Aligned with essay-marking `parseGradeFromClassName` → P.1–P.6.
 * Returns null if unparseable — callers must not guess.
 */
export function parseLearningSystemGradeKey(
  classNameOrClasses?: string | string[] | null
): LearningSystemGradeKey | null {
  const list = normalizeClasses(classNameOrClasses);
  for (const name of list) {
    const match = name.match(/^(?:P\.?|Primary\s*)?([1-6])(?:[A-Za-z]|\b)/i);
    if (match) {
      return `P.${match[1]}` as LearningSystemGradeKey;
    }
  }
  return null;
}

export function isLearningSystemGradeKey(value: string): value is LearningSystemGradeKey {
  return ['P.1', 'P.2', 'P.3', 'P.4', 'P.5', 'P.6'].includes(value);
}
