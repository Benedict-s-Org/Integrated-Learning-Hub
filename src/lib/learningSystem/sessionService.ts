/**
 * Learning System session builder: load eligibility context, compose a set, persist set row.
 */

import { supabase } from '@/integrations/supabase/client';
import { fetchGradeTaughtChecklist } from './checklistService';
import {
  fetchNotionMicroSkills,
  fetchNotionProofreadingItems,
  fetchNotionSrsQuestions,
  groupProofreadingBank,
} from './notionCatalog';
import { hongKongDateIso } from './curriculumProgress';
import { gradeKeyToYearLevel } from './eligibility';
import { parseLearningSystemGradeKey } from './gradeKey';
import { selectLsSetMode } from './modeSelection';
import {
  composeConceptCheck,
  conceptCheckRng,
  listCurriculumTaughtSkillIds,
  type LsProofreadingQuestion,
} from './proofreadingConceptCheck';
import {
  composeFirstMixSet,
  composeOrdinaryReviewSet,
  composeRemediationSet,
  type LsSetMode,
  type SetCompositionResult,
} from './setComposition';
import { indexPracticeQuestions, type LsPracticeQuestion } from './seedQuestionBank';
import { evaluateSkillWeakness, pickRemediationTargetSkill } from './weakness';
import type { LearningSystemGradeKey } from './types';

export type LsSessionQuestion = LsPracticeQuestion | LsProofreadingQuestion;

/** Draft proofreading answers kept while a concept-check page is still open. */
export interface LsProofPageAnswerDraft {
  wordIndex: number | null;
  correction: string;
  notSure: boolean;
}

/** UI progress inside one in_progress set (saved so refresh can continue). */
export interface LsResumeState {
  index?: number;
  pageAnswers?: Record<string, LsProofPageAnswerDraft>;
  results?: { questionId: string; skillId: string; correct: boolean }[];
  revealed?: boolean;
  selected?: number | null;
  correction?: string;
  notSure?: boolean;
}

interface LsQuestionSnapshot {
  version: 1;
  questions: LsSessionQuestion[];
  conceptProgress?: { setIndex: number; setCount: number };
  gaps?: string[];
  ok?: boolean;
}

export interface BuiltLsSession {
  setId: string;
  mode: LsSetMode;
  targetSkillId: string | null;
  gradeKey: LearningSystemGradeKey;
  composition: SetCompositionResult;
  questions: LsSessionQuestion[];
  /** Present while the first-visit proofreading sets are still running. */
  conceptProgress?: { setIndex: number; setCount: number };
  /** True when this session was restored from an in_progress database row. */
  resumed?: boolean;
  /** Restored UI progress for the Practice screen. */
  resumeState?: LsResumeState;
}

/** Completed practice sets. The first-visit concept check does not count. */
export async function countCompletedLsSets(userId: string): Promise<number> {
  const { count, error } = await (supabase as any)
    .from('learning_system_sets')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'completed')
    .in('mode', ['first_mix', 'ordinary_review', 'remediation']);
  if (error) throw error;
  return count ?? 0;
}

export async function countCompletedConceptChecks(userId: string): Promise<number> {
  const { count, error } = await (supabase as any)
    .from('learning_system_sets')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'completed')
    .eq('mode', 'concept_check');
  if (error) throw error;
  return count ?? 0;
}

function buildQuestionSnapshot(params: {
  questions: LsSessionQuestion[];
  conceptProgress?: { setIndex: number; setCount: number };
  gaps?: string[];
  ok?: boolean;
}): LsQuestionSnapshot {
  return {
    version: 1,
    questions: params.questions,
    conceptProgress: params.conceptProgress,
    gaps: params.gaps,
    ok: params.ok,
  };
}

function parseQuestionSnapshot(raw: unknown): LsQuestionSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const snap = raw as Partial<LsQuestionSnapshot>;
  if (!Array.isArray(snap.questions) || snap.questions.length === 0) return null;
  return {
    version: 1,
    questions: snap.questions as LsSessionQuestion[],
    conceptProgress: snap.conceptProgress,
    gaps: Array.isArray(snap.gaps) ? snap.gaps : [],
    ok: snap.ok !== false,
  };
}

function parseResumeState(raw: unknown): LsResumeState {
  if (!raw || typeof raw !== 'object') return {};
  return raw as LsResumeState;
}

