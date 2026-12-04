import React, { createContext, useContext, useState, useEffect } from 'react';
import { SpacedRepetitionSet, SpacedRepetitionTopic, SpacedRepetitionQuestion, SpacedRepetitionSchedule, UserStreak, UserAchievement, SpacedRepetitionSessionState, SpacedRepetitionStudyPlan, StudyPlanAssignment } from '../types';
import { supabase } from '../lib/supabase';
import { calculateNextReview, getQualityRatingFromCorrectness, initializeSchedule, getAchievementUnlocked } from '../utils/spacedRepetitionAlgorithm';

interface AssignedStudent {
  id: string;
  display_name: string;
  username: string;
}

export interface SetAssignmentInfo {
  students: AssignedStudent[];
}

interface SpacedRepetitionContextType {
  sets: SpacedRepetitionSet[];
  topics: SpacedRepetitionTopic[];
  currentSet: SpacedRepetitionSet | null;
  questions: SpacedRepetitionQuestion[];
  schedules: SpacedRepetitionSchedule[];
  streak: UserStreak | null;
  achievements: UserAchievement[];
  loading: boolean;
  cardsDueToday: number;
  assignedSets: SpacedRepetitionSet[];
  setAssignmentMap: Record<string, SetAssignmentInfo>;
  studyPlanTemplates: SpacedRepetitionStudyPlan[];
  activeStudyPlanAssignment: StudyPlanAssignment | null;

  createSet: (
    title: string,
    description: string,
    difficulty: string,
    notion_database_id?: string,
    topic_id?: string | null
  ) => Promise<string | null>;
  addQuestions: (setId: string, questions: any[]) => Promise<boolean>;
  updateSet: (setId: string, updates: Partial<SpacedRepetitionSet>) => Promise<boolean>;
  updateQuestion: (questionId: string, updates: Partial<SpacedRepetitionQuestion>) => Promise<boolean>;
  deleteQuestion: (questionId: string) => Promise<boolean>;
  deleteSet: (setId: string) => Promise<void>;
  restoreSet: (setId: string) => Promise<boolean>;
  permanentlyDeleteSet: (setId: string) => Promise<boolean>;
  fetchSet: (setId: string) => Promise<void>;
  fetchRecycleBin: () => Promise<SpacedRepetitionSet[]>;
  fetchCardsDueToday: () => Promise<SpacedRepetitionQuestion[]>;
  fetchAllData: () => Promise<void>;
  recordAttempt: (questionId: string, selectedIndex: number, responseTime: number) => Promise<boolean>;
  getQuestionsForSet: (setId: string) => Promise<SpacedRepetitionQuestion[]>;
  getStreakData: () => UserStreak | null;
  getAchievements: () => UserAchievement[];
  saveActiveSession: (setId: string, sessionState: any) => Promise<boolean>;
  fetchActiveSession: (setId: string) => Promise<any | null>;
  clearActiveSession: (setId: string) => Promise<void>;
  assignSet: (setId: string, userIds: string[], dueDate?: string | null) => Promise<boolean>;
  fetchAllStudents: () => Promise<any[]>;
  fetchStudyPlansAndAssignments: () => Promise<void>;
  createStudyPlanTemplate: (title: string, setIds: string[], targetDate: string, strategy: 'balanced' | 'sequential') => Promise<SpacedRepetitionStudyPlan | null>;
  assignStudyPlan: (planId: string, userIds: string[]) => Promise<boolean>;
  deleteStudyPlanTemplate: (planId: string) => Promise<boolean>;
  createTopic: (title: string) => Promise<string | null>;
  renameTopic: (topicId: string, title: string) => Promise<boolean>;
  deleteTopic: (topicId: string) => Promise<boolean>;
  reorderTopics: (orderedIds: string[]) => Promise<boolean>;
  reorderSetsInContainer: (topicId: string | null, orderedSetIds: string[]) => Promise<boolean>;
}

const SpacedRepetitionContextInstance = createContext<SpacedRepetitionContextType | undefined>(undefined);

interface SpacedRepetitionProviderProps {
  children: React.ReactNode;
  userId?: string;
}

