import {
  isReadingPracticePlayQuestion,
  questionMatchesPracticeMode,
  resolveStoredOrInferredPracticeMode,
  type ReadingPracticeMode,
  type ReadingPracticeModeQuestion,
} from '@/lib/reading/practiceMode';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface ReadingPlayQuestion extends ReadingPracticeModeQuestion {
  id?: string;
}

export function isValidReadingAssignmentId(assignmentId?: string | null): boolean {
  return Boolean(assignmentId && UUID_PATTERN.test(assignmentId));
}

export function filterQuestionsForPracticeMode<T extends ReadingPlayQuestion>(
  questions: T[],
  mode: ReadingPracticeMode,
): T[] {
  return questions.filter(
    (question) =>
      isReadingPracticePlayQuestion(question.interaction_type)
      && questionMatchesPracticeMode(question.interaction_type, mode),
  );
}

export function canStartReadingPlay(params: {
  isPreview?: boolean;
  assignmentId?: string | null;
  practiceId?: string | null;
}): boolean {
  if (params.isPreview) return true;
  if (!isValidReadingAssignmentId(params.assignmentId)) return false;
  if (params.practiceId && params.assignmentId === params.practiceId) return false;
  return true;
}

export function shouldMarkReadingAssignmentComplete(params: {
  isPreview?: boolean;
  assignmentId?: string | null;
  practiceId?: string | null;
}): boolean {
  if (params.isPreview) return false;
  return canStartReadingPlay(params);
}

export function resolveReadingPlaySession<T extends ReadingPlayQuestion>(params: {
  storedMode?: string | null;
  questions: T[];
  isPreview?: boolean;
  assignmentId?: string | null;
  practiceId?: string | null;
}): {
  mode: ReadingPracticeMode;
  questions: T[];
  status: 'ready' | 'empty' | 'guardrail';
} {
  const playQuestions = params.questions.filter((question) =>
    isReadingPracticePlayQuestion(question.interaction_type),
  );
  const mode = resolveStoredOrInferredPracticeMode(params.storedMode, playQuestions);
  const questions = filterQuestionsForPracticeMode(playQuestions, mode);

  if (!canStartReadingPlay(params)) {
    return { mode, questions: [], status: 'guardrail' };
  }

  if (questions.length === 0) {
    return { mode, questions, status: 'empty' };
  }

  return { mode, questions, status: 'ready' };
}
