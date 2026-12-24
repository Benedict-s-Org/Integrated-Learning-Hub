import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import {
  ClipboardList,
  CheckCircle2,
  Clock,
  AlertCircle,
  BookOpen,
  Mic,
  FileText,
  Calendar,
  Filter,
  Zap,
  Layers,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { processText } from '../../utils/textProcessor';
import type { PracticeMode } from '../../types';
import MemorizationModeButtons, {
  modesFromPracticeMode,
} from '../MemorizationModeButtons/MemorizationModeButtons';
import {
  formatReadingPracticeModeLabel,
  resolveReadingPracticeMode,
} from '../../lib/reading/practiceMode';


interface UnifiedAssignment {
  assignment_id: string;
  assignment_type:
    | 'memorization'
    | 'spelling'
    | 'proofreading'
    | 'spaced_repetition'
    | 'reading'
    | 'learning_system';
  title: string;
  assigned_at: string;
  assigned_by_username: string;
  due_date: string | null;
  completed: boolean;
  completed_at: string | null;
  is_overdue: boolean;
  content_data: any;
  assignment_level?: number;
}

type FilterType =
  | 'all'
  | 'memorization'
  | 'spelling'
  | 'proofreading'
  | 'spaced_repetition'
  | 'reading'
  | 'learning_system';
type FilterStatus = 'all' | 'completed' | 'in_progress' | 'overdue';

interface UnifiedAssignmentsProps {
  onLoadMemorization: (state: any) => void;
  onLoadSpelling: (practice: any) => void;
  onLoadProofreading: (assignment: any) => void;
  onLoadSpacedRepetition: (assignment: any) => void;
  onLoadLearningSystem: (assignment: any) => void;
  onLoadReading: (assignment: any) => void;
}

export const UnifiedAssignments: React.FC<UnifiedAssignmentsProps> = ({
  onLoadMemorization,
  onLoadSpelling,
  onLoadProofreading,
  onLoadSpacedRepetition,
  onLoadLearningSystem,
  onLoadReading,
}) => {
  const { user, isUserView } = useAuth();
  const [assignments, setAssignments] = useState<UnifiedAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');

  /** Student-facing level badge: memorization uses the student's set level; skip fake defaults. */
  const getDisplayLevel = (assignment: UnifiedAssignment): number | null => {
    if (assignment.assignment_type === 'memorization') {
      return user?.memorization_level ?? null;
    }
    if (assignment.assignment_type === 'learning_system' || assignment.assignment_type === 'spaced_repetition') {
      return null;
    }
    if (assignment.assignment_type === 'spelling') {
      return assignment.assignment_level ?? user?.spelling_level ?? null;
    }
    if (assignment.assignment_type === 'proofreading') {
      return assignment.assignment_level ?? user?.proofreading_level ?? null;
    }
    return assignment.assignment_level ?? null;
  };

  // Skip fetch while Switch-to-User is on but spoofed student id is not ready yet
  const canFetchStudentAssignments =
    !!user?.id && !(isUserView && user.role === 'admin');

  useEffect(() => {
    if (canFetchStudentAssignments) {
      fetchAssignments();
    }
  }, [user?.id, canFetchStudentAssignments]);

  const fetchAssignments = async () => {
    if (!user?.id || !canFetchStudentAssignments) return;

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await (supabase.rpc as any)('get_student_assignments_unified', {
        target_user_id: user.id,
      });

      if (fetchError) throw fetchError;

      setAssignments(data || []);
    } catch (err) {
      console.error('Error fetching assignments:', err);
      setError('Failed to load assignments');
    } finally {
      setLoading(false);
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'memorization':
        return <BookOpen size={20} className="text-purple-600" />;
      case 'spelling':
        return <Mic size={20} className="text-blue-600" />;
      case 'proofreading':
        return <FileText size={20} className="text-green-600" />;
      case 'spaced_repetition':
        return <Zap size={20} className="text-amber-500" />;
      case 'learning_system':
        return <Layers size={20} className="text-teal-600" />;
      case 'reading':
        return <BookOpen size={20} className="text-indigo-600" />;
      default:
        return <ClipboardList size={20} />;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'memorization':
        return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'spelling':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'proofreading':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'spaced_repetition':
        return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'learning_system':
        return 'bg-teal-100 text-teal-700 border-teal-200';
      case 'reading':
        return 'bg-indigo-100 text-indigo-700 border-indigo-200';
      default:
        return 'secondary';
    }
  };

  const getStatusInfo = (assignment: UnifiedAssignment) => {
    // SRS is ongoing rounds — never Completed / Overdue homework status
    if (assignment.assignment_type === 'spaced_repetition') {
      return {
        icon: <Zap size={18} />,
        text: 'Ongoing',
        variant: 'secondary' as const,
      };
    }

    if (assignment.completed) {
      return {
        icon: <CheckCircle2 size={18} />,
        text: 'Completed',
        variant: 'success' as const,
      };
    }

    if (assignment.is_overdue) {
      return {
        icon: <AlertCircle size={18} />,
        text: 'Overdue',
        variant: 'destructive' as const,
      };
    }

    return {
      icon: <Clock size={18} />,
      text: 'In Progress',
      variant: 'secondary' as const,
    };
  };

  const getDaysUntilDue = (dueDate: string | null) => {
    if (!dueDate) return null;
    const now = new Date();
    const due = new Date(dueDate);
    const diffTime = due.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const handleMemorizationMode = (assignment: UnifiedAssignment, practiceMode: PracticeMode) => {
    const originalText = assignment.content_data?.original_text || '';
    const selectedIndices: number[] = Array.isArray(assignment.content_data?.selected_word_indices)
      ? assignment.content_data.selected_word_indices
      : JSON.parse(assignment.content_data?.selected_word_indices || '[]');

    const processedWords = processText(originalText);
    const wordsWithSelection = processedWords.map((w) => ({
      ...w,
      isMemorized: selectedIndices.includes(w.index),
    }));

    onLoadMemorization({
      id: assignment.content_data?.content_id,
      originalText,
      selectedWordIndices: selectedIndices,
      words: wordsWithSelection,
      title: assignment.title,
      assignmentId: assignment.assignment_id,
      practiceMode,
    });
  };

  const handleAssignmentClick = (assignment: UnifiedAssignment) => {
    if (assignment.assignment_type === 'memorization') {
      const modes = modesFromPracticeMode(assignment.content_data?.practice_mode);
      // Multi-mode rows require an explicit Classic / Game / Dictation click.
      if (modes.length === 1) {
        handleMemorizationMode(assignment, modes[0]);
      }
      return;
    } else if (assignment.assignment_type === 'spelling') {
      const spellingPractice = {
        id: assignment.content_data.practice_id,
        practiceId: assignment.content_data.practice_id,
        assignmentId: assignment.assignment_id,
        title: assignment.title,
        words: assignment.content_data.words,
        level: assignment.assignment_level,
        wordAudio: Array.isArray(assignment.content_data.word_audio)
          ? assignment.content_data.word_audio
          : undefined,
      };
      onLoadSpelling(spellingPractice);
    } else if (assignment.assignment_type === 'proofreading') {
      const proofreadingAssignment = {
        id: assignment.assignment_id,
        practice_id: assignment.content_data.practice_id,
        title: assignment.title,
        sentences: assignment.content_data.sentences,
        answers: assignment.content_data.answers,
      };
      onLoadProofreading(proofreadingAssignment);
    } else if (assignment.assignment_type === 'spaced_repetition') {
      onLoadSpacedRepetition(assignment);
    } else if (assignment.assignment_type === 'learning_system') {
      onLoadLearningSystem(assignment);
    } else if (assignment.assignment_type === 'reading') {
      onLoadReading(assignment);
    }
  };

  const filteredAssignments = assignments.filter((assignment) => {
    if (filterType !== 'all' && assignment.assignment_type !== filterType) {
      return false;
    }

    if (filterStatus === 'completed') {
      if (assignment.assignment_type === 'spaced_repetition' || !assignment.completed) {
        return false;
      }
    }

    if (filterStatus === 'in_progress') {
      if (assignment.assignment_type === 'spaced_repetition') {
        return true;
      }
      if (assignment.completed || assignment.is_overdue) {
        return false;
      }
    }

    if (filterStatus === 'overdue') {
      if (assignment.assignment_type === 'spaced_repetition' || !assignment.is_overdue) {
        return false;
      }
    }

    return true;
  });

  const stats = {
    total: assignments.length,
    completed: assignments.filter((a) => a.assignment_type !== 'spaced_repetition' && a.completed).length,
    inProgress: assignments.filter(
      (a) =>
        a.assignment_type === 'spaced_repetition' ||
        (!a.completed && !a.is_overdue)
    ).length,
    overdue: assignments.filter((a) => a.assignment_type !== 'spaced_repetition' && a.is_overdue).length,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-gray-600">Loading assignments...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-8" data-ui="PAGE-ASSIGNMENTS">
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-800 mb-2">My Assignments</h1>
          <p className="text-slate-600">View and manage all your assignments in one place</p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card className="p-4 border-l-4 border-blue-600">
            <p className="text-sm font-semibold text-muted-foreground mb-1">Total</p>
            <p className="text-2xl font-bold text-foreground">{stats.total}</p>
          </Card>
          <Card className="p-4 border-l-4 border-green-600">
            <p className="text-sm font-semibold text-muted-foreground mb-1">Completed</p>
            <p className="text-2xl font-bold text-green-600">{stats.completed}</p>
          </Card>
          <Card className="p-4 border-l-4 border-yellow-600">
            <p className="text-sm font-semibold text-muted-foreground mb-1">In Progress</p>
            <p className="text-2xl font-bold text-yellow-600">{stats.inProgress}</p>
          </Card>
          <Card className="p-4 border-l-4 border-red-600">
            <p className="text-sm font-semibold text-muted-foreground mb-1">Overdue</p>
            <p className="text-2xl font-bold text-red-600">{stats.overdue}</p>
          </Card>
        </div>

        <Card className="overflow-hidden mb-8">
          <div className="p-6 border-b border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-3 sm:space-y-0">
              <div className="flex items-center space-x-2">
                <Filter size={20} className="text-slate-400" />
                <span className="font-semibold text-slate-700">Filter Assignments</span>
              </div>
              <div className="flex flex-wrap gap-3">
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as FilterType)}
                  className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none bg-white"
                >
                  <option value="all">All Types</option>
                  <option value="memorization">Memorization</option>
                  <option value="spelling">Spelling</option>
                  <option value="proofreading">Proofreading</option>
                  <option value="spaced_repetition">Spaced Repetition</option>
                  <option value="learning_system">Learning System</option>
                  <option value="reading">Reading</option>
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as FilterStatus)}
                  className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none bg-white"
                >
                  <option value="all">All Status</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
            </div>
          </div>

          {filteredAssignments.length === 0 ? (
            <div className="p-12 text-center">
              <ClipboardList className="mx-auto text-slate-300 mb-4" size={64} />
              <p className="text-slate-500 text-lg">No assignments found</p>
              <p className="text-slate-400 text-sm mt-2">
                {filterType !== 'all' || filterStatus !== 'all'
                  ? 'Try adjusting your filters'
                  : 'You have no assignments yet'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredAssignments.map((assignment) => {
                const statusInfo = getStatusInfo(assignment);
                const daysUntilDue = getDaysUntilDue(assignment.due_date);
                const displayLevel = getDisplayLevel(assignment);

                return (
                  <div
                    key={assignment.assignment_id}
                    onClick={() => handleAssignmentClick(assignment)}
                    data-ui="CARD-ASSIGNMENT"
                    className="p-6 hover:bg-slate-50 transition cursor-pointer"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center space-x-3 mb-2">
                          <div className={`p-2 rounded-lg border ${getTypeColor(assignment.assignment_type)}`}>
                            {getTypeIcon(assignment.assignment_type)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-lg font-semibold text-slate-800">{assignment.title}</h3>
                              {displayLevel != null && (
                                <Badge
                                  className={`text-[10px] font-black px-1.5 py-0 ${displayLevel === 1
                                    ? "bg-blue-100 text-blue-600 border-blue-200"
                                    : "bg-purple-100 text-purple-600 border-purple-200"
                                    }`}
                                >
                                  LV {displayLevel}
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-slate-500 capitalize">
                              {assignment.assignment_type === 'reading'
                                ? formatReadingPracticeModeLabel(resolveReadingPracticeMode(assignment.content_data))
                                : assignment.assignment_type}
                            </p>
                          </div>
                        </div>

                        <div className="ml-14 space-y-2">
                          {assignment.assigned_by_username && (
                            <p className="text-sm text-slate-600">
                              Assigned by <span className="font-medium">{assignment.assigned_by_username}</span>
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
                            <div className="flex items-center space-x-1">
                              <Calendar size={14} />
                              <span>Assigned: {formatDate(assignment.assigned_at)}</span>
                            </div>

                            {assignment.assignment_type === 'spaced_repetition' && (
                              <p className="text-sm text-amber-700">Ongoing practice — open any time for a review round</p>
                            )}

                            {assignment.assignment_type !== 'spaced_repetition' && assignment.due_date && (
                              <div className="flex items-center space-x-1">
                                <Calendar size={14} />
                                <span>Due: {formatDate(assignment.due_date)}</span>
                                {daysUntilDue !== null && !assignment.completed && (
                                  <Badge
                                    variant={daysUntilDue < 0 ? 'destructive' : daysUntilDue <= 3 ? 'warning' : 'secondary'}
                                    className="ml-2"
                                  >
                                    {daysUntilDue < 0
                                      ? `${Math.abs(daysUntilDue)}d overdue`
                                      : daysUntilDue === 0
                                        ? 'Due today'
                                        : `${daysUntilDue}d left`}
                                  </Badge>
                                )}
                              </div>
                            )}

                            {assignment.completed_at && (
                              <div className="flex items-center space-x-1 text-green-600">
                                <CheckCircle2 size={14} />
                                <span>Completed: {formatDate(assignment.completed_at)}</span>
                              </div>
                            )}
                          </div>

                          {assignment.assignment_type === 'memorization' && (
                            <MemorizationModeButtons
                              practiceMode={assignment.content_data?.practice_mode}
                              onSelect={(mode) => handleMemorizationMode(assignment, mode)}
                            />
                          )}
                        </div>
                      </div>

                      <Badge variant={statusInfo.variant} className="flex items-center space-x-2 px-4 py-2 text-sm">
                        {statusInfo.icon}
                        <span className="font-medium ml-2">{statusInfo.text}</span>
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

export default UnifiedAssignments;
