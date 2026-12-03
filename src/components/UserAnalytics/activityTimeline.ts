export type ActivityTimelineKind =
  | 'behavior'
  | 'homework'
  | 'spelling'
  | 'proofreading'
  | 'memorization'
  | 'spaced_repetition';

export type ActivityTimelineItem = {
  id: string;
  at: string;
  kind: ActivityTimelineKind;
  title: string;
  detail?: string;
  tone?: 'positive' | 'neutral' | 'negative';
};

export function buildUnifiedTimeline(input: {
  behavior: Array<{
    id: string;
    message: string;
    type: 'positive' | 'neutral' | 'negative';
    coin_amount: number;
    created_at: string;
    assigned_at?: string | null;
  }>;
  homeworkDays: Array<{
    date: string;
    morningStatus: string;
    missingThatDay: Array<{ subject: string; item: string }>;
    madeUpThatDay: Array<{ subject: string; item: string }>;
  }>;
  spelling: Array<{
    id: string;
    title: string;
    completed_at: string;
    accuracy_percentage?: number;
  }>;
  proofreading: Array<{
    id: string;
    completed_at: string;
    accuracy_percentage?: number;
    proofreading_practices?: { title?: string } | null;
  }>;
  memorization: Array<{
    id: string;
    completed_at: string;
    total_words?: number;
  }>;
  spacedRepetition: Array<{
    id: string;
    created_at: string;
    is_correct?: boolean;
    spaced_repetition_questions?: { question_text?: string } | null;
  }>;
}): ActivityTimelineItem[] {
  const items: ActivityTimelineItem[] = [];

  for (const row of input.behavior) {
    const coins = row.coin_amount || 0;
    items.push({
      id: `behavior-${row.id}`,
      at: row.assigned_at || row.created_at,
      kind: 'behavior',
      title: row.message,
      detail: coins === 0 ? '0 coins' : coins > 0 ? `+${coins} coins` : `${coins} coins`,
      tone: row.type,
    });
  }

  for (const day of input.homeworkDays) {
    const missingCount = day.missingThatDay?.length || 0;
    const makeupCount = day.madeUpThatDay?.length || 0;
    items.push({
      id: `homework-${day.date}`,
      at: `${day.date}T12:00:00+08:00`,
      kind: 'homework',
      title: `Homework · ${day.date}`,
      detail: `Morning: ${day.morningStatus || 'none'} · Missing ${missingCount} · Made up ${makeupCount}`,
      tone:
        day.morningStatus === 'missing'
          ? 'negative'
          : day.morningStatus === 'submitted'
            ? 'positive'
            : 'neutral',
    });
  }

  for (const row of input.spelling) {
    items.push({
      id: `spelling-${row.id}`,
      at: row.completed_at,
      kind: 'spelling',
      title: row.title || 'Spelling practice',
      detail:
        row.accuracy_percentage != null ? `${row.accuracy_percentage}% accuracy` : undefined,
      tone:
        (row.accuracy_percentage ?? 0) >= 90
          ? 'positive'
          : (row.accuracy_percentage ?? 0) < 70
            ? 'negative'
            : 'neutral',
    });
  }

  for (const row of input.proofreading) {
    items.push({
      id: `proofreading-${row.id}`,
      at: row.completed_at,
      kind: 'proofreading',
      title: row.proofreading_practices?.title || 'Proofreading practice',
      detail:
        row.accuracy_percentage != null ? `${row.accuracy_percentage}% accuracy` : undefined,
      tone:
        (row.accuracy_percentage ?? 0) >= 90
          ? 'positive'
          : (row.accuracy_percentage ?? 0) < 70
            ? 'negative'
            : 'neutral',
    });
  }

  for (const row of input.memorization) {
    items.push({
      id: `memorization-${row.id}`,
      at: row.completed_at,
      kind: 'memorization',
      title: 'Memorization session',
      detail: row.total_words != null ? `${row.total_words} words` : undefined,
      tone: 'neutral',
    });
  }

  for (const row of input.spacedRepetition) {
    items.push({
      id: `sr-${row.id}`,
      at: row.created_at,
      kind: 'spaced_repetition',
      title: row.spaced_repetition_questions?.question_text || 'Spaced repetition attempt',
      detail: row.is_correct ? 'Correct' : 'Incorrect',
      tone: row.is_correct ? 'positive' : 'negative',
    });
  }

  return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}
