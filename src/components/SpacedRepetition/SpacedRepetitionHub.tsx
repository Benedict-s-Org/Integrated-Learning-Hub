import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  BookOpen,
  BarChart3,
  Flame,
  Zap,
  Play,
  Trash2,
  RotateCcw,
  Trash,
  AlertTriangle,
  Loader2,
  RefreshCw,
  GraduationCap,
  CalendarDays,
} from 'lucide-react';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  DragOverlay,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { SetAssignmentModal } from './SetAssignmentModal';
import { StudyPlanModal } from './StudyPlanModal';
import { TopicModal } from './TopicModal';
import { QuestionSetCard } from './QuestionSetCard';
import {
  UncategorizedSection,
  TopicSection,
  TopicListSortable,
} from './TopicSection';
import { SpacedRepetitionSet, SpacedRepetitionTopic } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useSpacedRepetition } from '../../context/SpacedRepetitionContext';

interface SpacedRepetitionHubProps {
  onCreateNew: () => void;
  onStartLearning: (setId?: string | string[], setTitle?: string) => void;
  onEditSet: (setId: string) => void;
  onViewAnalytics: () => void;
  onViewSettings: () => void;
  masterModeSetId: string | null;
  setMasterModeSetId: (val: string | null) => void;
}

const collapsedStorageKey = (userId: string) => `sr-topic-collapsed:${userId}`;

function parseContainerTopicId(id: string): string | null | undefined {
  if (id === 'container:uncategorized') return null;
  if (id.startsWith('container:')) return id.slice('container:'.length);
  return undefined;
}

function findContainerForSet(
  setId: string,
  setsByTopic: Record<string, string[]>,
  uncategorizedIds: string[]
): string | null {
  if (uncategorizedIds.includes(setId)) return null;
  for (const [topicId, ids] of Object.entries(setsByTopic)) {
    if (ids.includes(setId)) return topicId;
  }
  return null;
}