async function abandonInProgressSets(params: {
  userId: string;
  assignmentId?: string | null;
  exceptSetId?: string | null;
}): Promise<void> {
  let query = (supabase as any)
    .from('learning_system_sets')
    .update({ status: 'abandoned' })
    .eq('user_id', params.userId)
    .eq('status', 'in_progress');

  if (params.assignmentId) {
    query = query.eq('assignment_id', params.assignmentId);
  } else {
    query = query.is('assignment_id', null);
  }
  if (params.exceptSetId) {
    query = query.neq('id', params.exceptSetId);
  }

  const { error } = await query;
  if (error) throw error;
}

async function loadSetAttemptResults(
  setId: string,
  questions: LsSessionQuestion[]
): Promise<{ questionId: string; skillId: string; correct: boolean }[]> {
  const { data, error } = await (supabase as any)
    .from('learning_system_attempts')
    .select('skill_id, is_correct, metadata, answered_at')
    .eq('set_id', setId)
    .order('answered_at', { ascending: true });
  if (error) throw error;

  const byQuestion = new Map<string, { skillId: string; correct: boolean }>();
  for (const row of (data || []) as Array<{
    skill_id: string | null;
    is_correct: boolean | null;
    metadata: { question_id?: string } | null;
  }>) {
    const questionId =
      row.metadata?.question_id ||
      questions.find((q) => q.skillId === row.skill_id && !byQuestion.has(q.id))?.id;
    if (!questionId || row.is_correct == null) continue;
    if (byQuestion.has(questionId)) continue;
    byQuestion.set(questionId, {
      skillId: row.skill_id || questions.find((q) => q.id === questionId)?.skillId || '',
      correct: Boolean(row.is_correct),
    });
  }

  return questions
    .filter((q) => byQuestion.has(q.id))
    .map((q) => {
      const hit = byQuestion.get(q.id)!;
      return { questionId: q.id, skillId: hit.skillId || q.skillId, correct: hit.correct };
    });
}

function mergeResumeState(params: {
  mode: LsSetMode;
  questions: LsSessionQuestion[];
  stored: LsResumeState;
  attemptResults: { questionId: string; skillId: string; correct: boolean }[];
}): LsResumeState {
  const results =
    params.stored.results && params.stored.results.length > 0
      ? params.stored.results
      : params.attemptResults;
  const answered = new Set(results.map((r) => r.questionId));
  const allAnswered =
    params.questions.length > 0 && params.questions.every((q) => answered.has(q.id));

  if (params.mode === 'concept_check') {
    return {
      index: 0,
      pageAnswers: params.stored.pageAnswers ?? {},
      results,
      revealed: Boolean(params.stored.revealed) || allAnswered,
      selected: null,
      correction: '',
      notSure: false,
    };
  }

  let index = typeof params.stored.index === 'number' ? params.stored.index : -1;
  // If the student left before revealing an answer, jump to the first unanswered item.
  if (!params.stored.revealed) {
    const firstOpen = params.questions.findIndex((q) => !answered.has(q.id));
    if (firstOpen >= 0) index = firstOpen;
  }
  if (index < 0) index = Math.max(0, params.questions.length - 1);

  const currentAnswered = answered.has(params.questions[index]?.id);
  return {
    index,
    pageAnswers: params.stored.pageAnswers ?? {},
    results,
    revealed: Boolean(params.stored.revealed) || (allAnswered && currentAnswered),
    selected: params.stored.selected ?? null,
    correction: params.stored.correction ?? '',
    notSure: Boolean(params.stored.notSure),
  };
}

