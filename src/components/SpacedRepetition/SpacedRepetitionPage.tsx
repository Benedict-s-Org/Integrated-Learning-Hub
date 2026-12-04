import React, { useEffect, useRef, useState } from 'react';
import { SpacedRepetitionHub } from './SpacedRepetitionHub';
import { ImportSourceSelector } from './ImportSourceSelector';
import { ManualQuestionEntry } from './ManualQuestionEntry';
import { FileImporter } from './FileImporter';
import { NotionImporter } from './NotionImporter';
import { QuestionCard } from './QuestionCard';
import { SessionSummary } from './SessionSummary';
import { useSpacedRepetition } from '../../context/SpacedRepetitionContext';
import { SpacedRepetitionSessionState } from '../../types';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Login } from '../Auth/Login';
import { supabase } from '../../lib/supabase';
import { SpacedRepetitionAnalytics } from './SpacedRepetitionAnalytics';

type PageState =
  | { view: 'hub' }
  | {
    view: 'createNew';
    source?: 'manual' | 'file' | 'notion';
    initialImportData?: {
      title: string;
      description: string;
      questions: any[];
      notionDatabaseId?: string;
    }
  }
  | { view: 'learning'; setId: string | string[]; setTitle?: string }
  | { view: 'edit'; setId: string; initialData: { title: string; description: string; questions: any[]; topic_id?: string | null } }
  | { view: 'analytics' };

interface SpacedRepetitionPageProps {
  /** When opening from Unified Assignments, open prep for this set */
  focusSetId?: string;
  focusSetTitle?: string;
}

