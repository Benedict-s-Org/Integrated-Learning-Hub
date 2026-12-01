import React, { useState, useEffect } from 'react';
import { CheckCircle, Clock, AlertCircle } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { PracticeModeButtons } from '../PracticeModeButtons';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { AssignedMemorizationContent, PracticeMode } from '../../types';
import { processText } from '../../utils/textProcessor';
import { parsePracticeModes } from '../../utils/practiceModes';

interface AssignedMemorizationsProps {
  onLoadContent: (content: any) => void;
}


const AssignedMemorizations: React.FC<AssignedMemorizationsProps> = ({ onLoadContent }) => {
  const { user, isUserView } = useAuth();
  const [assignments, setAssignments] = useState<AssignedMemorizationContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canFetchStudentAssignments =
    !!user?.id && !(isUserView && user.role === 'admin');

  useEffect(() => {
    if (canFetchStudentAssignments) {
      loadAssignments();
    }
  }, [user?.id, canFetchStudentAssignments]);

  const loadAssignments = async () => {
    if (!user?.id || !canFetchStudentAssignments) return;

    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await (supabase.rpc as any)('get_student_assignments_unified', {
        target_user_id: user.id,
      });

      if (fetchError) throw fetchError;

      const formattedAssignments = (data || [])
        .filter((a: any) => a.assignment_type === 'memorization')
        .map((a: any) => ({
          id: a.assignment_id,
          content_id: a.content_data?.content_id,
          title: a.title,
          original_text: a.content_data?.original_text || '',
          selected_word_indices: Array.isArray(a.content_data?.selected_word_indices)
            ? a.content_data.selected_word_indices
            : JSON.parse(a.content_data?.selected_word_indices || '[]'),
          assigned_at: a.assigned_at,
          due_date: a.due_date,
          completed: a.completed,
          completed_at: a.completed_at,
          assigned_by_username: a.assigned_by_username,
          practice_mode: a.content_data?.practice_mode || 'memorization',
        }));

      setAssignments(formattedAssignments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load assignments');
    } finally {
      setLoading(false);
    }
  };

  const handlePractice = (assignment: AssignedMemorizationContent, practiceMode: PracticeMode) => {
    const modes = parsePracticeModes(assignment.practice_mode);
    const selectedMode = modes.includes(practiceMode) ? practiceMode : modes[0];
    const words = processText(assignment.original_text);
    const wordsWithSelection = words.map((word) => ({
      ...word,
      isMemorized: assignment.selected_word_indices.includes(word.index),
    }));

    const memorizationState = {
      id: assignment.content_id,
      originalText: assignment.original_text,
      words: wordsWithSelection,
      selectedWordIndices: assignment.selected_word_indices,
      hiddenWords: new Set(assignment.selected_word_indices),
      title: assignment.title,
      assignmentId: assignment.id,
      practiceMode: selectedMode,
    };

    onLoadContent(memorizationState);
  };


  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const isOverdue = (dueDateString?: string) => {
    if (!dueDateString) return false;
    return new Date(dueDateString) < new Date();
  };

  const getDaysUntilDue = (dueDateString?: string) => {
    if (!dueDateString) return null;
    const dueDate = new Date(dueDateString);
    const today = new Date();
    const diffTime = dueDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  if (loading) {
    return (
      <div className="pt-20 min-h-screen bg-gray-50 pr-8">
        <div className="max-w-4xl mx-auto px-4 py-8">
          <div className="text-center text-gray-600">Loading assignments...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="pt-20 min-h-screen bg-gray-50 pr-8">
        <div className="max-w-4xl mx-auto px-4 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
        </div>
      </div>
    );
  }

  const pendingAssignments = assignments.filter((a) => !a.completed);
  const completedAssignments = assignments.filter((a) => a.completed);

  return (
    <div className="pt-20 min-h-screen bg-background pr-8">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Card className="p-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-6">My Assignments</h1>

          {assignments.length === 0 ? (
            <div className="text-center text-gray-500 py-12">
              <p className="text-xl">No assignments yet.</p>
              <p className="text-lg mt-2">Your teacher will assign memorization exercises here.</p>
            </div>
          ) : (
            <>
              {pendingAssignments.length > 0 && (
                <div className="mb-8">
                  <h2 className="text-xl font-semibold text-gray-800 mb-4">
                    Pending ({pendingAssignments.length})
                  </h2>
                  <div className="space-y-4">
                    {pendingAssignments.map((assignment) => {
                      const daysUntilDue = getDaysUntilDue(assignment.due_date);
                      const overdue = isOverdue(assignment.due_date);

                      return (
                        <div
                          key={assignment.id}
                          className={`border rounded-lg p-6 hover:shadow-md transition-shadow ${overdue ? 'border-red-300 bg-red-50' : 'border-gray-200'
                            }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <h3 className="text-lg font-semibold text-gray-800 mb-2">{assignment.title}</h3>
                              <p className="text-gray-600 text-sm mb-3 line-clamp-2">{assignment.original_text}</p>
                              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                                <span className="flex items-center space-x-1">
                                  <Clock size={14} />
                                  <span>Assigned {formatDate(assignment.assigned_at)}</span>
                                </span>
                                {assignment.due_date && (
                                  <Badge
                                    variant={overdue ? 'destructive' : daysUntilDue && daysUntilDue <= 3 ? 'warning' : 'secondary'}
                                    className="flex items-center gap-1"
                                  >
                                    {overdue ? <AlertCircle size={12} /> : <Clock size={12} />}
                                    <span>
                                      {overdue
                                        ? 'Overdue'
                                        : daysUntilDue === 0
                                          ? 'Due today'
                                          : daysUntilDue === 1
                                            ? 'Due tomorrow'
                                            : `Due ${formatDate(assignment.due_date)}`}
                                    </span>
                                  </Badge>
                                )}
                                <span>By {assignment.assigned_by_username}</span>
                                <span>{assignment.selected_word_indices.length} words</span>
                              </div>
                              <div className="mt-4">
                                <PracticeModeButtons
                                  modes={parsePracticeModes(assignment.practice_mode)}
                                  onSelect={(mode) => handlePractice(assignment, mode)}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {completedAssignments.length > 0 && (
                <div>
                  <h2 className="text-xl font-semibold text-gray-800 mb-4">
                    Completed ({completedAssignments.length})
                  </h2>
                  <div className="space-y-4">
                    {completedAssignments.map((assignment) => (
                      <div
                        key={assignment.id}
                        className="border border-gray-200 rounded-lg p-6 bg-green-50 hover:shadow-md transition-shadow"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-2 mb-2">
                              <CheckCircle size={20} className="text-green-600" />
                              <h3 className="text-lg font-semibold text-gray-800">{assignment.title}</h3>
                            </div>
                            <p className="text-gray-600 text-sm mb-3 line-clamp-2">{assignment.original_text}</p>
                            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500">
                              <span>Completed {formatDate(assignment.completed_at!)}</span>
                              <span>By {assignment.assigned_by_username}</span>
                              <span>{assignment.selected_word_indices.length} words</span>
                            </div>
                            <div className="mt-4">
                              <PracticeModeButtons
                                modes={parsePracticeModes(assignment.practice_mode)}
                                onSelect={(mode) => handlePractice(assignment, mode)}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
};

export default AssignedMemorizations;
