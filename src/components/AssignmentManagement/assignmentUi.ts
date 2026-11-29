/** Clean Learning Hub style for Assignment Management (white cards, soft shadow). */
export const AM = {
  pageBg: 'bg-gradient-to-br from-slate-50 to-slate-100',
  text: 'text-slate-800',
  muted: 'text-slate-500',
  border: 'border-slate-200',
  card: 'bg-white rounded-xl shadow-md border border-slate-100',
  cardLg: 'bg-white rounded-2xl shadow-xl border border-slate-100',
  input:
    'w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
  btnPrimary:
    'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm',
  btnGhost:
    'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50',
  chip: 'inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-600',
} as const;

export const EXERCISE_TYPE_OPTIONS: Array<{
  value: string;
  label: string;
  enabled: boolean;
}> = [
  { value: 'spelling', label: 'Spelling', enabled: true },
  { value: 'memorization', label: 'Memorization', enabled: true },
  { value: 'proofreading', label: 'Proofreading', enabled: true },
  { value: 'reading', label: 'Reading', enabled: true },
  { value: 'srs', label: 'SRS sets', enabled: true },
  { value: 'learning_system', label: 'Learning System', enabled: true },
  { value: 'study_plan', label: 'Study Plan', enabled: true },
  { value: 'offline_manual', label: 'Offline Manual', enabled: true },
  { value: 'quiz', label: 'Quiz (Coming soon)', enabled: false },
  { value: 'flashcards', label: 'Flashcards (Coming soon)', enabled: false },
  { value: 'mindmap', label: 'Mindmap (Coming soon)', enabled: false },
];

export function typeBadgeClass(type: string): string {
  switch (type) {
    case 'memorization':
      return 'bg-purple-100 text-purple-700 border-purple-200';
    case 'spelling':
      return 'bg-blue-100 text-blue-700 border-blue-200';
    case 'proofreading':
      return 'bg-green-100 text-green-700 border-green-200';
    case 'reading':
      return 'bg-indigo-100 text-indigo-700 border-indigo-200';
    case 'spaced_repetition':
    case 'srs':
      return 'bg-amber-100 text-amber-700 border-amber-200';
    case 'learning_system':
      return 'bg-teal-100 text-teal-700 border-teal-200';
    case 'study_plan':
      return 'bg-orange-100 text-orange-700 border-orange-200';
    case 'offline_manual':
      return 'bg-slate-100 text-slate-700 border-slate-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}