async function tryResumeActiveSession(params: {
  userId: string;
  assignmentId?: string | null;
  gradeKey: LearningSystemGradeKey;
}): Promise<BuiltLsSession | null> {
  let query = (supabase as any)
    .from('learning_system_sets')
    .select(
      'id, mode, target_skill_id, grade_key, question_snapshot, resume_state, started_at'
    )
    .eq('user_id', params.userId)
    .eq('status', 'in_progress')
    .order('started_at', { ascending: false })
    .limit(1);

  if (params.assignmentId) {
    query = query.eq('assignment_id', params.assignmentId);
  } else {
    query = query.is('assignment_id', null);
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const snapshot = parseQuestionSnapshot(data.question_snapshot);
  if (!snapshot) {
    // Legacy rows created before snapshots cannot be rebuilt safely.
    await abandonInProgressSets({
      userId: params.userId,
      assignmentId: params.assignmentId ?? null,
    });
    return null;
  }

  const mode = data.mode as LsSetMode;
  const gradeKey = (data.grade_key as LearningSystemGradeKey) || params.gradeKey;
  const attemptResults = await loadSetAttemptResults(data.id as string, snapshot.questions);
  const resumeState = mergeResumeState({
    mode,
    questions: snapshot.questions,
    stored: parseResumeState(data.resume_state),
    attemptResults,
  });

  await abandonInProgressSets({
    userId: params.userId,
    assignmentId: params.assignmentId ?? null,
    exceptSetId: data.id as string,
  });

  return {
    setId: data.id as string,
    mode,
    targetSkillId: (data.target_skill_id as string | null) ?? null,
    gradeKey,
    composition: {
      mode,
      questions: snapshot.questions.map((q) => ({
        id: q.id,
        skillId: q.skillId,
        yearLevel: q.yearLevel,
      })),
      gaps: snapshot.gaps ?? [],
      ok: snapshot.ok !== false,
    },
    questions: snapshot.questions,
    conceptProgress: snapshot.conceptProgress,
    resumed: true,
    resumeState,
  };
}

/** Persist mid-set UI progress so refresh can continue from the same place. */
export async function saveLearningSystemResumeState(
  setId: string,
  resumeState: LsResumeState
): Promise<void> {
  const { error } = await (supabase as any)
    .from('learning_system_sets')
    .update({ resume_state: resumeState })
    .eq('id', setId)
    .eq('status', 'in_progress');
  if (error) throw error;
}

export interface SkillStateFlagsRow {
  skillId: string;
  potentialWeakness: boolean;
  remediationPaused: boolean;
  teacherInterventionOpen: boolean;
  teacherPin: boolean;
}

export async function fetchSkillStateFlags(userId: string): Promise<{
  bySkill: Record<string, SkillStateFlagsRow>;
  pinnedSkillId: string | null;
  weaknessSkillIds: string[];
}> {
  const { data, error } = await (supabase as any)
    .from('learning_system_skill_states')
    .select(
      'skill_id, potential_weakness, remediation_paused, teacher_intervention_open, teacher_pin'
    )
    .eq('user_id', userId);
  if (error) throw error;

  const rows = (data || []) as Array<{
    skill_id: string;
    potential_weakness: boolean;
    remediation_paused: boolean;
    teacher_intervention_open: boolean;
    teacher_pin: boolean;
  }>;

  const bySkill: Record<string, SkillStateFlagsRow> = {};
  let pinnedSkillId: string | null = null;
  const weaknessSkillIds: string[] = [];

  for (const row of rows) {
    bySkill[row.skill_id] = {
      skillId: row.skill_id,
      potentialWeakness: row.potential_weakness,
      remediationPaused: row.remediation_paused,
      teacherInterventionOpen: row.teacher_intervention_open,
      teacherPin: row.teacher_pin,
    };
    if (row.teacher_pin) pinnedSkillId = row.skill_id;
    if (row.potential_weakness) weaknessSkillIds.push(row.skill_id);
  }

  return { bySkill, pinnedSkillId, weaknessSkillIds };
}

/** Valid ordinary attempts newest-last for weakness evaluation. */
export async function fetchValidOrdinaryAttempts(
  userId: string
): Promise<{ skillId: string; isCorrect: boolean; answeredAt: string }[]> {
  const { data, error } = await (supabase as any)
    .from('learning_system_attempts')
    .select('skill_id, is_correct, answered_at, is_valid, is_remediation, is_demonstration')
    .eq('user_id', userId)
    .eq('channel', 'srs')
    .eq('is_valid', true)
    .eq('is_remediation', false)
    .eq('is_demonstration', false)
    .order('answered_at', { ascending: true });
  if (error) throw error;

  return ((data || []) as Array<{
    skill_id: string | null;
    is_correct: boolean | null;
    answered_at: string;
  }>)
    .filter((r) => r.skill_id && r.is_correct != null)
    .map((r) => ({
      skillId: r.skill_id as string,
      isCorrect: Boolean(r.is_correct),
      answeredAt: r.answered_at,
    }));
}

function resolveRemediationTarget(params: {
  pinnedSkillId: string | null;
  weaknessSkillIds: string[];
  attempts: { skillId: string; isCorrect: boolean; answeredAt: string }[];
}): string | null {
  const skillIds = new Set<string>([
    ...params.weaknessSkillIds,
    ...params.attempts.map((a) => a.skillId),
  ]);
  if (params.pinnedSkillId) skillIds.add(params.pinnedSkillId);

  const snapshots = [...skillIds].map((skillId) =>
    evaluateSkillWeakness(params.attempts, skillId)
  );
  return pickRemediationTargetSkill({
    snapshots,
    pinnedSkillId: params.pinnedSkillId,
  });
}

/**
 * Compose and persist an in-progress Learning System set for the student.
 */
export async function startLearningSystemSession(params: {
  userId: string;
  className?: string | null;
  /** Staff override when student class is missing */
  gradeKeyOverride?: LearningSystemGradeKey | null;
  assignmentId?: string | null;
  rng?: () => number;
  /**
   * After finishing a set, advance must not resume the set that was just completed
   * (or any leftover in_progress orphan). Always compose the next set.
   */
  skipResume?: boolean;
}): Promise<BuiltLsSession> {
  const gradeKey =
    params.gradeKeyOverride ?? parseLearningSystemGradeKey(params.className ?? null);
  if (!gradeKey) {
    throw new Error(
      'Could not derive grade from class name. Ask a teacher to set your class (e.g. 3A) or choose a grade.'
    );
  }

  const studentYearLevel = gradeKeyToYearLevel(gradeKey);
  if (studentYearLevel == null) {
    throw new Error(`Unsupported grade key: ${gradeKey}`);
  }

  if (!params.skipResume) {
    const resumed = await tryResumeActiveSession({
      userId: params.userId,
      assignmentId: params.assignmentId ?? null,
      gradeKey,
    });
    if (resumed) return resumed;
  }

  await abandonInProgressSets({
    userId: params.userId,
    assignmentId: params.assignmentId ?? null,
  });

  if (!params.assignmentId) {
    const conceptChecksDone = await countCompletedConceptChecks(params.userId);
    const [curriculumSkills, proofreadingItems] = await Promise.all([
      fetchNotionMicroSkills(),
      fetchNotionProofreadingItems(),
    ]);
    const plan = composeConceptCheck({
      skills: curriculumSkills,
      gradeKey,
      studentYear: studentYearLevel,
      isoDate: hongKongDateIso(),
      setIndex: conceptChecksDone,
      rng: conceptCheckRng(params.userId),
      questionBank: groupProofreadingBank(proofreadingItems),
    });
    if (conceptChecksDone < plan.setCount) {
      if (plan.questions.length === 0) {
        throw new Error(
          plan.gaps[0] ||
            'No proofreading items are available for the units taught so far.'
        );
      }
      const compositionOk = plan.gaps.length === 0 && plan.questions.length > 0;
      const conceptProgress = { setIndex: plan.setIndex, setCount: plan.setCount };
      const snapshot = buildQuestionSnapshot({
        questions: plan.questions,
        conceptProgress,
        gaps: plan.gaps,
        ok: compositionOk,
      });
      const { data: setRow, error: setError } = await (supabase as any)
        .from('learning_system_sets')
        .insert({
          user_id: params.userId,
          mode: 'concept_check',
          target_skill_id: null,
          grade_key: gradeKey,
          question_count: plan.questions.length,
          status: 'in_progress',
          assignment_id: null,
          question_snapshot: snapshot,
          resume_state: { index: 0, pageAnswers: {}, results: [], revealed: false },
        })
        .select('id')
        .single();
      if (setError) throw setError;
      return {
        setId: setRow.id as string,
        mode: 'concept_check',
        targetSkillId: null,
        gradeKey,
        composition: {
          mode: 'concept_check',
          questions: plan.questions.map((q) => ({
            id: q.id,
            skillId: q.skillId,
            yearLevel: q.yearLevel,
          })),
          gaps: plan.gaps,
          ok: compositionOk,
        },
        questions: plan.questions,
        conceptProgress,
      };
    }
  }

  const [pool, checklist, completedSetCount, stateFlags, attempts, microSkills] = await Promise.all([
    fetchNotionSrsQuestions(),
    fetchGradeTaughtChecklist(gradeKey),
    countCompletedLsSets(params.userId),
    fetchSkillStateFlags(params.userId),
    fetchValidOrdinaryAttempts(params.userId),
    fetchNotionMicroSkills(),
  ]);

  const poolSkillIds = new Set(pool.map((q) => q.skillId));
  const markedTaught = checklist.filter((r) => r.taught).map((r) => r.skill_id);
  // Only checklist ticks that match the SRS bank count. Legacy seed IDs (ms_*) are ignored.
  let taughtSkillIds = markedTaught.filter((id) => poolSkillIds.has(id));
  if (taughtSkillIds.length === 0) {
    // Empty checklist, or only orphan seed ticks → same pacing as the Initial Test.
    taughtSkillIds = listCurriculumTaughtSkillIds({
      skills: microSkills,
      gradeKey,
      studentYear: studentYearLevel,
      isoDate: hongKongDateIso(),
    }).filter((id) => poolSkillIds.has(id));
  }
  if (taughtSkillIds.length === 0) {
    throw new Error(
      markedTaught.length > 0
        ? `Taught checklist for ${gradeKey} has no matching SRS questions. Legacy seed skill IDs do not count — mark school micro-skills taught on Overview, or add SRS items for those skills.`
        : `No curriculum-paced skills for ${gradeKey} have SRS questions yet. Mark school micro-skills taught on Overview after the question bank is ready.`
    );
  }

  const byId = indexPracticeQuestions(pool);

  const remediationTargetSkillId = resolveRemediationTarget({
    pinnedSkillId: stateFlags.pinnedSkillId,
    weaknessSkillIds: stateFlags.weaknessSkillIds,
    attempts,
  });

  // Prefer pin; else weakness target that still evaluates as potential weakness
  let targetForMode: string | null = stateFlags.pinnedSkillId;
  if (
    !targetForMode &&
    remediationTargetSkillId &&
    (stateFlags.bySkill[remediationTargetSkillId]?.potentialWeakness ||
      evaluateSkillWeakness(attempts, remediationTargetSkillId).isPotentialWeakness)
  ) {
    targetForMode = remediationTargetSkillId;
  }

  // Pause / intervention are per-skill (DEC-20261102-17)
  const targetFlags = targetForMode ? stateFlags.bySkill[targetForMode] : undefined;
  const modePick = selectLsSetMode({
    completedSetCount,
    remediationTargetSkillId: targetForMode,
    remediationPaused: targetFlags?.remediationPaused ?? false,
    teacherInterventionOpen: targetFlags?.teacherInterventionOpen ?? false,
  });

  const composeArgs = {
    candidates: pool,
    taughtSkillIds,
    studentYearLevel,
    rng: params.rng,
  };

  let composition: SetCompositionResult;
  if (modePick.mode === 'remediation' && modePick.targetSkillId) {
    composition = composeRemediationSet({
      ...composeArgs,
      targetSkillId: modePick.targetSkillId,
    });
  } else if (modePick.mode === 'first_mix') {
    composition = composeFirstMixSet(composeArgs);
  } else {
    composition = composeOrdinaryReviewSet(composeArgs);
  }

  const questions = composition.questions
    .map((c) => byId.get(c.id))
    .filter((q): q is LsPracticeQuestion => Boolean(q));

  const snapshot = buildQuestionSnapshot({
    questions,
    gaps: composition.gaps,
    ok: composition.ok,
  });

  const { data: setRow, error: setError } = await (supabase as any)
    .from('learning_system_sets')
    .insert({
      user_id: params.userId,
      mode: composition.mode,
      target_skill_id: modePick.targetSkillId,
      grade_key: gradeKey,
      question_count: questions.length,
      status: 'in_progress',
      assignment_id: params.assignmentId ?? null,
      question_snapshot: snapshot,
      resume_state: { index: 0, results: [], revealed: false },
    })
    .select('id')
    .single();

  if (setError) throw setError;

  return {
    setId: setRow.id as string,
    mode: composition.mode,
    targetSkillId: modePick.targetSkillId,
    gradeKey,
    composition,
    questions,
  };
}

export async function completeLearningSystemSet(setId: string): Promise<void> {
  const { error } = await (supabase as any)
    .from('learning_system_sets')
    .update({
      status: 'completed',
      completed_at: new Date().toISOString(),
    })
    .eq('id', setId);
  if (error) throw error;
}