export const SpacedRepetitionProvider: React.FC<SpacedRepetitionProviderProps> = ({ children, userId }) => {
  const [sets, setSets] = useState<SpacedRepetitionSet[]>([]);
  const [topics, setTopics] = useState<SpacedRepetitionTopic[]>([]);
  const [currentSet, setCurrentSet] = useState<SpacedRepetitionSet | null>(null);
  const [questions, setQuestions] = useState<SpacedRepetitionQuestion[]>([]);
  const [schedules, setSchedules] = useState<SpacedRepetitionSchedule[]>([]);
  const [streak, setStreak] = useState<UserStreak | null>(null);
  const [achievements, setAchievements] = useState<UserAchievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [cardsDueToday, setCardsDueToday] = useState(0);
  const [assignedSets, setAssignedSets] = useState<SpacedRepetitionSet[]>([]);
  const [setAssignmentMap, setSetAssignmentMap] = useState<Record<string, SetAssignmentInfo>>({});
  const [studyPlanTemplates, setStudyPlanTemplates] = useState<SpacedRepetitionStudyPlan[]>([]);
  const [activeStudyPlanAssignment, setActiveStudyPlanAssignment] = useState<StudyPlanAssignment | null>(null);

  useEffect(() => {
    if (userId) {
      fetchAllData();
    } else {
      setLoading(false);
    }
  }, [userId]);

  const fetchAllData = async () => {
    if (!userId) return;

    try {
      setLoading(true);
      const [setsRes, topicsRes, streakRes, achievementsRes, cardsDueRes, assignedRes, templatesRes, assignmentRes] = await Promise.all([
        ((supabase as any).from('spaced_repetition_sets').select('*') as any).eq('user_id', userId).is('deleted_at', null).order('sort_order', { ascending: true }),
        ((supabase as any).from('spaced_repetition_topics').select('*') as any).eq('user_id', userId).order('sort_order', { ascending: true }),
        ((supabase as any).from('user_streaks').select('*') as any).eq('user_id', userId).maybeSingle(),
        ((supabase as any).from('user_achievements').select('*') as any).eq('user_id', userId),
        (supabase as any).rpc('get_cards_due_today', { p_user_id: userId }),
        ((supabase as any).from('set_assignments').select('*, set:spaced_repetition_sets(*)').eq('user_id', userId) as any),
        ((supabase as any).from('spaced_repetition_study_plans').select('*').eq('creator_id', userId).eq('is_template', true)),
        ((supabase as any).from('study_plan_assignments').select('*, plan:spaced_repetition_study_plans(*)').eq('user_id', userId).eq('is_active', true).maybeSingle())
      ]);

      if (assignedRes.error) {
        console.error('DEBUG: Error fetching assigned sets:', assignedRes.error);
      }
      if (topicsRes.error) {
        console.error('DEBUG: Error fetching topics:', topicsRes.error);
      }

      const fetchedSets = (setsRes.data || []) as unknown as SpacedRepetitionSet[];
      setSets(fetchedSets);
      setTopics((topicsRes.data || []) as unknown as SpacedRepetitionTopic[]);
      setStreak(streakRes.data as unknown as UserStreak | null);
      setAchievements((achievementsRes.data || []) as unknown as UserAchievement[]);
      setCardsDueToday(cardsDueRes.data || 0);
      setStudyPlanTemplates((templatesRes.data || []) as unknown as SpacedRepetitionStudyPlan[]);
      setActiveStudyPlanAssignment(assignmentRes.data as unknown as StudyPlanAssignment | null);

      // Process assigned sets
      const assignedData = (assignedRes.data || []) as any[];
      console.log('DEBUG: Raw assigned sets data:', assignedData);
      const mappedAssignedSets = assignedData
        .map(a => a.set)
        .filter(s => s && !s.deleted_at) as SpacedRepetitionSet[];
      
      console.log('DEBUG: Final mapped assigned sets:', mappedAssignedSets);
      setAssignedSets(mappedAssignedSets);

      // Fetch assignment info for each set (admin view)
      if (fetchedSets.length > 0) {
        try {
          const setIds = fetchedSets.map(s => s.id);
          const { data: assignmentsData } = await (supabase as any)
            .from('set_assignments')
            .select('set_id, user_id')
            .in('set_id', setIds);

          const assignmentRows = (assignmentsData || []) as any[];
          if (assignmentRows.length > 0) {
            // Fetch student details for all assigned user IDs
            const userIds = [...new Set(assignmentRows.map((r: any) => r.user_id))];
            const { data: usersData } = await supabase
              .from('users')
              .select('id, display_name, username')
              .in('id', userIds);

            const usersMap: Record<string, { id: string; display_name: string; username: string }> = {};
            for (const u of (usersData || []) as any[]) {
              usersMap[u.id] = u;
            }

            const map: Record<string, SetAssignmentInfo> = {};
            for (const row of assignmentRows) {
              const sid = row.set_id;
              if (!map[sid]) map[sid] = { students: [] };
              const student = usersMap[row.user_id];
              if (student) {
                map[sid].students.push({
                  id: student.id,
                  display_name: student.display_name || student.username,
                  username: student.username,
                });
              }
            }
            setSetAssignmentMap(map);
          }
        } catch (err) {
          console.error('Failed to fetch set assignments:', err);
        }
      }
    } catch (error) {
      console.error('Failed to fetch spaced repetition data:', error);
    } finally {
      setLoading(false);
    }
  };

  const createSet = async (
    title: string,
    description: string,
    difficulty: string,
    notion_database_id?: string,
    topic_id?: string | null
  ): Promise<string | null> => {
    if (!userId) return null;

    try {
      const normalizedTopicId = topic_id || null;
      const siblingSets = sets.filter((s) => (s.topic_id || null) === normalizedTopicId);
      const nextSortOrder = siblingSets.reduce((max, s) => Math.max(max, s.sort_order ?? 0), -1) + 1;

      const { data, error } = await ((supabase as any)
        .from('spaced_repetition_sets')
        .insert({
          user_id: userId,
          title,
          description,
          difficulty,
          notion_database_id: notion_database_id || null,
          topic_id: normalizedTopicId,
          sort_order: nextSortOrder,
          total_questions: 0,
          is_published: false,
        } as any) as any)
        .select()
        .single();

      if (error) throw error;

      const newSet = data as unknown as SpacedRepetitionSet;
      setSets((prev) => [...prev, newSet]);
      return newSet.id;
    } catch (error) {
      console.error('Failed to create set:', error);
      return null;
    }
  };

  const addQuestions = async (setId: string, questionsData: any[]): Promise<boolean> => {
    if (!userId) return false;

    try {
      // Get current max order index to prevent collisions if appending
      const { data: maxOrderData } = await (supabase as any)
        .from('spaced_repetition_questions')
        .select('order_index')
        .eq('set_id', setId)
        .order('order_index', { ascending: false })
        .limit(1)
        .maybeSingle();

      const startOrderIndex = (maxOrderData?.order_index ?? -1) + 1;

      const questionRecords = questionsData.map((q, idx) => ({
        set_id: setId,
        question_text: q.question_text || q.question,
        choices: q.choices,
        correct_answer_index: q.correct_answer_index,
        explanation: q.explanation || '',
        difficulty: q.difficulty || 'medium',
        tags: q.tags || [],
        order_index: typeof q.order_index === 'number' ? q.order_index : (startOrderIndex + idx),
        notion_page_id: q.notion_page_id || null,
      })) as any[];

      const { data: insertedQuestions, error: insertError } = await ((supabase as any)
        .from('spaced_repetition_questions')
        .insert(questionRecords) as any)
        .select();

      if (insertError) throw insertError;

      const typedQuestions = (insertedQuestions || []) as unknown as SpacedRepetitionQuestion[];

      const scheduleRecords = typedQuestions.map(q => ({
        ...initializeSchedule(q.id, userId),
        user_id: userId,
      })) as any[];

      const { error: scheduleError } = await ((supabase as any)
        .from('spaced_repetition_schedules')
        .insert(scheduleRecords) as any);

      if (scheduleError) throw scheduleError;

      // --- NEW: GOOGLE DRIVE SYNC ---
      const { syncAssetToDrive } = await import('../utils/googleDriveSync');
      const setName = sets.find(s => s.id === setId)?.title || 'Untitled Set';
      
      typedQuestions.forEach(q => {
        if (q.image_url && q.image_url.startsWith('http')) {
          syncAssetToDrive(q.image_url, `Q_${q.id}_${Date.now()}.png`, `Flashcards/${setName}`, {
            word: q.question_text.substring(0, 50),
            category: 'flashcard',
            context: 'learning',
            originalName: q.question_text.substring(0, 30)
          }).catch(err => console.warn('Flashcard sync failed:', err));
        }
      });

      setQuestions(typedQuestions);
      setSchedules(scheduleRecords as unknown as SpacedRepetitionSchedule[]);
      return true;
    } catch (error) {
      console.error('Failed to add questions:', error);
      return false;
    }
  };

  const updateSet = async (setId: string, updates: Partial<SpacedRepetitionSet>): Promise<boolean> => {
    try {
      const { error } = await ((supabase as any)
        .from('spaced_repetition_sets')
        .update(updates as any) as any)
        .eq('id', setId);

      if (error) throw error;

      setSets(prev => prev.map(s => s.id === setId ? { ...s, ...updates } : s));
      if (currentSet?.id === setId) {
        setCurrentSet(prev => prev ? { ...prev, ...updates } : null);
      }
      return true;
    } catch (error) {
      console.error('Failed to update set:', error);
      return false;
    }
  };

  const updateQuestion = async (questionId: string, updates: Partial<SpacedRepetitionQuestion>): Promise<boolean> => {
    try {
      const { error } = await ((supabase as any)
        .from('spaced_repetition_questions')
        .update(updates as any) as any)
        .eq('id', questionId);

      if (error) throw error;

      // --- NEW: GOOGLE DRIVE SYNC ---
      if (updates.image_url && updates.image_url.startsWith('http')) {
        const { syncAssetToDrive } = await import('../utils/googleDriveSync');
        const q = questions.find(q => q.id === questionId);
        const setName = sets.find(s => s.id === q?.set_id)?.title || 'Untitled Set';
        
        syncAssetToDrive(updates.image_url, `Q_${questionId}_${Date.now()}.png`, `Flashcards/${setName}`, {
          word: q?.question_text.substring(0, 50) || 'Updated Question',
          category: 'flashcard',
          context: 'learning',
          originalName: q?.question_text.substring(0, 30)
        }).catch(err => console.warn('Flashcard update sync failed:', err));
      }

      setQuestions(prev => prev.map(q => q.id === questionId ? { ...q, ...updates } : q));
      return true;
    } catch (error) {
      console.error('Failed to update question:', error);
      return false;
    }
  };

  const deleteQuestion = async (questionId: string): Promise<boolean> => {
    try {
      const { error } = await (supabase as any)
        .from('spaced_repetition_questions')
        .delete()
        .eq('id', questionId);

      if (error) throw error;

      setQuestions(prev => prev.filter(q => q.id !== questionId));
      return true;
    } catch (error) {
      console.error('Failed to delete question:', error);
      return false;
    }
  };

  const deleteSet = async (setId: string) => {
    try {
      // Soft-delete
      await ((supabase as any)
        .from('spaced_repetition_sets')
        .update({ deleted_at: new Date().toISOString() } as any) as any)
        .eq('id', setId);

      setSets(sets.filter(s => s.id !== setId));
    } catch (error) {
      console.error('Failed to soft-delete set:', error);
    }
  };

  const restoreSet = async (setId: string): Promise<boolean> => {
    try {
      const { error } = await ((supabase as any)
        .from('spaced_repetition_sets')
        .update({ deleted_at: null } as any) as any)
        .eq('id', setId);

      if (error) throw error;

      // We don't necessarily re-add to 'sets' here immediately, 
      // usually the caller will re-fetch or the Hub will refresh.
      return true;
    } catch (error) {
      console.error('Failed to restore set:', error);
      return false;
    }
  };

  const permanentlyDeleteSet = async (setId: string): Promise<boolean> => {
    try {
      const { error } = await (supabase as any)
        .from('spaced_repetition_sets')
        .delete()
        .eq('id', setId);

      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Failed to permanently delete set:', error);
      return false;
    }
  };

  const fetchRecycleBin = async (): Promise<SpacedRepetitionSet[]> => {
    try {
      const { data, error } = await ((supabase as any)
        .from('spaced_repetition_sets')
        .select('*') as any)
        .eq('user_id', userId)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false });

      if (error) throw error;
      return (data || []) as unknown as SpacedRepetitionSet[];
    } catch (error) {
      console.error('Failed to fetch recycle bin:', error);
      return [];
    }
  };

  const fetchSet = async (setId: string) => {
    try {
      const [setRes, questionsRes, schedulesRes] = await Promise.all([
        ((supabase as any).from('spaced_repetition_sets').select('*') as any).eq('id', setId).single(),
        ((supabase as any).from('spaced_repetition_questions').select('*') as any).eq('set_id', setId),
        ((supabase as any).from('spaced_repetition_schedules').select('*') as any).eq('user_id', userId || '').in('question_id', (await (supabase as any).from('spaced_repetition_questions').select('id').eq('set_id', setId)).data?.map((q: any) => q.id) || []),
      ]);

      setCurrentSet(setRes.data as unknown as SpacedRepetitionSet | null);
      setQuestions((questionsRes.data || []) as unknown as SpacedRepetitionQuestion[]);
      setSchedules((schedulesRes.data || []) as unknown as SpacedRepetitionSchedule[]);
    } catch (error) {
      console.error('Failed to fetch set:', error);
    }
  };

  const fetchCardsDueToday = async (): Promise<SpacedRepetitionQuestion[]> => {
    if (!userId) return [];

    try {
      const { data: schedulesData, error } = await ((supabase as any)
        .from('spaced_repetition_schedules')
        .select('*, spaced_repetition_questions(*)') as any)
        .eq('user_id', userId)
        .lte('next_review_date', new Date().toISOString());

      if (error) throw error;

      const rawSchedules = (schedulesData || []) as any[];
      return rawSchedules.map(s => s.spaced_repetition_questions).filter(Boolean) as unknown as SpacedRepetitionQuestion[];
    } catch (error) {
      console.error('Failed to fetch cards due today:', error);
      return [];
    }
  };

  const recordAttempt = async (questionId: string, selectedIndex: number, responseTime: number): Promise<boolean> => {
    if (!userId) return false;

    try {
      const schedule = schedules.find(s => s.question_id === questionId);
      let activeSchedule: SpacedRepetitionSchedule | null | undefined = schedule;
      if (!activeSchedule) {
        const { data } = await ((supabase as any)
          .from('spaced_repetition_schedules')
          .select('*') as any)
          .eq('user_id', userId)
          .eq('question_id', questionId)
          .maybeSingle();
        activeSchedule = data as unknown as SpacedRepetitionSchedule | null;
      }

      let question = questions.find(q => q.id === questionId || (q as any).question_id === questionId);
      if (!question) {
        // Fetch question if not in state
        const { data: qData, error: qError } = await (supabase as any)
          .from('spaced_repetition_questions')
          .select('*')
          .eq('id', questionId)
          .single();

        if (qError || !qData) {
          console.error('Failed to fetch question for recordAttempt:', qError);
          return false;
        }

        question = qData as unknown as SpacedRepetitionQuestion;
        // Temporary fix for property naming inconsistency
        (question as any).correct_answer_index = (question as any).correct_answer_index;
      }

      const correctAnswerIndex = (question?.correct_answer_index ?? (question as any)?.correct_answer_index);
      const isCorrect = selectedIndex === correctAnswerIndex;

      console.log(`[SR Debug] Recording attempt for Q:${questionId}. Selected:${selectedIndex}, Correct:${correctAnswerIndex}, isCorrect:${isCorrect}`);
      const qualityRating = getQualityRatingFromCorrectness(isCorrect, responseTime);

      const { error: attemptError } = await ((supabase as any)
        .from('spaced_repetition_attempts')
        .insert({
          user_id: userId,
          question_id: questionId,
          selected_answer_index: selectedIndex,
          is_correct: isCorrect,
          response_time_ms: responseTime,
          quality_rating: qualityRating,
        } as any) as any);

      if (attemptError) throw attemptError;

      if (activeSchedule) {
        const nextReview = calculateNextReview(activeSchedule, qualityRating);
        const { error: updateError } = await ((supabase as any)
          .from('spaced_repetition_schedules')
          .update({
            ease_factor: nextReview.easeFactor,
            interval_days: nextReview.interval,
            repetitions: nextReview.repetitions,
            next_review_date: nextReview.nextReviewDate.toISOString(),
            last_reviewed_at: new Date().toISOString(),
            last_quality_rating: qualityRating,
            updated_at: new Date().toISOString()
          } as any) as any)
          .eq('id', activeSchedule.id);

        if (updateError) throw updateError;
      } else {
        // Create a new schedule for this user and question
        const initialSched = initializeSchedule(questionId, userId);
        const nextReview = calculateNextReview(initialSched as SpacedRepetitionSchedule, qualityRating);

        const { error: insertScheduleError } = await ((supabase as any)
          .from('spaced_repetition_schedules')
          .insert({
            user_id: userId,
            question_id: questionId,
            ease_factor: nextReview.easeFactor,
            interval_days: nextReview.interval,
            repetitions: nextReview.repetitions,
            next_review_date: nextReview.nextReviewDate.toISOString(),
            last_reviewed_at: new Date().toISOString(),
            last_quality_rating: qualityRating,
          } as any) as any);

        if (insertScheduleError) throw insertScheduleError;
      }

      // Update streak and master stats
      await updateStreakData(isCorrect);
      checkForAchievements();

      return true;
    } catch (error: any) {
      console.error('Failed to record attempt:', error);
      alert('Failed to record attempt: ' + (error.message || JSON.stringify(error)));
      return false;
    }
  };

  const getQuestionsForSet = async (setId: string): Promise<SpacedRepetitionQuestion[]> => {
    try {
      const { data, error } = await ((supabase as any)
        .from('spaced_repetition_questions')
        .select('*') as any)
        .eq('set_id', setId)
        .order('order_index', { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as SpacedRepetitionQuestion[];
    } catch (error) {
      console.error('Failed to get questions for set:', error);
      return [];
    }
  };

  const updateStreakData = async (isCorrect: boolean) => {
    if (!userId) return;

    try {
      // 1. Get current card stats from RPC
      const { data: statsData, error: statsError } = await (supabase as any)
        .rpc('get_user_card_stats', { p_user_id: userId });

      if (statsError) throw statsError;

      let currentStreak = streak?.current_streak_days || 0;
      const today = new Date().toDateString();
      const lastPractice = streak?.last_practice_date ? new Date(streak.last_practice_date).toDateString() : null;

      // Only increment streak if this is the first practice of the day
      if (isCorrect && lastPractice !== today) {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);

        if (lastPractice === yesterday.toDateString()) {
          currentStreak += 1;
        } else {
          currentStreak = 1;
        }
      }

      const longest = Math.max(currentStreak, streak?.longest_streak_days || 0);

      const { data, error } = await ((supabase as any)
        .from('user_streaks')
        .upsert({
          user_id: userId,
          current_streak_days: currentStreak,
          longest_streak_days: longest,
          last_practice_date: lastPractice === today ? streak?.last_practice_date : today,
          total_cards_learned: statsData.total_learned,
          total_cards_mastered: statsData.total_mastered,
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' }) as any)
        .select()
        .single();

      if (!error && data) {
        setStreak(data as unknown as UserStreak);
      }
    } catch (error) {
      console.error('Failed to update streak:', error);
    }
  };

  const checkForAchievements = async () => {
    if (!userId || !streak) return;

    try {
      const { count: totalAttempts, error: countError } = await ((supabase as any)
        .from('spaced_repetition_attempts')
        .select('id', { count: 'exact' }) as any)
        .eq('user_id', userId);

      if (countError) {
        console.error('Failed to count attempts:', countError);
        return;
      }

      const attemptsCount = totalAttempts || 0;

      const achievementType = get_achievement_unlocked(attemptsCount);

      if (achievementType && !achievements.find(a => a.achievement_type === achievementType)) {
        const { data, error } = await ((supabase as any)
          .from('user_achievements')
          .insert({
            user_id: userId,
            achievement_type: achievementType,
            achievement_name: achievementType,
            earned_at: new Date().toISOString(),
          } as any) as any)
          .select()
          .single();

        if (!error && data) {
          setAchievements([...achievements, data as unknown as UserAchievement]);
        }
      }
    } catch (error) {
      console.error('Failed to check achievements:', error);
    }
  };

  const get_achievement_unlocked = (attempts: number) => {
    if (!streak) return null;
    return getAchievementUnlocked(
      streak.total_cards_mastered,
      streak.current_streak_days,
      attempts
    );
  };

  const getStreakData = () => streak;
  const getAchievements = () => achievements;

  const saveActiveSession = async (setId: string, sessionState: SpacedRepetitionSessionState): Promise<boolean> => {
    if (!userId) return false;
    try {
      const payload: any = {
        user_id: userId,
        set_id: setId,
        current_question_index: sessionState.currentQuestionIndex,
        questions: sessionState.questions,
        results: sessionState.results,
        session_start_time: new Date(sessionState.sessionStartTime).toISOString(),
        updated_at: new Date().toISOString(),
        is_completed: sessionState.isCompleted
      };

      const { error } = await ((supabase as any)
        .from('spaced_repetition_sessions')
        .upsert(payload, { onConflict: 'user_id, set_id' }) as any);

      if (error) {
        // Fallback for if column hasn't been added yet
        if (error.code === '42703') { // undefined_column
          delete payload.is_completed;
          await ((supabase as any)
            .from('spaced_repetition_sessions')
            .upsert(payload, { onConflict: 'user_id, set_id' }) as any);
        } else {
          throw error;
        }
      }
      return true;
    } catch (error) {
      console.error('Failed to save active session:', error);
      return false;
    }
  };

  const fetchActiveSession = async (setId: string): Promise<any | null> => {
    if (!userId) return null;
    try {
      const { data, error } = await ((supabase as any)
        .from('spaced_repetition_sessions')
        .select('*') as any)
        .eq('user_id', userId)
        .eq('set_id', setId)
        .maybeSingle();

      if (error) throw error;
      if (!data) return null;

      if (data.is_completed) {
        clearActiveSession(setId);
        return null;
      }

      return {
        currentQuestionIndex: data.current_question_index,
        questions: data.questions,
        results: data.results,
        isCompleted: data.is_completed || false,
        sessionStartTime: new Date(data.session_start_time).getTime(),
        currentQuestionStartTime: Date.now() // Reset timer on resume
      };
    } catch (error) {
      console.error('Failed to fetch active session:', error);
      return null;
    }
  };

  const clearActiveSession = async (setId: string): Promise<void> => {
    if (!userId) return;
    try {
      await ((supabase as any)
        .from('spaced_repetition_sessions')
        .delete() as any)
        .eq('user_id', userId)
        .eq('set_id', setId);
    } catch (error) {
      console.error('Failed to clear active session:', error);
    }
  };

  const assignSet = async (setId: string, userIds: string[], _dueDate?: string | null): Promise<boolean> => {
    if (!userId) return false;
    try {
      // Ongoing practice: never store a due date (DEC-20261102-22)
      const assignments = userIds.map(uId => ({
        set_id: setId,
        user_id: uId,
        assigned_by: userId,
        due_date: null
      }));

      const { error } = await (supabase as any)
        .from('set_assignments')
        .upsert(assignments, { onConflict: 'set_id, user_id' });

      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Failed to assign set:', error);
      return false;
    }
  };

  const fetchAllStudents = async (): Promise<any[]> => {
    try {
      console.log('SpacedRepetitionContext: Fetching all students for assignment...');
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('display_name');

      if (error) {
        console.error('SpacedRepetitionContext: Error fetching students:', error);
        throw error;
      }

      // Filter for students (role is 'user' or null/undefined)
      // This matches the logic in AdminUsersPage which defaults missing roles to 'user'
      const students = (data || []).filter(u => !u.role || u.role === 'user');
      console.log(`SpacedRepetitionContext: Found ${students.length} students`);

      return students;
    } catch (error) {
      console.error('SpacedRepetitionContext: Failed to fetch students:', error);
      return [];
    }
  };

  const fetchStudyPlansAndAssignments = async () => {
    if (!userId) return;
    try {
      const [templatesRes, assignmentRes] = await Promise.all([
        ((supabase as any).from('spaced_repetition_study_plans').select('*').eq('creator_id', userId).eq('is_template', true)),
        ((supabase as any).from('study_plan_assignments').select('*, plan:spaced_repetition_study_plans(*)').eq('user_id', userId).eq('is_active', true).maybeSingle())
      ]);

      setStudyPlanTemplates((templatesRes.data || []) as unknown as SpacedRepetitionStudyPlan[]);
      setActiveStudyPlanAssignment(assignmentRes.data as unknown as StudyPlanAssignment | null);
    } catch (error) {
      console.error('Failed to fetch study plans:', error);
    }
  };

  const createStudyPlanTemplate = async (title: string, setIds: string[], targetDate: string, strategy: 'balanced' | 'sequential'): Promise<SpacedRepetitionStudyPlan | null> => {
    if (!userId) return null;
    try {
      const { data, error } = await (supabase as any)
        .from('spaced_repetition_study_plans')
        .insert([{
          creator_id: userId,
          title: title,
          set_ids: setIds,
          target_date: targetDate,
          strategy: strategy,
          is_template: true,
          is_active: true
        }])
        .select()
        .single();

      if (error) throw error;
      const newPlan = data as unknown as SpacedRepetitionStudyPlan;
      setStudyPlanTemplates([...studyPlanTemplates, newPlan]);
      return newPlan;
    } catch (error) {
      console.error('Failed to create study plan template:', error);
      return null;
    }
  };

  const deleteStudyPlanTemplate = async (planId: string): Promise<boolean> => {
    if (!userId) return false;
    try {
      const { error } = await (supabase as any)
        .from('spaced_repetition_study_plans')
        .delete()
        .eq('id', planId)
        .eq('creator_id', userId);

      if (error) throw error;
      setStudyPlanTemplates(studyPlanTemplates.filter(p => p.id !== planId));
      return true;
    } catch (error) {
      console.error('Failed to delete study plan template:', error);
      return false;
    }
  };

  const assignStudyPlan = async (planId: string, userIds: string[]): Promise<boolean> => {
    if (!userId) return false;
    try {
      // For each user, deactivate their current active assignment first
      for (const targetUserId of userIds) {
        const { error: deactivateError } = await (supabase as any)
          .from('study_plan_assignments')
          .update({ is_active: false })
          .eq('user_id', targetUserId)
          .eq('is_active', true);

        if (deactivateError) console.error(`Failed to deactivate plan for user ${targetUserId}:`, deactivateError);
      }

      const assignmentRecords = userIds.map(uid => ({
        plan_id: planId,
        user_id: uid,
        assigned_by: userId,
        is_active: true
      }));

      const { error: insertError } = await (supabase as any)
        .from('study_plan_assignments')
        .insert(assignmentRecords);

      if (insertError) throw insertError;

      // If we assigned to ourselves, refresh our active plan state
      if (userIds.includes(userId)) {
        fetchStudyPlansAndAssignments();
      }

      return true;
    } catch (error) {
      console.error('Failed to assign study plan:', error);
      return false;
    }
  };

  const createTopic = async (title: string): Promise<string | null> => {
    if (!userId) return null;
    const trimmed = title.trim();
    if (!trimmed) return null;

    try {
      const nextSortOrder = topics.reduce((max, t) => Math.max(max, t.sort_order ?? 0), -1) + 1;
      const { data, error } = await ((supabase as any)
        .from('spaced_repetition_topics')
        .insert({
          user_id: userId,
          title: trimmed,
          sort_order: nextSortOrder,
        } as any) as any)
        .select()
        .single();

      if (error) throw error;
      const newTopic = data as unknown as SpacedRepetitionTopic;
      setTopics((prev) => [...prev, newTopic].sort((a, b) => a.sort_order - b.sort_order));
      return newTopic.id;
    } catch (error) {
      console.error('Failed to create topic:', error);
      return null;
    }
  };

  const renameTopic = async (topicId: string, title: string): Promise<boolean> => {
    const trimmed = title.trim();
    if (!trimmed) return false;

    const previous = topics;
    setTopics((prev) => prev.map((t) => (t.id === topicId ? { ...t, title: trimmed } : t)));

    try {
      const { error } = await ((supabase as any)
        .from('spaced_repetition_topics')
        .update({ title: trimmed, updated_at: new Date().toISOString() } as any) as any)
        .eq('id', topicId);
      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Failed to rename topic:', error);
      setTopics(previous);
      return false;
    }
  };

  const deleteTopic = async (topicId: string): Promise<boolean> => {
    const previousTopics = topics;
    const previousSets = sets;

    setTopics((prev) => prev.filter((t) => t.id !== topicId));
    setSets((prev) =>
      prev.map((s) => (s.topic_id === topicId ? { ...s, topic_id: null } : s))
    );

    try {
      const { error } = await (supabase as any)
        .from('spaced_repetition_topics')
        .delete()
        .eq('id', topicId);
      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Failed to delete topic:', error);
      setTopics(previousTopics);
      setSets(previousSets);
      return false;
    }
  };

  const reorderTopics = async (orderedIds: string[]): Promise<boolean> => {
    const previous = topics;
    const nextTopics = orderedIds
      .map((id, index) => {
        const topic = topics.find((t) => t.id === id);
        return topic ? { ...topic, sort_order: index } : null;
      })
      .filter(Boolean) as SpacedRepetitionTopic[];

    setTopics(nextTopics);

    try {
      await Promise.all(
        orderedIds.map((id, index) =>
          ((supabase as any)
            .from('spaced_repetition_topics')
            .update({ sort_order: index, updated_at: new Date().toISOString() } as any) as any)
            .eq('id', id)
        )
      );
      return true;
    } catch (error) {
      console.error('Failed to reorder topics:', error);
      setTopics(previous);
      return false;
    }
  };

  const reorderSetsInContainer = async (
    topicId: string | null,
    orderedSetIds: string[]
  ): Promise<boolean> => {
    const previous = sets;
    const orderMap = new Map(orderedSetIds.map((id, index) => [id, index]));

    setSets((prev) =>
      prev
        .map((s) => {
          if (!orderMap.has(s.id)) return s;
          return {
            ...s,
            topic_id: topicId,
            sort_order: orderMap.get(s.id) ?? 0,
          };
        })
        .sort((a, b) => {
          const topicCmp = String(a.topic_id || '').localeCompare(String(b.topic_id || ''));
          if (topicCmp !== 0) return topicCmp;
          return (a.sort_order ?? 0) - (b.sort_order ?? 0);
        })
    );

    try {
      await Promise.all(
        orderedSetIds.map((id, index) =>
          ((supabase as any)
            .from('spaced_repetition_sets')
            .update({
              topic_id: topicId,
              sort_order: index,
              updated_at: new Date().toISOString(),
            } as any) as any)
            .eq('id', id)
        )
      );
      return true;
    } catch (error) {
      console.error('Failed to reorder sets:', error);
      setSets(previous);
      return false;
    }
  };

  return (
    <SpacedRepetitionContextInstance.Provider
      value={{
        sets,
        topics,
        currentSet,
        questions,
        schedules,
        streak,
        achievements,
        loading,
        cardsDueToday,
        assignedSets,
        setAssignmentMap,
        createSet,
        addQuestions,
        updateSet,
        updateQuestion,
        deleteQuestion,
        deleteSet,
        restoreSet,
        permanentlyDeleteSet,
        fetchSet,
        fetchRecycleBin,
        fetchCardsDueToday,
        fetchAllData,
        recordAttempt,
        getQuestionsForSet,
        getStreakData,
        getAchievements,
        saveActiveSession,
        fetchActiveSession,
        clearActiveSession,
        assignSet,
        fetchAllStudents,
        studyPlanTemplates,
        activeStudyPlanAssignment,
        fetchStudyPlansAndAssignments,
        createStudyPlanTemplate,
        assignStudyPlan,
        deleteStudyPlanTemplate,
        createTopic,
        renameTopic,
        deleteTopic,
        reorderTopics,
        reorderSetsInContainer,
      }}
    >
      {children}
    </SpacedRepetitionContextInstance.Provider>
  );
};

export const useSpacedRepetition = () => {
  const context = useContext(SpacedRepetitionContextInstance);
  if (context === undefined) {
    throw new Error('useSpacedRepetition must be used within SpacedRepetitionProvider');
  }
  return context;
};