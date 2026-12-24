export type ReadingPracticeMode = 'unscramble' | 'proofreading' | 'advanced';

export interface ReadingPracticeModeQuestion {
  interaction_type?: string | null;
  order_index?: number | null;
  created_at?: string | null;
}

export function mapInteractionTypeToPracticeMode(
  interactionType?: string | null,
): ReadingPracticeMode {
  if (interactionType === 'proofreading') return 'proofreading';
  if (interactionType === 'full-typing') return 'advanced';
  return 'unscramble';
}

export function formatReadingPracticeModeLabel(mode: ReadingPracticeMode): string {
  if (mode === 'proofreading') return 'Proofreading';
  if (mode === 'advanced') return 'Advanced';
  return 'Unscramble';
}

export function resolveReadingPracticeMode(contentData?: {
  practice_mode?: string | null;
  interaction_type?: string | null;
} | null): ReadingPracticeMode {
  const storedMode = contentData?.practice_mode;
  if (storedMode === 'unscramble' || storedMode === 'proofreading' || storedMode === 'advanced') {
    return storedMode;
  }
  return mapInteractionTypeToPracticeMode(contentData?.interaction_type);
}

export function mapPracticeModeToInteractionType(
  mode: ReadingPracticeMode,
): 'aplus-coordinates' | 'proofreading' | 'full-typing' {
  if (mode === 'proofreading') return 'proofreading';
  if (mode === 'advanced') return 'full-typing';
  return 'aplus-coordinates';
}

export function isReadingPracticePlayQuestion(
  interactionType: string | null | undefined,
): boolean {
  return interactionType !== 'passage-crop';
}

export function questionMatchesPracticeMode(
  interactionType: string | null | undefined,
  mode: ReadingPracticeMode,
): boolean {
  return isReadingPracticePlayQuestion(interactionType)
    && mapInteractionTypeToPracticeMode(interactionType) === mode;
}

export function summarizePracticeQuestions(
  questions: Array<{ interaction_type?: string | null }>,
  mode: ReadingPracticeMode,
): { matchingCount: number; hiddenCount: number } {
  const playQuestions = questions.filter((question) =>
    isReadingPracticePlayQuestion(question.interaction_type),
  );
  const matchingCount = playQuestions.filter((question) =>
    questionMatchesPracticeMode(question.interaction_type, mode),
  ).length;
  return {
    matchingCount,
    hiddenCount: playQuestions.length - matchingCount,
  };
}

export function resolveStoredOrInferredPracticeMode(
  storedMode: string | null | undefined,
  questions: ReadingPracticeModeQuestion[],
): ReadingPracticeMode {
  if (storedMode === 'unscramble' || storedMode === 'proofreading' || storedMode === 'advanced') {
    return storedMode;
  }
  return inferPracticeModeFromQuestions(questions);
}

export function inferPracticeModeFromQuestions(
  questions: ReadingPracticeModeQuestion[],
): ReadingPracticeMode {
  const playQuestions = questions.filter((question) =>
    isReadingPracticePlayQuestion(question.interaction_type),
  );
  if (playQuestions.length === 0) return 'unscramble';

  const mappedModes = playQuestions.map((question) =>
    mapInteractionTypeToPracticeMode(question.interaction_type),
  );
  const uniqueModes = Array.from(new Set(mappedModes));
  if (uniqueModes.length === 1) return uniqueModes[0];

  const firstQuestion = [...playQuestions].sort((left, right) => {
    const leftOrder = left.order_index ?? 0;
    const rightOrder = right.order_index ?? 0;
    if (leftOrder !== rightOrder) return leftOrder - rightOrder;
    return String(left.created_at ?? '').localeCompare(String(right.created_at ?? ''));
  })[0];

  return mapInteractionTypeToPracticeMode(firstQuestion?.interaction_type);
}