export const SpacedRepetitionPage: React.FC<SpacedRepetitionPageProps> = ({
  focusSetId,
  focusSetTitle,
}) => {
  const { user } = useAuth();
  const {
    createSet,
    addQuestions,
    updateSet,
    updateQuestion,
    deleteQuestion,
    getQuestionsForSet,
    recordAttempt,
    streak,
    saveActiveSession,
    fetchActiveSession,
    clearActiveSession,
    sets,
    topics,
  } = useSpacedRepetition();

  const [state, setState] = useState<PageState>({ view: 'hub' });
  const [sessionState, setSessionState] = useState<SpacedRepetitionSessionState | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);
  const [resumptionData, setResumptionData] = useState<{ setId: string | string[]; sessionData: any; intendedLimit: number; setTitle?: string } | null>(null);
  const [prepSession, setPrepSession] = useState<{ setId?: string | string[]; setTitle?: string; isMasterMode?: boolean } | null>(null);
  const [selectedSize, setSelectedSize] = useState<number | 'custom'>(20);
  const [customSize, setCustomSize] = useState<number>(10);
  const [excludedQuestionIds, setExcludedQuestionIds] = useState<string[]>([]);
  const [masterModeSetId, setMasterModeSetId] = useState<string | null>(null);
  const consumedFocusSetRef = useRef<string | null>(null);

  useEffect(() => {
    if (!focusSetId) return;
    if (consumedFocusSetRef.current === focusSetId) return;
    consumedFocusSetRef.current = focusSetId;
    setExcludedQuestionIds([]);
    setPrepSession({ setId: focusSetId, setTitle: focusSetTitle });
  }, [focusSetId, focusSetTitle]);

  // If user is not logged in or authorized
  if (!user) return <Login />;
  if (!user.can_access_spaced_repetition) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-600">You don't have access to Spaced Repetition Learning yet.</p>
        </div>
      </div>
    );
  }

  // ─── Session Logic ───────────────────────────────────────────────────

  const getSessionIdStr = (id?: string | string[]): string => {
    if (!id) return 'global';
    if (Array.isArray(id)) {
      // Use a more stable hash for the plan IDs
      const joinedIds = [...id].sort().join(',');
      // Generate a short deterministic hash or just use the first 40 chars of the sorted string
      return `plan_${joinedIds.substring(0, 40)}`;
    }
    return id;
  };

  const startSession = async (setId?: string | string[], forceFresh = false, limit = 20, setTitle?: string, excludeIds: string[] = [], isMasterModeOverride?: boolean) => {
    setLoadingSession(true);
    // Use a composite key or "global" for the active session identifier
    const effectiveSetId = getSessionIdStr(setId);

    try {
      if (!forceFresh) {
        const existingSession = await fetchActiveSession(effectiveSetId);
        const isFactuallyCompleted = existingSession && (existingSession.isCompleted || existingSession.results.length === existingSession.questions.length);

        if (existingSession && !isFactuallyCompleted) {
          setResumptionData({ setId: effectiveSetId, sessionData: existingSession, intendedLimit: limit, setTitle });
          setLoadingSession(false);
          return;
        } else if (existingSession && isFactuallyCompleted) {
          // Auto-clear silent completed sessions
          await clearActiveSession(effectiveSetId);
        }
      }

      let schedulesQuery = (supabase as any)
        .from('spaced_repetition_schedules')
        .select('*, spaced_repetition_questions!inner(*)')
        .eq('user_id', user.id);

      if (setId) {
        if (Array.isArray(setId)) {
          schedulesQuery = schedulesQuery.in('spaced_repetition_questions.set_id', setId);
        } else {
          schedulesQuery = schedulesQuery.eq('spaced_repetition_questions.set_id', setId);
        }
      }

      const { data: schedulesRes, error: schedulesError } = await schedulesQuery;

      if (schedulesError) throw schedulesError;

      let sessionQuestions: any[] = [];

      if (setId) {
        // ── Specific Set(s) / Study Plan Session ──────────────────────
        const idArray = Array.isArray(setId) ? setId : [setId];
        let setQuestions: any[] = [];
        for (const sid of idArray) {
          const qs = await getQuestionsForSet(sid);
          setQuestions = setQuestions.concat(qs);
        }

        const setSchedules = (schedulesRes || []).filter((s: any) => idArray.includes(s.spaced_repetition_questions?.set_id));

        // Build lookup of question_id → schedule for quick access
        const scheduleMap = new Map<string, any>();
        setSchedules.forEach((s: any) => scheduleMap.set(s.question_id, s));

        const now = new Date();
        now.setHours(0, 0, 0, 0);

        // ── Tier 1: Brand-new cards (no schedule entry at all) ──
        const brandNewCards = setQuestions.filter((q: any) => !scheduleMap.has(q.id));

        // ── Tier 2 & 3: Cards that HAVE a schedule ──
        const scheduledQuestions = setQuestions.filter((q: any) => scheduleMap.has(q.id));

        const dueScheduledCards: { question: any; schedule: any }[] = [];
        const alreadyReviewedIds = new Set<string>();

        for (const q of scheduledQuestions) {
          const s = scheduleMap.get(q.id)!;
          const reviewDate = new Date(s.next_review_date);
          reviewDate.setHours(0, 0, 0, 0);
          const isDue = reviewDate.getTime() <= now.getTime();

          const hoursSinceReview = s.last_reviewed_at
            ? (Date.now() - new Date(s.last_reviewed_at).getTime()) / (1000 * 60 * 60)
            : Infinity;
          const reviewedToday = hoursSinceReview < 16;

          if (isDue && (!reviewedToday || s.interval_days === 0)) {
            dueScheduledCards.push({ question: q, schedule: s });
          } else if (reviewedToday && s.interval_days > 0) {
            alreadyReviewedIds.add(q.id);
          }
        }

        // Review Pool (sorted by next_review_date ascending, then by repetitions ascending)
        const reviewPoolAsc = dueScheduledCards.sort((a, b) => {
          const dateA = new Date(a.schedule.next_review_date).getTime();
          const dateB = new Date(b.schedule.next_review_date).getTime();
          if (dateA !== dateB) return dateA - dateB;
          return a.schedule.repetitions - b.schedule.repetitions;
        }).map(d => d.question);

        let newCards = [...brandNewCards];
        let reviews = [...reviewPoolAsc];

        function getSessionTargets(targetLimit: number) {
          if (targetLimit === 5) return { targetNew: 3, targetNear: 1, targetFar: 1 };
          if (targetLimit === 10) return { targetNew: 6, targetNear: 3, targetFar: 1 };
          if (targetLimit === 15) return { targetNew: 9, targetNear: 4, targetFar: 2 };
          if (targetLimit === 20) return { targetNew: 12, targetNear: 6, targetFar: 2 };
          
          // Custom amounts
          if (targetLimit < 10) {
            const base = Math.max(1, Math.floor(targetLimit / 5));
            const far = base;
            const near = base;
            const targetNew = targetLimit - (far + near);
            return { targetNew, targetNear: near, targetFar: far };
          } else {
            const base = Math.max(1, Math.floor(targetLimit / 10));
            const far = base;
            const near = base * 3;
            const targetNew = targetLimit - (far + near);
            return { targetNew, targetNear: near, targetFar: far };
          }
        }

        const { targetNew, targetNear, targetFar } = getSessionTargets(limit);

        const selectedNew: any[] = [];
        const selectedNear: any[] = [];
        const selectedFar: any[] = [];

        // Initial Assignments
        while (selectedNew.length < targetNew && newCards.length > 0) {
          selectedNew.push(newCards.shift());
        }
        while (selectedNear.length < targetNear && reviews.length > 0) {
          selectedNear.push(reviews.shift()); // Take from front (most urgent)
        }
        while (selectedFar.length < targetFar && reviews.length > 0) {
          selectedFar.push(reviews.pop()); // Take from back (least urgent/furthest)
        }

        // Fallback logic for missing slots
        let missing = limit - (selectedNew.length + selectedNear.length + selectedFar.length);

        while (missing > 0) {
          if (reviews.length > 0) {
            selectedNear.push(reviews.shift());
            missing--;
          } else if (newCards.length > 0) {
            selectedNew.push(newCards.shift());
            missing--;
          } else {
            const nonDueCards = scheduledQuestions.filter(
              (q: any) => !dueScheduledCards.some(d => d.question.id === q.id) && !alreadyReviewedIds.has(q.id)
            );
            const stillMissing = limit - (selectedNew.length + selectedNear.length + selectedFar.length);
            const extraRes = nonDueCards.slice(0, stillMissing);
            selectedFar.push(...extraRes);
            break;
          }
        }

        // Mix them into chunks (round-robin interleave)
        const mixedList: any[] = [];
        while (selectedNew.length > 0 || selectedNear.length > 0 || selectedFar.length > 0) {
          if (selectedNew.length > 0) mixedList.push(selectedNew.shift());
          if (selectedNear.length > 0) mixedList.push(selectedNear.shift());
          if (selectedFar.length > 0) mixedList.push(selectedFar.shift());
        }

        // Filter out excluded IDs for Master Mode streaks
        const filterExcluded = (arr: any[]) => arr.filter((q: any) => !excludeIds.includes(q.id));

        sessionQuestions = filterExcluded(mixedList).slice(0, limit);
      } else {
        // ── Global Review Session ─────────────────────────────────────
        // First: get all the user's sets to find unseen cards
        const { data: userSets } = await (supabase as any)
          .from('spaced_repetition_sets')
          .select('id')
          .eq('created_by', user.id)
          .eq('is_deleted', false);

        const allSetIds = (userSets || []).map((s: any) => s.id);

        // Fetch ALL questions from user's sets
        let allQuestions: any[] = [];
        if (allSetIds.length > 0) {
          const { data: qData } = await (supabase as any)
            .from('spaced_repetition_questions')
            .select('*')
            .in('set_id', allSetIds);
          allQuestions = (qData || []) as any[];
        }

        // Build schedule lookup
        const globalScheduleMap = new Map<string, any>();
        (schedulesRes || []).forEach((s: any) => globalScheduleMap.set(s.question_id, s));

        const now = new Date();
        now.setHours(0, 0, 0, 0);

        // ── Tier 1: Brand-new cards (no schedule entry at all) ──
        const brandNewCards = allQuestions.filter(q => !globalScheduleMap.has(q.id));

        // ── Tier 2 & 3: Scheduled cards ──
        const scheduledQuestions = allQuestions.filter((q: any) => globalScheduleMap.has(q.id));
        const dueScheduledCards: { question: any; schedule: any }[] = [];
        const alreadyReviewedIds = new Set<string>();

        (schedulesRes || []).forEach((s: any) => {
          const reviewDate = new Date(s.next_review_date);
          reviewDate.setHours(0, 0, 0, 0);
          const isDue = reviewDate.getTime() <= now.getTime();

          const hoursSinceReview = s.last_reviewed_at
            ? (Date.now() - new Date(s.last_reviewed_at).getTime()) / (1000 * 60 * 60)
            : Infinity;
          const reviewedToday = hoursSinceReview < 16;

          if (isDue && (!reviewedToday || s.interval_days === 0)) {
            dueScheduledCards.push({
              question: { ...s.spaced_repetition_questions, id: s.question_id }, // Ensure ID matches question
              schedule: s
            });
          } else if (reviewedToday && s.interval_days > 0) {
            alreadyReviewedIds.add(s.question_id);
          }
        });

        // Review Pool (sorted by next_review_date ascending, then by repetitions ascending)
        const reviewPoolAsc = dueScheduledCards.sort((a, b) => {
          const dateA = new Date(a.schedule.next_review_date).getTime();
          const dateB = new Date(b.schedule.next_review_date).getTime();
          if (dateA !== dateB) return dateA - dateB;
          return a.schedule.repetitions - b.schedule.repetitions;
        }).map(d => d.question);

        let newCards = [...brandNewCards];
        let reviews = [...reviewPoolAsc];

        function getSessionTargets(targetLimit: number) {
          if (targetLimit === 5) return { targetNew: 3, targetNear: 1, targetFar: 1 };
          if (targetLimit === 10) return { targetNew: 6, targetNear: 3, targetFar: 1 };
          if (targetLimit === 15) return { targetNew: 9, targetNear: 4, targetFar: 2 };
          if (targetLimit === 20) return { targetNew: 12, targetNear: 6, targetFar: 2 };
          
          // Custom amounts
          if (targetLimit < 10) {
            // 3:1:1 ratio
            const base = Math.max(1, Math.floor(targetLimit / 5));
            const far = base;
            const near = base;
            const targetNew = targetLimit - (far + near);
            return { targetNew, targetNear: near, targetFar: far };
          } else {
            // 6:3:1 ratio
            const base = Math.max(1, Math.floor(targetLimit / 10));
            const far = base;
            const near = base * 3;
            const targetNew = targetLimit - (far + near);
            return { targetNew, targetNear: near, targetFar: far };
          }
        }

        const { targetNew, targetNear, targetFar } = getSessionTargets(limit);

        const selectedNew: any[] = [];
        const selectedNear: any[] = [];
        const selectedFar: any[] = [];

        // Initial Assignments
        while (selectedNew.length < targetNew && newCards.length > 0) {
          selectedNew.push(newCards.shift());
        }
        while (selectedNear.length < targetNear && reviews.length > 0) {
          selectedNear.push(reviews.shift()); // Take from front (most urgent)
        }
        while (selectedFar.length < targetFar && reviews.length > 0) {
          selectedFar.push(reviews.pop()); // Take from back (least urgent/furthest)
        }

        // Fallback logic for missing slots
        let missing = limit - (selectedNew.length + selectedNear.length + selectedFar.length);

        while (missing > 0) {
          if (reviews.length > 0) {
            // Prefer ReviewNear from remaining pool
            selectedNear.push(reviews.shift());
            missing--;
          } else if (newCards.length > 0) {
            selectedNew.push(newCards.shift());
            missing--;
          } else {
            // No more due/new cards available. Fallback to non-due scheduled cards
            const nonDueCards = scheduledQuestions.filter(
              (q: any) => !dueScheduledCards.some(d => d.question.id === q.id) && !alreadyReviewedIds.has(q.id)
            );
            const stillMissing = limit - (selectedNew.length + selectedNear.length + selectedFar.length);
            const extraRes = nonDueCards.slice(0, stillMissing);
            selectedFar.push(...extraRes);
            break;
          }
        }

        // Mix them into chunks (round-robin interleave)
        const mixedList: any[] = [];
        while (selectedNew.length > 0 || selectedNear.length > 0 || selectedFar.length > 0) {
          if (selectedNew.length > 0) mixedList.push(selectedNew.shift());
          if (selectedNear.length > 0) mixedList.push(selectedNear.shift());
          if (selectedFar.length > 0) mixedList.push(selectedFar.shift());
        }

        sessionQuestions = mixedList
          .filter((q: any) => q && q.question_text) // filter out broken joins
          .slice(0, limit);
      }

      if (sessionQuestions.length === 0) {
        alert("No questions found or all cards are up to date.");
        setLoadingSession(false);
        return;
      }

      const now = Date.now();
      const isActiveMasterMode = isMasterModeOverride !== undefined
        ? isMasterModeOverride
        : (setId ? (Array.isArray(setId) ? false : masterModeSetId === setId) : (masterModeSetId === 'global'));

      const newSessionState: SpacedRepetitionSessionState = {
        currentQuestionIndex: 0,
        questions: sessionQuestions,
        results: [],
        isCompleted: false,
        sessionStartTime: now,
        currentQuestionStartTime: now,
        isMasterMode: isActiveMasterMode
      };

      setSessionState(newSessionState);

      // If we just started a session that matches our Hub toggle, reset it
      if ((!Array.isArray(setId) && masterModeSetId === setId) || (masterModeSetId === 'global' && !setId)) {
        setMasterModeSetId(null);
      }

      // Save initial session only if not in master mode (using the session's captured state)
      if (!newSessionState.isMasterMode) {
        await saveActiveSession(effectiveSetId, newSessionState);
      }

      setState({
        view: 'learning',
        setId: setId || effectiveSetId, // Keep original setId parameter for state tracking
        setTitle: setTitle || (setId ? 'Loading Set...' : 'Global Review')
      });
      setLoadingSession(false);
    } catch (error) {
      console.error("Failed to start session:", error);
      alert("Failed to start session. Please try again.");
    } finally {
      setLoadingSession(false);
    }
  };

  const resumeSession = async () => {
    if (!resumptionData) return;

    let sessionData = resumptionData.sessionData;

    // Check if the current question has already been answered
    const currentQuestion = sessionData.questions[sessionData.currentQuestionIndex];
    const isAnswered = sessionData.results.some((r: any) => r.question_id === currentQuestion?.id);

    // If it's already answered, move to the next one
    const isFactuallyCompleted = sessionData.isCompleted || sessionData.results.length === sessionData.questions.length;

    if (isAnswered && sessionData.currentQuestionIndex < sessionData.questions.length - 1) {
      sessionData = {
        ...sessionData,
        currentQuestionIndex: sessionData.currentQuestionIndex + 1,
        currentQuestionStartTime: Date.now()
      };
      // Save the advanced index so we don't need to do this check again
      await saveActiveSession(getSessionIdStr(resumptionData.setId), sessionData);
    } else if (isFactuallyCompleted) {
      // It was the last question and it was answered
      sessionData = { ...sessionData, isCompleted: true };
      await saveActiveSession(getSessionIdStr(resumptionData.setId), sessionData);
    }

    setSessionState(sessionData);
    setState({ view: 'learning', setId: resumptionData.setId, setTitle: resumptionData.setTitle });
    setResumptionData(null);
  };

  const [isSaving, setIsSaving] = useState(false);

  const handleAnswer = async (answerIndex: number, timeSpent: number) => {
    if (!sessionState) return;

    const currentQ = sessionState.questions[sessionState.currentQuestionIndex];
    const isCorrect = answerIndex === currentQ.correct_answer_index;

    let newQuestionsList = [...sessionState.questions];
    if (!isCorrect) {
      // Re-add the question to the end of the session queue
      newQuestionsList.push(currentQ);
    }

    // 1. Optimistic state update for UI responsiveness
    setSessionState(prev => {
      if (!prev) return null;

      const newResult = {
        question_id: currentQ.id,
        selected_answer_index: answerIndex,
        is_correct: isCorrect,
        response_time_ms: timeSpent,
      };

      const newResults = [...prev.results, newResult];
      const isLastQuestion = prev.currentQuestionIndex === newQuestionsList.length - 1;

      return {
        ...prev,
        questions: newQuestionsList,
        results: newResults,
        isCompleted: isLastQuestion
      };
    });

    // 2. Perform and track the actual DB save if not in Master Mode
    if (!sessionState.isMasterMode) {
      setIsSaving(true);
      try {
        await recordAttempt(currentQ.id, answerIndex, timeSpent);

        // Update persistent session state
        if (state.view === 'learning' && sessionState) {
          const isLastQuestion = sessionState.currentQuestionIndex === newQuestionsList.length - 1;
          const updatedSession = {
            ...sessionState,
            questions: newQuestionsList,
            results: [...sessionState.results, {
              question_id: currentQ.id,
              selected_answer_index: answerIndex,
              is_correct: isCorrect,
              response_time_ms: timeSpent,
            }],
            isCompleted: isLastQuestion
          };
          await saveActiveSession(getSessionIdStr(state.setId), updatedSession);
        }
      } catch (err) {
        console.error("Failed to record attempt or save session:", err);
      } finally {
        setIsSaving(false);
      }
    } else {
      console.log("[Master Mode] Skipping analytics recording for Q:", currentQ.id);
    }
  };

  const handleSaveAndExit = async () => {
    if (isSaving) {
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Explicitly save state before exiting if possible
    if (state.view === 'learning' && sessionState) {
      await saveActiveSession(getSessionIdStr(state.setId), sessionState);
    }

    setMasterModeSetId(null);
    setState({ view: 'hub' });
  };

  const handleNext = () => {
    if (!sessionState) return;
    const isLast = sessionState.currentQuestionIndex === sessionState.questions.length - 1;

    if (isLast) {
      setSessionState(prev => prev ? { ...prev, isCompleted: true } : null);
      // Clear persistent session on success only if not in master mode
      if (state.view === 'learning' && !sessionState.isMasterMode) {
        clearActiveSession(getSessionIdStr(state.setId));
      }
    } else {
      const nextIndex = sessionState.currentQuestionIndex + 1;
      const updatedSession = {
        ...sessionState,
        currentQuestionIndex: nextIndex,
        currentQuestionStartTime: Date.now()
      };
      setSessionState(updatedSession);

      // Update persistent index only if not in master mode
      if (state.view === 'learning' && !sessionState.isMasterMode) {
        saveActiveSession(getSessionIdStr(state.setId), updatedSession);
      }
    }
  };

  const handlePrevious = () => {
    setSessionState(prev => {
      if (!prev || prev.currentQuestionIndex === 0) return prev;
      return {
        ...prev,
        currentQuestionIndex: prev.currentQuestionIndex - 1,
        currentQuestionStartTime: Date.now()
      };
    });
  };

  // ─── Creation Logic ──────────────────────────────────────────────────

  const handleSourceSelect = (source: 'manual' | 'file' | 'notion') => {
    setState({ view: 'createNew', source });
  };

  const handleEditSet = async (setId: string) => {
    setLoadingSession(true);
    try {
      const { data: set, error: setError } = await (supabase as any)
        .from('spaced_repetition_sets')
        .select('*')
        .eq('id', setId)
        .single();

      if (setError) throw setError;

      const questions = await getQuestionsForSet(setId);

      setState({
        view: 'edit',
        setId,
        initialData: {
          title: set.title,
          description: set.description || '',
          questions: questions || [],
          topic_id: set.topic_id ?? null,
        }
      });
    } catch (err) {
      console.error("Failed to fetch set for editing:", err);
      alert("Failed to load set data.");
    } finally {
      setLoadingSession(false);
    }
  };

  const handleUpdateSet = async (
    questionsData: any[],
    title: string,
    description: string,
    _notionDatabaseId?: string,
    topicId?: string | null
  ) => {
    if (state.view !== 'edit') return;
    const setId = state.setId;

    try {
      // 1. Update set metadata (re-append sort_order when topic changes)
      const nextTopicId = topicId ?? null;
      const prevTopicId = state.initialData.topic_id ?? null;
      const updates: { title: string; description: string; topic_id: string | null; sort_order?: number } = {
        title,
        description,
        topic_id: nextTopicId,
      };
      if (nextTopicId !== prevTopicId) {
        const siblings = sets.filter(
          (s) => s.id !== setId && (s.topic_id || null) === nextTopicId
        );
        updates.sort_order = siblings.reduce((max, s) => Math.max(max, s.sort_order ?? 0), -1) + 1;
      }
      await updateSet(setId, updates);

      // 2. Identify deleted, updated, and new questions
      const existingQuestions = state.initialData.questions;
      const currentIds = questionsData.map(q => q.id).filter(Boolean);

      // Delete questions that were removed in the UI
      const deletedIds = existingQuestions
        .filter(q => !currentIds.includes(q.id))
        .map(q => q.id);

      for (const qId of deletedIds) {
        await deleteQuestion(qId);
      }

      // Update existing or add new
      const newQuestions = [];
      for (let i = 0; i < questionsData.length; i++) {
        const q = questionsData[i];
        if (q.id) {
          // Update existing
          await updateQuestion(q.id, {
            question_text: q.question_text,
            image_url: q.image_url,
            choices: q.choices,
            correct_answer_index: q.correct_answer_index,
            explanation: q.explanation,
            difficulty: q.difficulty,
            tags: q.tags,
            order_index: i
          });
        } else {
          newQuestions.push({ ...q, order_index: i });
        }
      }

      // 3. Add any new questions
      if (newQuestions.length > 0) {
        await addQuestions(setId, newQuestions);
      }

      setState({ view: 'hub' });
    } catch (error) {
      console.error("Failed to update set:", error);
      alert("Failed to update the question set.");
    }
  };

  /**
   * Final Save Handler (Commit to DB)
   * This function is used by ManualQuestionEntry to actually save the new set.
   */
  const handleInternalSaveSet = async (
    questions: any[],
    title: string,
    description: string,
    notionDatabaseId?: string,
    topicId?: string | null
  ): Promise<void> => {
    try {
      const setId = await createSet(title, description, 'medium', notionDatabaseId, topicId ?? null);
      if (!setId) {
        throw new Error("Failed to create set ID");
      }
      // Here we ensure questions are added IN ORDER
      await addQuestions(setId, questions);
      setState({ view: 'hub' });
    } catch (error) {
      console.error("Failed to save set:", error);
      alert("Failed to save the question set. Please try again.");
    }
  };

  /**
   * Import Preview Handler
   * This function receives data from importers (Notion/File/Manual) and 
   * redirects to the Manual Entry screen for "Edit Before Save".
   */
  const handleQuestionsImportPreview = async (
    questions: any[],
    title: string,
    description: string,
    notionDatabaseId?: string
  ) => {
    try {
      // Instead of saving immediately, redirect to manual entry for confirmation
      // This allows "Edit Before Save" and visual verification of order
      const mappedQuestions = questions.map(q => ({
        ...q,
        question_text: q.question || q.question_text || '',
        choices: q.choices,
        correct_answer_index: q.correct_answer_index,
        explanation: q.explanation || '',
        difficulty: q.difficulty || 'medium',
        tags: q.tags || [],
        image_url: null,
        notion_page_id: q.notion_page_id || null,
      }));

      setState({
        view: 'createNew', // Use createNew with manual source to reuse ManualQuestionEntry as a "Review" step
        source: 'manual',
        initialImportData: {
          title,
          description,
          questions: mappedQuestions,
          notionDatabaseId
        }
      });
    } catch (error) {
      console.error("Failed to prepare import:", error);
      alert("Failed to process questions. Please try again.");
    }
  };

  // ─── Helpers ────────────────────────────────────────────────────────

  const renderModals = () => (
    <>
      {resumptionData && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-2xl animate-in fade-in zoom-in duration-200">
            <h3 className="text-xl font-bold text-gray-900 mb-2 font-display">Resume Session?</h3>
            <p className="text-gray-600 mb-6 text-sm">
              You have an unfinished learning session. Would you like to continue or start over?
            </p>
            <div className="flex flex-col gap-3">
              <button
                onClick={resumeSession}
                className="w-full px-4 py-3 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition-all shadow-sm active:scale-95"
              >
                Resume Progress
              </button>
              <button
                onClick={() => {
                  let startId: string | string[] | undefined = resumptionData.setId;
                  if (typeof startId === 'string' && startId.startsWith('plan_')) {
                    // Can't reconstruct perfectly without saving original array, 
                    // but the key handles overwrite. We pass undefined to fallback, or let id = effectiveSetId
                  } else if (startId === 'global') {
                    startId = undefined;
                  }
                  const limit = resumptionData.intendedLimit;
                  const setTitle = resumptionData.setTitle;
                  setResumptionData(null);
                  startSession(startId, true, limit, setTitle); // `true` here means ignore completed sessions
                }}
                className="w-full px-4 py-3 border border-gray-200 text-gray-700 rounded-lg font-bold hover:bg-gray-50 transition-all active:scale-95"
              >
                Start Fresh
              </button>
              <button
                onClick={() => setResumptionData(null)}
                className="w-full px-4 py-2 text-gray-400 hover:text-gray-600 text-sm font-medium transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {prepSession && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-8 shadow-2xl border border-gray-100 animate-in fade-in zoom-in duration-300">
            <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center mb-6">
              <Loader2 className="w-6 h-6 text-blue-600" />
            </div>
            <h3 className="text-2xl font-bold text-gray-900 mb-2 font-display">Practice Session</h3>
            <p className="text-gray-500 mb-8 text-sm leading-relaxed">
              Choose how many cards you would like to practice in this session.
            </p>

            <div className="space-y-6 mb-8">
              <div className="grid grid-cols-4 gap-2">
                {[5, 10, 15, 20].map((size) => (
                  <button
                    key={size}
                    onClick={() => setSelectedSize(size)}
                    className={`py-2 rounded-xl text-sm font-bold transition-all border ${selectedSize === size
                      ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-200'
                      : 'bg-gray-50 border-gray-100 text-gray-600 hover:bg-white hover:border-blue-200'
                      }`}
                  >
                    {size}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setSelectedSize('custom')}
                className={`w-full py-3 rounded-xl text-sm font-bold transition-all border flex items-center justify-center gap-2 ${selectedSize === 'custom'
                  ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-200'
                  : 'bg-gray-50 border-gray-100 text-gray-600 hover:bg-white hover:border-blue-200'
                  }`}
              >
                <span>Custom Amount</span>
                {selectedSize === 'custom' && (
                  <input
                    type="number"
                    min="1"
                    max="100"
                    autoFocus
                    value={customSize}
                    onChange={(e) => setCustomSize(parseInt(e.target.value) || 1)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-16 px-2 py-1 bg-white/20 border-white/30 rounded text-white focus:outline-none placeholder-white/50"
                  />
                )}
              </button>
            </div>


            <div className="flex flex-col gap-3">
              <button
                onClick={() => {
                  const limit = selectedSize === 'custom' ? customSize : selectedSize;
                  const setId = prepSession.setId;
                  const setTitle = prepSession.setTitle;
                  const isModeOverride = prepSession.isMasterMode;
                  setPrepSession(null);
                  startSession(setId, false, limit, setTitle, excludedQuestionIds, isModeOverride);
                }}
                className="w-full px-4 py-4 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-95"
              >
                Start Learning
              </button>
              <button
                onClick={() => setPrepSession(null)}
                className="w-full px-4 py-2 text-gray-400 hover:text-gray-600 text-sm font-medium transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  // ─── Render ──────────────────────────────────────────────────────────

  // 1. Learning View
  if (state.view === 'learning' && sessionState) {
    if (sessionState.isCompleted && sessionState.results.length === sessionState.questions.length) {
      return (
        <>
          <SessionSummary
            results={sessionState.results}
            newStreak={streak?.current_streak_days || 0}
            onContinue={() => {
              const id = state.setId === 'global' ? undefined : state.setId;

              if (sessionState.isMasterMode && id) {
                // track seen questions to avoid looping
                setExcludedQuestionIds(prev => [...prev, ...sessionState.questions.map(q => q.id)]);
                setPrepSession({ setId: id, setTitle: state.setTitle, isMasterMode: true });
                return;
              }

              setPrepSession({ setId: id });
            }}
            onBackToHub={() => {
              setMasterModeSetId(null);
              setState({ view: 'hub' });
            }}
          />
          {renderModals()}
        </>
      );
    }

    const currentQuestion = sessionState.questions[sessionState.currentQuestionIndex];
    const hasAnsweredCurrent = sessionState.results.length > sessionState.currentQuestionIndex;

    return (
      <>
        <QuestionCard
          key={currentQuestion.id}
          question={{
            ...sessionState.questions[sessionState.currentQuestionIndex],
            notion_database_id: sets.find(s => s.id === state.setId)?.notion_database_id
          }}
          setTitle={sets.find(s => s.id === state.setId)?.title}
          questionNumber={sessionState.currentQuestionIndex + 1}
          totalQuestions={sessionState.questions.length}
          onAnswer={handleAnswer}
          onNext={handleNext}
          onPrevious={handlePrevious}
          onSaveAndExit={handleSaveAndExit}
          canGoNext={hasAnsweredCurrent}
          isMasterMode={sessionState.isMasterMode}
        />
        {renderModals()}
      </>
    );
  }

  // ... rest of the views (createNew, hub, analytics)
  if (state.view === 'createNew') {
    if (!state.source) {
      return (
        <div className="min-h-screen bg-gray-50 p-6">
          <div className="max-w-4xl mx-auto">
            <button
              onClick={() => setState({ view: 'hub' })}
              className="mb-6 flex items-center text-gray-500 hover:text-gray-700 transition-colors"
            >
              <ArrowLeft className="w-5 h-5 mr-1" />
              Back to Hub
            </button>
            <ImportSourceSelector onSourceSelect={handleSourceSelect} />
          </div>
        </div>
      );
    }

    if (state.source === 'manual') {
      return (
        <ManualQuestionEntry
          title={state.initialImportData?.title || ""}
          description={state.initialImportData?.description || ""}
          initialQuestions={state.initialImportData?.questions}
          onSave={handleInternalSaveSet} // Manual entry saves to DB
          onCancel={() => setState({ view: 'createNew' })}
          notionDatabaseId={state.initialImportData?.notionDatabaseId}
          topics={topics}
          initialTopicId={null}
        />
      );
    }

    if (state.source === 'file') {
      return (
        <FileImporter
          title=""
          description=""
          onImport={handleQuestionsImportPreview} // File imports go to preview
          onCancel={() => setState({ view: 'createNew' })}
        />
      );
    }

    if (state.source === 'notion') {
      return (
        <NotionImporter
          title=""
          description=""
          onImport={handleQuestionsImportPreview} // Notion imports go to preview
          onCancel={() => setState({ view: 'createNew' })}
        />
      );
    }
  }

  if (state.view === 'edit') {
    return (
      <ManualQuestionEntry
        mode="edit"
        title={state.initialData.title}
        description={state.initialData.description}
        initialQuestions={state.initialData.questions}
        onSave={handleUpdateSet}
        onCancel={() => setState({ view: 'hub' })}
        topics={topics}
        initialTopicId={state.initialData.topic_id ?? null}
      />
    );
  }

  if (state.view === 'analytics') {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Learning Analytics</h1>
              <p className="text-gray-500 mt-1">Track your progress and card mastery over time</p>
            </div>
            <button
              onClick={() => setState({ view: 'hub' })}
              className="px-6 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors shadow-sm"
            >
              Back to Hub
            </button>
          </div>
          <SpacedRepetitionAnalytics />
        </div>
      </div>
    );
  }

  return (
    <>
      {loadingSession && (
        <div className="fixed inset-0 bg-white/80 backdrop-blur-sm z-50 flex flex-col items-center justify-center">
          <Loader2 className="w-12 h-12 text-blue-600 animate-spin mb-4" />
          <p className="text-gray-600 font-medium animate-pulse">Initializing Session...</p>
        </div>
      )}

      {renderModals()}
      <SpacedRepetitionHub
        onCreateNew={() => setState({ view: 'createNew' })}
        onStartLearning={(id, title) => {
          setExcludedQuestionIds([]); // Reset seen questions on manual start
          setPrepSession({ setId: id, setTitle: title });
        }}
        onEditSet={handleEditSet}
        onViewAnalytics={() => setState({ view: 'analytics' })}
        onViewSettings={() => console.log('Settings clicked')}
        masterModeSetId={masterModeSetId}
        setMasterModeSetId={setMasterModeSetId}
      />
    </>
  );
};