export function SpacedRepetitionHub({
  onCreateNew,
  onStartLearning,
  onEditSet,
  onViewAnalytics,
  onViewSettings,
  masterModeSetId,
  setMasterModeSetId,
}: SpacedRepetitionHubProps) {
  const { user, isAdmin } = useAuth();
  const {
    sets,
    topics,
    assignedSets,
    streak,
    cardsDueToday,
    loading: contextLoading,
    deleteSet,
    restoreSet,
    permanentlyDeleteSet,
    fetchRecycleBin,
    fetchAllData,
    setAssignmentMap,
    createTopic,
    renameTopic,
    deleteTopic,
    reorderTopics,
    reorderSetsInContainer,
  } = useSpacedRepetition();

  const [recycleBin, setRecycleBin] = useState<SpacedRepetitionSet[]>([]);
  const [view, setView] = useState<'active' | 'assigned' | 'bin'>('active');
  const [confirmingSetId, setConfirmingSetId] = useState<string | null>(null);
  const [assigningSet, setAssigningSet] = useState<{ id: string; title: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showStudyPlanModal, setShowStudyPlanModal] = useState(false);
  const [topicModal, setTopicModal] = useState<
    | { mode: 'create' }
    | { mode: 'rename'; topicId: string; title: string }
    | null
  >(null);
  const [deletingTopic, setDeletingTopic] = useState<SpacedRepetitionTopic | null>(null);
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [activeDrag, setActiveDrag] = useState<{
    type: 'set' | 'topic';
    id: string;
  } | null>(null);

  // Local ordered containers for optimistic DnD (set IDs only)
  const [uncategorizedIds, setUncategorizedIds] = useState<string[]>([]);
  const [setsByTopic, setSetsByTopic] = useState<Record<string, string[]>>({});
  const [topicOrder, setTopicOrder] = useState<string[]>([]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } })
  );

  useEffect(() => {
    if (user?.id) {
      fetchAllData();
      try {
        const raw = localStorage.getItem(collapsedStorageKey(user.id));
        setCollapsedMap(raw ? JSON.parse(raw) : {});
      } catch {
        setCollapsedMap({});
      }
    }
  }, [user?.id]);

  useEffect(() => {
    const sortedTopics = [...topics].sort((a, b) => a.sort_order - b.sort_order);
    setTopicOrder(sortedTopics.map((t) => t.id));

    const byTopic: Record<string, string[]> = {};
    for (const t of sortedTopics) byTopic[t.id] = [];

    const uncat: { id: string; sort: number }[] = [];
    const sortedSets = [...sets].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    for (const s of sortedSets) {
      if (s.topic_id && byTopic[s.topic_id]) {
        byTopic[s.topic_id].push(s.id);
      } else if (s.topic_id && !byTopic[s.topic_id]) {
        // Orphan topic_id (topic deleted race) → uncategorized
        uncat.push({ id: s.id, sort: s.sort_order ?? 0 });
      } else {
        uncat.push({ id: s.id, sort: s.sort_order ?? 0 });
      }
    }
    setSetsByTopic(byTopic);
    setUncategorizedIds(uncat.sort((a, b) => a.sort - b.sort).map((x) => x.id));
  }, [sets, topics]);

  const setsById = useMemo(() => {
    const map: Record<string, SpacedRepetitionSet> = {};
    for (const s of sets) map[s.id] = s;
    return map;
  }, [sets]);

  const topicsById = useMemo(() => {
    const map: Record<string, SpacedRepetitionTopic> = {};
    for (const t of topics) map[t.id] = t;
    return map;
  }, [topics]);

  const persistCollapsed = useCallback(
    (next: Record<string, boolean>) => {
      setCollapsedMap(next);
      if (user?.id) {
        localStorage.setItem(collapsedStorageKey(user.id), JSON.stringify(next));
      }
    },
    [user?.id]
  );

  const toggleCollapsed = (topicId: string) => {
    persistCollapsed({ ...collapsedMap, [topicId]: !collapsedMap[topicId] });
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchAllData();
    if (view === 'bin') {
      const bin = await fetchRecycleBin();
      setRecycleBin(bin);
    }
    setIsRefreshing(false);
  };

  const handleDelete = async (setId: string) => {
    setConfirmingSetId(setId);
  };

  const confirmDelete = async () => {
    if (!confirmingSetId) return;
    try {
      await deleteSet(confirmingSetId);
      setConfirmingSetId(null);
    } catch (error) {
      console.error('Failed to delete set:', error);
    }
  };

  const handleRestore = async (setId: string) => {
    try {
      const success = await restoreSet(setId);
      if (success) {
        setRecycleBin(recycleBin.filter((s: SpacedRepetitionSet) => s.id !== setId));
        fetchAllData();
      }
    } catch (error) {
      console.error('Failed to restore set:', error);
    }
  };

  const handlePermanentDelete = async (setId: string) => {
    if (
      !window.confirm(
        'Are you sure you want to permanently delete this set? This action cannot be undone.'
      )
    )
      return;
    try {
      const success = await permanentlyDeleteSet(setId);
      if (success) {
        setRecycleBin(recycleBin.filter((s: SpacedRepetitionSet) => s.id !== setId));
      }
    } catch (error) {
      console.error('Failed to permanently delete set:', error);
    }
  };

  const toggleView = async (newView: 'active' | 'assigned' | 'bin') => {
    setView(newView);
    if (newView === 'bin') {
      const binData = await fetchRecycleBin();
      setRecycleBin(binData);
    }
  };

  const getDaysUntilDeletion = (deletedAt: string | undefined | null) => {
    if (!deletedAt) return 7;
    const deletedDate = new Date(deletedAt);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - deletedDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const remaining = 7 - diffDays;
    return remaining > 0 ? remaining : 0;
  };

  const resolveOverContainer = (
    overId: string,
    currentSetsByTopic: Record<string, string[]>,
    currentUncat: string[]
  ): string | null | undefined => {
    const asContainer = parseContainerTopicId(overId);
    if (asContainer !== undefined) return asContainer;

    if (overId.startsWith('topic:')) {
      return overId.slice('topic:'.length);
    }

    if (overId.startsWith('set:')) {
      const setId = overId.slice('set:'.length);
      return findContainerForSet(setId, currentSetsByTopic, currentUncat);
    }

    return undefined;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    if (id.startsWith('set:')) {
      setActiveDrag({ type: 'set', id: id.slice(4) });
    } else if (id.startsWith('topic:')) {
      setActiveDrag({ type: 'topic', id: id.slice(6) });
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    if (!activeId.startsWith('set:')) return;
    if (overId.startsWith('topic:')) return;

    const activeSetId = activeId.slice(4);
    const fromContainer = findContainerForSet(activeSetId, setsByTopic, uncategorizedIds);
    const toContainer = resolveOverContainer(overId, setsByTopic, uncategorizedIds);
    if (toContainer === undefined) return;
    if (fromContainer === toContainer) return;

    let nextUncat = [...uncategorizedIds];
    const nextByTopic: Record<string, string[]> = Object.fromEntries(
      Object.entries(setsByTopic).map(([k, v]) => [k, [...v]])
    );

    if (fromContainer === null) {
      nextUncat = nextUncat.filter((id) => id !== activeSetId);
    } else {
      nextByTopic[fromContainer] = (nextByTopic[fromContainer] || []).filter(
        (id) => id !== activeSetId
      );
    }

    const overSetId = overId.startsWith('set:') ? overId.slice(4) : null;
    if (toContainer === null) {
      if (overSetId && nextUncat.includes(overSetId)) {
        const idx = nextUncat.indexOf(overSetId);
        nextUncat.splice(idx, 0, activeSetId);
      } else {
        nextUncat.push(activeSetId);
      }
    } else {
      const list = nextByTopic[toContainer] || [];
      if (overSetId && list.includes(overSetId)) {
        const idx = list.indexOf(overSetId);
        list.splice(idx, 0, activeSetId);
      } else {
        list.push(activeSetId);
      }
      nextByTopic[toContainer] = list;
    }

    setUncategorizedIds(nextUncat);
    setSetsByTopic(nextByTopic);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDrag(null);
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    // Topic reorder
    if (activeId.startsWith('topic:')) {
      const activeTopicId = activeId.slice(6);
      let overTopicId: string | null = null;
      if (overId.startsWith('topic:')) overTopicId = overId.slice(6);
      else if (overId.startsWith('container:') && overId !== 'container:uncategorized') {
        overTopicId = overId.slice('container:'.length);
      } else if (overId.startsWith('set:')) {
        const setId = overId.slice(4);
        overTopicId = findContainerForSet(setId, setsByTopic, uncategorizedIds);
      }
      if (!overTopicId || activeTopicId === overTopicId) return;

      const oldIndex = topicOrder.indexOf(activeTopicId);
      const newIndex = topicOrder.indexOf(overTopicId);
      if (oldIndex < 0 || newIndex < 0) return;

      const nextOrder = arrayMove(topicOrder, oldIndex, newIndex);
      setTopicOrder(nextOrder);
      await reorderTopics(nextOrder);
      return;
    }

    // Set reorder / move
    if (!activeId.startsWith('set:')) return;
    const activeSetId = activeId.slice(4);

    const container = findContainerForSet(activeSetId, setsByTopic, uncategorizedIds);
    const overContainer = resolveOverContainer(overId, setsByTopic, uncategorizedIds);
    const targetContainer = overContainer === undefined ? container : overContainer;

    let nextUncat = [...uncategorizedIds];
    const nextByTopic: Record<string, string[]> = Object.fromEntries(
      Object.entries(setsByTopic).map(([k, v]) => [k, [...v]])
    );

    // Ensure active is in target list first (handleDragOver may have moved it)
    const sourceList =
      container === null ? nextUncat : nextByTopic[container || ''] || [];
    if (container !== targetContainer) {
      if (container === null) {
        nextUncat = nextUncat.filter((id) => id !== activeSetId);
      } else if (container) {
        nextByTopic[container] = (nextByTopic[container] || []).filter(
          (id) => id !== activeSetId
        );
      }
      const dest =
        targetContainer === null
          ? nextUncat
          : nextByTopic[targetContainer] || (nextByTopic[targetContainer] = []);
      if (!dest.includes(activeSetId)) dest.push(activeSetId);
      if (targetContainer === null) nextUncat = dest;
    }

    const list =
      targetContainer === null
        ? [...nextUncat]
        : [...(nextByTopic[targetContainer] || [])];

    const oldIndex = list.indexOf(activeSetId);
    let newIndex = oldIndex;
    if (overId.startsWith('set:')) {
      const overSetId = overId.slice(4);
      newIndex = list.indexOf(overSetId);
    } else {
      newIndex = list.length - 1;
    }

    if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex) {
      const reordered = arrayMove(list, oldIndex, newIndex);
      if (targetContainer === null) {
        nextUncat = reordered;
      } else {
        nextByTopic[targetContainer] = reordered;
      }
    } else if (targetContainer === null) {
      nextUncat = list;
    } else {
      nextByTopic[targetContainer] = list;
    }

    setUncategorizedIds(nextUncat);
    setSetsByTopic(nextByTopic);

    // Persist all touched containers (source + target)
    const containersToPersist = new Set<string | null>([container, targetContainer]);
    for (const c of containersToPersist) {
      const ordered = c === null ? nextUncat : nextByTopic[c] || [];
      await reorderSetsInContainer(c, ordered);
    }

    // Silence unused
    void sourceList;
  };

  if (contextLoading && sets.length === 0) {
    return (
      <div className="min-h-full flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          <p className="text-gray-500 font-medium">Loading Learning Hub...</p>
        </div>
      </div>
    );
  }

  const activeSetForOverlay =
    activeDrag?.type === 'set' ? setsById[activeDrag.id] : null;

  const gridCardProps = {
    isAdmin,
    setAssignmentMap,
    masterModeSetId,
    setMasterModeSetId,
    onPractice: (setId: string, title: string) => onStartLearning(setId, title),
    onAssign: (setId: string, title: string) => setAssigningSet({ id: setId, title }),
    onEdit: (setId: string) => onEditSet(setId),
    onDelete: (setId: string) => handleDelete(setId),
  };

  return (
    <div className="min-h-full bg-gradient-to-b from-blue-50 to-white p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6 md:mb-8">
          <h1 className="text-2xl md:text-4xl font-bold text-gray-900 mb-2">
            Spaced Repetition Learning
          </h1>
          <p className="text-sm md:text-base text-gray-600">
            Master material using scientifically-proven spacing intervals
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-lg shadow p-6 relative overflow-hidden">
            <div className="flex items-center justify-between relative z-10">
              <div>
                <p className="text-sm text-gray-600 mb-1">Cards Due Today</p>
                <p className="text-3xl font-bold text-blue-600">{cardsDueToday}</p>
              </div>
              <div className="p-3 bg-blue-50 rounded-xl">
                <Play className="w-6 h-6 text-blue-600" />
              </div>
            </div>
            <div className="absolute top-0 right-0 -mr-4 -mt-4 w-24 h-24 bg-blue-50/50 rounded-full blur-2xl" />
          </div>

          <div className="bg-white rounded-lg shadow p-6 relative overflow-hidden">
            <div className="flex items-center justify-between relative z-10">
              <div>
                <p className="text-sm text-gray-600 mb-1">Current Streak</p>
                <p className="text-3xl font-bold text-orange-600">
                  {streak?.current_streak_days || 0} 🔥
                </p>
              </div>
              <div className="p-3 bg-orange-50 rounded-xl">
                <Flame className="w-6 h-6 text-orange-600" />
              </div>
            </div>
            <div className="absolute top-0 right-0 -mr-4 -mt-4 w-24 h-24 bg-orange-50/50 rounded-full blur-2xl" />
          </div>

          <div className="bg-white rounded-lg shadow p-6 relative overflow-hidden">
            <div className="flex items-center justify-between relative z-10">
              <div>
                <p className="text-sm text-gray-600 mb-1">Cards Mastered</p>
                <p className="text-3xl font-bold text-green-600">
                  {streak?.total_cards_mastered || 0}
                </p>
              </div>
              <div className="p-3 bg-green-50 rounded-xl">
                <Zap className="w-6 h-6 text-green-600" />
              </div>
            </div>
            <div className="absolute top-0 right-0 -mr-4 -mt-4 w-24 h-24 bg-green-50/50 rounded-full blur-2xl" />
          </div>

          <div className="bg-white rounded-lg shadow p-6 relative overflow-hidden">
            <div className="flex items-center justify-between relative z-10">
              <div>
                <p className="text-sm text-gray-600 mb-1">Question Sets</p>
                <p className="text-3xl font-bold text-purple-600">{sets.length}</p>
              </div>
              <div className="p-3 bg-purple-50 rounded-xl">
                <BookOpen className="w-6 h-6 text-purple-600" />
              </div>
            </div>
            <div className="absolute top-0 right-0 -mr-4 -mt-4 w-24 h-24 bg-purple-50/50 rounded-full blur-2xl" />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 mb-8">
          <button
            onClick={onCreateNew}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors w-full sm:w-auto"
          >
            <Plus className="w-5 h-5" />
            Create New Set
          </button>

          <button
            onClick={onViewAnalytics}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors w-full sm:w-auto"
          >
            <BarChart3 className="w-5 h-5" />
            Analytics
          </button>

          <button
            onClick={() => setShowStudyPlanModal(true)}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors w-full sm:w-auto"
          >
            <CalendarDays className="w-5 h-5 text-indigo-600" />
            Study Plan
          </button>

          <button
            onClick={onViewSettings}
            className="flex items-center justify-center px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors w-full sm:w-auto"
          >
            Settings
          </button>

          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className={`flex items-center justify-center px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors w-full sm:w-auto ${
              isRefreshing ? 'opacity-50' : ''
            }`}
          >
            <RefreshCw className={`w-5 h-5 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {cardsDueToday > 0 && (
          <div className="mb-8 p-6 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg">
            <h3 className="font-bold text-gray-900 mb-2 font-display">Time to Review!</h3>
            <p className="text-gray-700 mb-4">
              You have {cardsDueToday} card{cardsDueToday !== 1 ? 's' : ''} ready for review
              today.
            </p>
            <button
              onClick={() => onStartLearning()}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
            >
              Start Review Session
            </button>
          </div>
        )}

        <div className="flex border-b border-gray-200 mb-6">
          <button
            onClick={() => toggleView('active')}
            className={`px-4 py-2 font-medium text-sm transition-colors border-b-2 ${
              view === 'active'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            My Sets
          </button>
          <button
            onClick={() => toggleView('assigned')}
            className={`px-4 py-2 font-medium text-sm transition-colors border-b-2 ${
              view === 'assigned'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <div className="flex items-center gap-2">
              Assigned to Me
              {assignedSets.length > 0 && (
                <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded-full">
                  {assignedSets.length}
                </span>
              )}
            </div>
          </button>
          <button
            onClick={() => toggleView('bin')}
            className={`px-4 py-2 font-medium text-sm transition-colors border-b-2 ${
              view === 'bin'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Recycle Bin
          </button>
        </div>

        <div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
            <h2 className="text-2xl font-bold text-gray-900">
              {view === 'active'
                ? 'Your Question Sets'
                : view === 'assigned'
                  ? 'Assigned to You'
                  : 'Recycle Bin'}
            </h2>
            {view === 'active' && (
              <button
                type="button"
                data-ui="BTN-SR-CREATE-TOPIC"
                onClick={() => setTopicModal({ mode: 'create' })}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-white border border-blue-600 text-blue-600 rounded-lg font-semibold hover:bg-blue-50 transition-colors w-full sm:w-auto"
              >
                <Plus className="w-4 h-4" />
                Create Topic
              </button>
            )}
          </div>

          {view === 'active' ? (
            sets.length === 0 && topics.length === 0 ? (
              <div className="bg-white rounded-lg shadow p-12 text-center">
                <BookOpen className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                <p className="text-gray-600 mb-4">No question sets yet.</p>
                <button
                  onClick={onCreateNew}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
                >
                  Create Your First Set
                </button>
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCorners}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDragEnd={handleDragEnd}
              >
                <UncategorizedSection
                  sets={uncategorizedIds.map((id) => setsById[id]).filter(Boolean)}
                  {...gridCardProps}
                />

                <TopicListSortable
                  topics={topicOrder.map((id) => topicsById[id]).filter(Boolean)}
                >
                  {topicOrder.map((topicId) => {
                    const topic = topicsById[topicId];
                    if (!topic) return null;
                    const topicSets = (setsByTopic[topicId] || [])
                      .map((id) => setsById[id])
                      .filter(Boolean)
                      .map((s) => ({ ...s, topic_id: topicId }));
                    return (
                      <TopicSection
                        key={topic.id}
                        topic={topic}
                        sets={topicSets}
                        collapsed={!!collapsedMap[topic.id]}
                        onToggleCollapsed={() => toggleCollapsed(topic.id)}
                        onRenameTopic={() =>
                          setTopicModal({
                            mode: 'rename',
                            topicId: topic.id,
                            title: topic.title,
                          })
                        }
                        onDeleteTopic={() => setDeletingTopic(topic)}
                        {...gridCardProps}
                      />
                    );
                  })}
                </TopicListSortable>

                <DragOverlay>
                  {activeSetForOverlay ? (
                    <div className="opacity-90 scale-[1.02]">
                      <QuestionSetCard
                        set={activeSetForOverlay}
                        isAdmin={isAdmin}
                        assignmentInfo={setAssignmentMap[activeSetForOverlay.id]}
                        masterModeSetId={masterModeSetId}
                        setMasterModeSetId={setMasterModeSetId}
                        onPractice={() => {}}
                        onEdit={() => {}}
                        onDelete={() => {}}
                        isDragging
                      />
                    </div>
                  ) : activeDrag?.type === 'topic' && topicsById[activeDrag.id] ? (
                    <div className="bg-white border border-gray-200 rounded-lg px-4 py-3 shadow-lg font-bold text-gray-900">
                      {topicsById[activeDrag.id].title}
                    </div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            )
          ) : view === 'assigned' ? (
            assignedSets.length === 0 ? (
              <div className="bg-white rounded-lg shadow p-12 text-center border-2 border-dashed border-gray-100">
                <GraduationCap className="w-12 h-12 mx-auto text-gray-300 mb-4" />
                <p className="text-gray-500">No question sets assigned to you yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {assignedSets.map((set: SpacedRepetitionSet) => (
                  <div
                    key={set.id}
                    className="bg-white rounded-lg shadow hover:shadow-lg transition-shadow p-6 flex flex-col border-l-4 border-indigo-500"
                  >
                    <div className="flex-1">
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="font-bold text-gray-900 line-clamp-2">{set.title}</h3>
                        <span className="bg-indigo-50 text-indigo-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-indigo-100 uppercase tracking-tighter">
                          Assigned
                        </span>
                      </div>
                      {set.description && (
                        <p className="text-sm text-gray-600 mb-3 line-clamp-2">
                          {set.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between text-sm text-gray-500 mb-4">
                        <span>{set.total_questions} questions</span>
                        <span className="px-2 py-1 bg-indigo-50 text-indigo-700 rounded text-xs font-semibold">
                          {set.difficulty}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => onStartLearning(set.id, set.title)}
                      className="w-full px-3 py-2 bg-indigo-600 text-white rounded font-semibold hover:bg-indigo-700 transition-colors text-sm flex items-center justify-center gap-2"
                    >
                      <Play className="w-4 h-4" />
                      Practice Assigned Set
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : recycleBin.length === 0 ? (
            <div className="bg-white rounded-lg shadow p-12 text-center text-gray-500">
              <Trash2 className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>Recycle bin is empty.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {recycleBin.map((set: SpacedRepetitionSet) => (
                <div
                  key={set.id}
                  className="bg-white rounded-lg shadow p-6 opacity-75 grayscale-[0.5]"
                >
                  <h3 className="font-bold text-gray-900 mb-2 line-clamp-2">{set.title}</h3>
                  <div className="text-xs text-orange-600 font-medium mb-4 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    Expires in {getDaysUntilDeletion(set.deleted_at)} days
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleRestore(set.id)}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-green-600 text-white rounded font-semibold hover:bg-green-700 transition-colors text-sm"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Restore
                    </button>
                    <button
                      onClick={() => handlePermanentDelete(set.id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded transition-colors"
                      title="Delete Permanently"
                    >
                      <Trash className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {confirmingSetId && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6 text-red-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Delete this set?</h3>
            <p className="text-gray-600 mb-6">
              This set will be moved to the Recycle Bin for 7 days before being permanently
              deleted.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmingSetId(null)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingTopic && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-gray-900 mb-2">Delete this topic?</h3>
            <p className="text-gray-600 mb-6">
              Question sets in &ldquo;{deletingTopic.title}&rdquo; will move to Uncategorized.
              Sets themselves will not be deleted.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeletingTopic(null)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await deleteTopic(deletingTopic.id);
                  setDeletingTopic(null);
                }}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700"
              >
                Delete Topic
              </button>
            </div>
          </div>
        </div>
      )}

      {assigningSet && (
        <SetAssignmentModal
          setId={assigningSet.id}
          setTitle={assigningSet.title}
          onClose={() => setAssigningSet(null)}
        />
      )}

      {showStudyPlanModal && (
        <StudyPlanModal
          onClose={() => setShowStudyPlanModal(false)}
          onStartStudyPlan={(setIds) => {
            onStartLearning(setIds, 'Study Plan Practice');
          }}
        />
      )}

      {topicModal && (
        <TopicModal
          mode={topicModal.mode}
          initialTitle={topicModal.mode === 'rename' ? topicModal.title : ''}
          onClose={() => setTopicModal(null)}
          onSubmit={async (title) => {
            if (topicModal.mode === 'create') {
              const id = await createTopic(title);
              if (!id) throw new Error('create failed');
            } else {
              const ok = await renameTopic(topicModal.topicId, title);
              if (!ok) throw new Error('rename failed');
            }
          }}
        />
      )}
    </div>
  );
}
