import { supabase } from '@/lib/supabase';
import type { ExerciseType } from './types';

export type CatalogItem = {
  id: string | null;
  title: string;
  subtitle?: string;
  meta?: Record<string, unknown>;
};

const GRADE_KEYS = ['P.1', 'P.2', 'P.3', 'P.4', 'P.5', 'P.6'] as const;

function matchesQuery(title: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return title.toLowerCase().includes(q);
}

export async function searchExerciseCatalog(
  type: ExerciseType,
  query: string,
): Promise<CatalogItem[]> {
  const q = query.trim();

  if (type === 'learning_system') {
    return GRADE_KEYS.filter((g) => matchesQuery(g, q) || matchesQuery(`Learning System ${g}`, q)).map(
      (gradeKey) => ({
        id: null,
        title: `Learning System · ${gradeKey}`,
        subtitle: gradeKey,
        meta: { grade_key: gradeKey },
      }),
    );
  }

  if (type === 'offline_manual' || type === 'quiz' || type === 'flashcards' || type === 'mindmap') {
    return [];
  }

  if (type === 'spelling') {
    let req = supabase.from('spelling_practices').select('id, title').order('title').limit(80);
    if (q) req = req.ilike('title', `%${q}%`);
    const { data, error } = await req;
    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id as string,
      title: row.title || 'Untitled spelling practice',
    }));
  }

  if (type === 'memorization') {
    let req = supabase.from('saved_contents').select('id, title').order('title').limit(80);
    if (q) req = req.ilike('title', `%${q}%`);
    const { data, error } = await req;
    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id as string,
      title: row.title || 'Untitled content',
    }));
  }

  if (type === 'proofreading') {
    let req = supabase.from('proofreading_practices').select('id, title').order('title').limit(80);
    if (q) req = req.ilike('title', `%${q}%`);
    const { data, error } = await req;
    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id as string,
      title: row.title || 'Untitled proofreading practice',
    }));
  }

  if (type === 'reading') {
    let req = (supabase as any)
      .from('reading_practices')
      .select('id, title, level')
      .eq('is_deleted', false)
      .order('title')
      .limit(80);
    if (q) req = req.ilike('title', `%${q}%`);
    const { data, error } = await req;
    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id as string,
      title: row.title || 'Untitled reading practice',
      subtitle: row.level != null ? `Level ${row.level}` : undefined,
    }));
  }

  if (type === 'srs') {
    let req = (supabase as any)
      .from('spaced_repetition_sets')
      .select('id, title, description')
      .order('title')
      .limit(80);
    if (q) req = req.ilike('title', `%${q}%`);
    const { data, error } = await req;
    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id as string,
      title: row.title || 'Untitled set',
      subtitle: row.description || undefined,
    }));
  }

  if (type === 'study_plan') {
    let req = (supabase as any)
      .from('spaced_repetition_study_plans')
      .select('id, title, target_date')
      .order('title')
      .limit(80);
    if (q) req = req.ilike('title', `%${q}%`);
    const { data, error } = await req;
    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id as string,
      title: row.title || 'Study Plan',
      subtitle: row.target_date ? `Target ${String(row.target_date).slice(0, 10)}` : undefined,
    }));
  }

  return [];
}
