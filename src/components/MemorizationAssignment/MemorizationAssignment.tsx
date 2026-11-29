import React, { useEffect, useMemo, useState } from 'react';
import { X, UserPlus, Calendar, CheckCircle, Search, Filter, Users } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { isArchivedClassName } from '../../utils/archiveClassExporter';
import { formatClassesLabel, getUserClasses, userBelongsToClass } from '@/lib/users/classMembership';

interface User {
  id: string;
  username: string;
  display_name?: string;
  classes?: string[] | null;
  class_number?: number | null;
}

interface Assignment {
  id: string;
  user_id: string;
  username: string;
  display_name?: string;
  classes?: string[] | null;
  class_number?: number | null;
  assigned_at: string | null;
  due_date: string | null;
  completed: boolean;
  completed_at: string | null;
}

interface MemorizationAssignmentProps {
  contentId: string;
  contentTitle: string;
  onClose: () => void;
  onAssignmentChange: () => void;
}

function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localDateTimeToIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function studentMatchesFilters(
  student: { classes?: string[] | null; display_name?: string; username?: string },
  classFilter: string,
  searchQuery: string,
): boolean {
  if (classFilter === 'unassigned') {
    if (getUserClasses(student).length > 0) return false;
  } else if (classFilter !== 'all') {
    if (!userBelongsToClass(student, classFilter)) return false;
  }
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    const match =
      (student.display_name || '').toLowerCase().includes(q) ||
      (student.username || '').toLowerCase().includes(q) ||
      formatClassesLabel(student).toLowerCase().includes(q);
    if (!match) return false;
  }
  return true;
}

const AssignedStudentRow: React.FC<{
  assignment: Assignment;
  selected: boolean;
  busy: boolean;
  onToggleSelect: () => void;
  onStatusChange: (completed: boolean) => void;
  onSaveDue: (localValue: string) => void;
  onClearDue: () => void;
  onUnassign: () => void;
}> = ({
  assignment,
  selected,
  busy,
  onToggleSelect,
  onStatusChange,
  onSaveDue,
  onClearDue,
  onUnassign,
}) => {
  const [dueLocal, setDueLocal] = useState(() => toLocalDateTimeInput(assignment.due_date));

  useEffect(() => {
    setDueLocal(toLocalDateTimeInput(assignment.due_date));
  }, [assignment.due_date, assignment.id]);

  const classes = getUserClasses(assignment);
  const dirty = dueLocal !== toLocalDateTimeInput(assignment.due_date);

  return (
    <div
      className="flex flex-col gap-3 p-3 hover:bg-gray-50 md:flex-row md:items-start md:justify-between"
      data-ui="ROW-ASSIGNED-STUDENT"
    >
      <div className="flex min-w-0 items-start gap-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggleSelect}
          disabled={busy}
          className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          data-ui="CHK-ASSIGNED-STUDENT"
          aria-label={`Select ${assignment.display_name || assignment.username}`}
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            {assignment.class_number != null && (
              <span className="text-[10px] font-bold text-gray-400">#{assignment.class_number}</span>
            )}
            <span className="truncate text-sm font-bold text-gray-800">
              {assignment.display_name || assignment.username}
            </span>
            <span className="truncate text-[9px] font-medium uppercase text-gray-400">{assignment.username}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {classes.length === 0 ? (
              <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
                Unassigned
              </span>
            ) : (
              classes.map((c) => (
                <span
                  key={c}
                  className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600"
                >
                  {c}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2 md:items-end">
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`mem-status-${assignment.id}`}>
            Status
          </label>
          <select
            id={`mem-status-${assignment.id}`}
            value={assignment.completed ? 'completed' : 'pending'}
            disabled={busy}
            onChange={(e) => onStatusChange(e.target.value === 'completed')}
            className="rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-800 focus:border-transparent focus:ring-2 focus:ring-blue-500"
            data-ui="FIELD-ASSIGNED-STATUS"
          >
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
          </select>
          {assignment.completed && (
            <span className="inline-flex items-center rounded bg-green-50 px-2 py-1 text-xs text-green-600">
              <CheckCircle size={14} className="mr-1" />
              Completed
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="datetime-local"
            value={dueLocal}
            disabled={busy}
            onChange={(e) => setDueLocal(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-2 py-1.5 text-xs focus:border-transparent focus:ring-2 focus:ring-blue-500 md:w-48 md:flex-none"
            data-ui="FIELD-ASSIGNED-DUE"
            aria-label="Due date"
          />
          <button
            type="button"
            disabled={busy || !dirty}
            onClick={() => onSaveDue(dueLocal)}
            className="rounded-lg bg-blue-50 px-2 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
            data-ui="BTN-ASSIGNED-DUE-SAVE"
          >
            Save
          </button>
          <button
            type="button"
            disabled={busy || (!dueLocal && !assignment.due_date)}
            onClick={() => {
              setDueLocal('');
              onClearDue();
            }}
            className="rounded-lg bg-gray-50 px-2 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
            data-ui="BTN-ASSIGNED-DUE-CLEAR"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onUnassign}
            className="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-40"
            data-ui="BTN-UNASSIGN"
          >
            Remove
          </button>
        </div>
      </div>
    </div>
  );
};

const MemorizationAssignment: React.FC<MemorizationAssignmentProps> = ({
  contentId,
  contentTitle,
  onClose,
  onAssignmentChange,
}) => {
  const { user } = useAuth();
  const [students, setStudents] = useState<User[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<Set<string>>(new Set());
  const [dueDate, setDueDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [classFilter, setClassFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [assignedClassFilter, setAssignedClassFilter] = useState('all');
  const [assignedSearchQuery, setAssignedSearchQuery] = useState('');
  const [selectedAssignedIds, setSelectedAssignedIds] = useState<Set<string>>(new Set());
  const [bulkDueDate, setBulkDueDate] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    loadData();
  }, [contentId]);

  useEffect(() => {
    if (!success) return;
    const t = window.setTimeout(() => setSuccess(null), 4000);
    return () => window.clearTimeout(t);
  }, [success]);

  const setBusy = (id: string, on: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: studentsData, error: studentsError } = await (supabase
        .from('users')
        .select('id, username, display_name, classes, class_number')
        .eq('role', 'user')
        .order('username') as any);

      if (studentsError) {
        throw studentsError;
      }

      const studentsList: User[] = (studentsData || []).filter((s: User) => {
        const list = getUserClasses(s);
        return list.length === 0 || list.some((c) => !isArchivedClassName(c));
      });
      setStudents(studentsList);

      const { data: assignmentsData, error: assignmentsError } = await supabase
        .from('memorization_assignments')
        .select('id, user_id, assigned_at, due_date, completed, completed_at')
        .eq('content_id', contentId);

      if (assignmentsError) {
        throw assignmentsError;
      }

      const formattedAssignments = (assignmentsData || [])
        .map((a: any) => {
          const student = studentsList.find((s) => s.id === a.user_id);
          if (!student) return null;
          return {
            id: a.id,
            user_id: a.user_id,
            username: student.username || 'Unknown Student',
            display_name: student.display_name,
            classes: student.classes,
            class_number: student.class_number,
            assigned_at: a.assigned_at,
            due_date: a.due_date ?? null,
            completed: Boolean(a.completed),
            completed_at: a.completed_at ?? null,
          } satisfies Assignment;
        })
        .filter(Boolean) as Assignment[];

      setAssignments(formattedAssignments);
      setSelectedAssignedIds((prev) => {
        const valid = new Set(formattedAssignments.map((a) => a.id));
        return new Set([...prev].filter((id) => valid.has(id)));
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStudent = (studentId: string) => {
    if (assignedStudentIds.has(studentId)) return;
    const newSelected = new Set(selectedStudents);
    if (newSelected.has(studentId)) {
      newSelected.delete(studentId);
    } else {
      newSelected.add(studentId);
    }
    setSelectedStudents(newSelected);
  };

  const handleAssign = async () => {
    if (selectedStudents.size === 0) {
      setError('Please select at least one student');
      return;
    }

    if (!user) {
      setError('You must be logged in');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const assignmentData = Array.from(selectedStudents).map((studentId) => ({
        content_id: contentId,
        user_id: studentId,
        assigned_by: user.id,
        due_date: localDateTimeToIso(dueDate),
      }));

      const { error: insertError } = await supabase
        .from('memorization_assignments')
        .insert(assignmentData);

      if (insertError) throw insertError;

      setSelectedStudents(new Set());
      setDueDate('');
      setSuccess(`Assigned to ${assignmentData.length} student${assignmentData.length === 1 ? '' : 's'}.`);
      await loadData();
      onAssignmentChange();
    } catch (err: any) {
      if (err.code === '23505') {
        setError('One or more students are already assigned this content');
      } else {
        setError(err.message || 'Failed to assign content');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUnassign = async (assignment: Assignment) => {
    if (!confirm(`Remove assignment for ${assignment.display_name || assignment.username}?`)) return;

    setBusy(assignment.id, true);
    setError(null);
    setSuccess(null);
    try {
      const { error: deleteError } = await supabase
        .from('memorization_assignments')
        .delete()
        .eq('id', assignment.id)
        .eq('content_id', contentId);

      if (deleteError) throw deleteError;

      setSuccess('Assignment removed.');
      await loadData();
      onAssignmentChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove assignment');
    } finally {
      setBusy(assignment.id, false);
    }
  };

  const handleStatusChange = async (assignment: Assignment, completed: boolean) => {
    setBusy(assignment.id, true);
    setError(null);
    setSuccess(null);
    try {
      const { error: updateError } = await supabase
        .from('memorization_assignments')
        .update({
          completed,
          completed_at: completed ? new Date().toISOString() : null,
        })
        .eq('id', assignment.id)
        .eq('content_id', contentId);

      if (updateError) throw updateError;

      setSuccess(completed ? 'Marked completed.' : 'Marked pending.');
      await loadData();
      onAssignmentChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setBusy(assignment.id, false);
    }
  };

  const handleSaveDue = async (assignment: Assignment, localValue: string) => {
    setBusy(assignment.id, true);
    setError(null);
    setSuccess(null);
    try {
      const { error: updateError } = await supabase
        .from('memorization_assignments')
        .update({ due_date: localDateTimeToIso(localValue) })
        .eq('id', assignment.id)
        .eq('content_id', contentId);

      if (updateError) throw updateError;

      setSuccess('Due date saved.');
      await loadData();
      onAssignmentChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update due date');
    } finally {
      setBusy(assignment.id, false);
    }
  };

  const handleBulkDueUpdate = async (clear: boolean) => {
    if (selectedAssignedIds.size === 0) {
      setError('Select at least one assigned student');
      return;
    }
    if (!clear && !bulkDueDate) {
      setError('Choose a due date, or clear due dates for the selected students');
      return;
    }

    setBulkSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const ids = Array.from(selectedAssignedIds);
      const { error: updateError } = await supabase
        .from('memorization_assignments')
        .update({ due_date: clear ? null : localDateTimeToIso(bulkDueDate) })
        .eq('content_id', contentId)
        .in('id', ids);

      if (updateError) throw updateError;

      setSuccess(
        clear
          ? `Cleared due date for ${ids.length} student${ids.length === 1 ? '' : 's'}.`
          : `Updated due date for ${ids.length} student${ids.length === 1 ? '' : 's'}.`,
      );
      setBulkDueDate('');
      await loadData();
      onAssignmentChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update due dates');
    } finally {
      setBulkSaving(false);
    }
  };

  const assignedStudentIds = useMemo(() => new Set(assignments.map((a) => a.user_id)), [assignments]);

  const availableClasses = Array.from(
    new Set(students.flatMap((s) => getUserClasses(s)).filter((c) => c !== 'Unassigned' && !isArchivedClassName(c))),
  ).sort();

  const filteredPickerStudents = students.filter((s) => studentMatchesFilters(s, classFilter, searchQuery));

  const selectableFilteredStudents = filteredPickerStudents.filter((s) => !assignedStudentIds.has(s.id));

  const allFilteredSelected =
    selectableFilteredStudents.length > 0 &&
    selectableFilteredStudents.every((s) => selectedStudents.has(s.id));

  const handleToggleSelectFiltered = () => {
    const newSelected = new Set(selectedStudents);
    if (allFilteredSelected) {
      selectableFilteredStudents.forEach((s) => newSelected.delete(s.id));
    } else {
      selectableFilteredStudents.forEach((s) => newSelected.add(s.id));
    }
    setSelectedStudents(newSelected);
  };

  const filteredAssigned = assignments.filter((a) =>
    studentMatchesFilters(a, assignedClassFilter, assignedSearchQuery),
  );

  const allAssignedFilteredSelected =
    filteredAssigned.length > 0 && filteredAssigned.every((a) => selectedAssignedIds.has(a.id));

  const handleToggleSelectAssignedFiltered = () => {
    const next = new Set(selectedAssignedIds);
    if (allAssignedFilteredSelected) {
      filteredAssigned.forEach((a) => next.delete(a.id));
    } else {
      filteredAssigned.forEach((a) => next.add(a.id));
    }
    setSelectedAssignedIds(next);
  };

  const pickerGroups = useMemo(() => {
    const groups: Record<string, User[]> = {};
    filteredPickerStudents.forEach((u) => {
      const className = formatClassesLabel(u);
      if (!groups[className]) groups[className] = [];
      groups[className].push(u);
    });
    const sortedClasses = Object.keys(groups).sort((a, b) => {
      if (a === 'Unassigned') return 1;
      if (b === 'Unassigned') return -1;
      return a.localeCompare(b);
    });
    return { groups, sortedClasses };
  }, [filteredPickerStudents]);

  const assignedGroups = useMemo(() => {
    const groups: Record<string, Assignment[]> = {};
    filteredAssigned.forEach((a) => {
      const className = formatClassesLabel(a);
      if (!groups[className]) groups[className] = [];
      groups[className].push(a);
    });
    const sortedClasses = Object.keys(groups).sort((a, b) => {
      if (a === 'Unassigned') return 1;
      if (b === 'Unassigned') return -1;
      return a.localeCompare(b);
    });
    return { groups, sortedClasses };
  }, [filteredAssigned]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4"
      data-ui="MODAL-ASSIGN-CONTENT"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg bg-white shadow-xl">
        <div className="flex shrink-0 items-center justify-between border-b border-gray-200 p-4 md:p-6">
          <div>
            <h2 className="text-xl font-bold text-gray-800 md:text-2xl">
              Assign Content <span className="text-[10px] font-normal text-gray-400">v1.1.0</span>
            </h2>
            <p className="mt-1 line-clamp-1 text-xs text-gray-600 md:text-sm">{contentTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
            data-ui="BTN-ASSIGN-MODAL-CLOSE"
            aria-label="Close"
          >
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700" data-ui="MSG-ASSIGN-ERROR">
              {error}
            </div>
          )}
          {success && (
            <div
              className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-green-700"
              data-ui="MSG-ASSIGN-SUCCESS"
            >
              {success}
            </div>
          )}

          {loading ? (
            <div className="py-8 text-center text-gray-600">Loading...</div>
          ) : (
            <>
              <div className="mb-6">
                <h3 className="mb-3 flex items-center text-lg font-semibold text-gray-800">
                  <UserPlus size={20} className="mr-2" />
                  Assign to Students
                </h3>

                {students.length === 0 ? (
                  <div className="rounded-lg bg-gray-50 py-4 text-center text-gray-500">No students available</div>
                ) : (
                  <>
                    <div className="mb-4">
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        <Calendar size={16} className="mr-1 inline" />
                        Due Date (Optional)
                      </label>
                      <input
                        type="datetime-local"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-blue-500"
                        data-ui="FIELD-DUE-DATE"
                      />
                    </div>

                    <div className="mb-4 flex flex-wrap items-center gap-3">
                      <div className="relative min-w-[180px] flex-1" data-ui="FORM-SEARCH">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="text"
                          placeholder="Search students..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 bg-white py-1.5 pl-9 pr-3 text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                          data-ui="FIELD-STUDENT-SEARCH"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Filter size={16} className="shrink-0 text-gray-400" />
                        <select
                          value={classFilter}
                          onChange={(e) => setClassFilter(e.target.value)}
                          className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                          data-ui="FIELD-STUDENT-CLASS-FILTER"
                        >
                          <option value="all">All Classes</option>
                          <option value="unassigned">Unassigned</option>
                          {availableClasses.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleSelectFiltered}
                        disabled={selectableFilteredStudents.length === 0}
                        className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
                        data-ui="BTN-STUDENT-SELECT-ALL"
                      >
                        {allFilteredSelected ? 'Deselect All Filtered' : 'Select All Filtered'}
                      </button>
                    </div>

                    <div className="max-h-[40vh] space-y-4 overflow-y-auto pr-2" data-ui="LIST-ASSIGN-STUDENTS">
                      {pickerGroups.sortedClasses.length === 0 ? (
                        <div className="rounded-lg bg-gray-50 py-8 text-center text-sm text-gray-500">
                          No students match the current filter.
                        </div>
                      ) : (
                        pickerGroups.sortedClasses.map((className) => (
                          <div key={className} className="space-y-2">
                            <div className="px-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">
                              {className}
                            </div>
                            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                              {pickerGroups.groups[className]
                                .sort((a, b) => (a.class_number || 99) - (b.class_number || 99))
                                .map((student) => {
                                  const alreadyAssigned = assignedStudentIds.has(student.id);
                                  return (
                                    <label
                                      key={student.id}
                                      className={`flex items-center rounded-lg border p-3 transition-colors ${
                                        alreadyAssigned
                                          ? 'cursor-not-allowed border-gray-100 bg-gray-50 opacity-80'
                                          : selectedStudents.has(student.id)
                                            ? 'cursor-pointer border-blue-200 bg-blue-50'
                                            : 'cursor-pointer border-gray-100 bg-white hover:border-gray-200'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={alreadyAssigned ? false : selectedStudents.has(student.id)}
                                        disabled={alreadyAssigned}
                                        onChange={() => handleToggleStudent(student.id)}
                                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:opacity-40"
                                        data-ui="CHK-STUDENT-OPTION"
                                      />
                                      <div className="ml-3 min-w-0">
                                        <div className="flex items-baseline gap-2">
                                          {student.class_number != null && student.class_number !== 0 && (
                                            <span className="text-[10px] font-bold text-gray-400">
                                              #{student.class_number}
                                            </span>
                                          )}
                                          <span className="truncate text-sm font-bold text-gray-800">
                                            {student.display_name || student.username}
                                          </span>
                                          {alreadyAssigned && (
                                            <span className="shrink-0 rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gray-600">
                                              Assigned
                                            </span>
                                          )}
                                        </div>
                                        <span className="block truncate text-[9px] font-medium uppercase text-gray-400">
                                          {student.username}
                                        </span>
                                      </div>
                                    </label>
                                  );
                                })}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleAssign}
                      disabled={saving || selectedStudents.size === 0}
                      className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                      data-ui="BTN-ASSIGN-SUBMIT"
                    >
                      {saving
                        ? 'Assigning...'
                        : `Assign to ${selectedStudents.size} Student${selectedStudents.size !== 1 ? 's' : ''}`}
                    </button>
                  </>
                )}
              </div>

              <div className="mt-8" data-ui="PANEL-ASSIGNED-STUDENTS">
                <h3 className="mb-3 flex items-center text-lg font-semibold text-gray-800">
                  <Users size={20} className="mr-2" />
                  Assigned Students ({assignments.length})
                </h3>

                {assignments.length === 0 ? (
                  <div className="rounded-lg bg-gray-50 py-4 text-center text-gray-500">No students assigned yet</div>
                ) : (
                  <>
                    <div className="mb-4 flex flex-wrap items-center gap-3">
                      <div className="relative min-w-[180px] flex-1" data-ui="FORM-SEARCH">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="text"
                          placeholder="Search assigned students..."
                          value={assignedSearchQuery}
                          onChange={(e) => setAssignedSearchQuery(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 bg-white py-1.5 pl-9 pr-3 text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                          data-ui="FIELD-ASSIGNED-SEARCH"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Filter size={16} className="shrink-0 text-gray-400" />
                        <select
                          value={assignedClassFilter}
                          onChange={(e) => setAssignedClassFilter(e.target.value)}
                          className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                          data-ui="FIELD-ASSIGNED-CLASS-FILTER"
                        >
                          <option value="all">All Classes</option>
                          <option value="unassigned">Unassigned</option>
                          {availableClasses.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleSelectAssignedFiltered}
                        disabled={filteredAssigned.length === 0}
                        className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
                        data-ui="BTN-ASSIGNED-SELECT-ALL"
                      >
                        {allAssignedFilteredSelected ? 'Deselect All Filtered' : 'Select All Filtered'}
                      </button>
                    </div>

                    <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
                      <p className="mb-2 text-xs font-medium text-gray-600">
                        Bulk due date · {selectedAssignedIds.size} selected
                      </p>
                      <div className="flex flex-col gap-2 md:flex-row md:items-center">
                        <input
                          type="datetime-local"
                          value={bulkDueDate}
                          onChange={(e) => setBulkDueDate(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500 md:flex-1"
                          data-ui="FIELD-BULK-DUE"
                          aria-label="Bulk due date"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={bulkSaving || selectedAssignedIds.size === 0 || !bulkDueDate}
                            onClick={() => handleBulkDueUpdate(false)}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                            data-ui="BTN-BULK-DUE-SAVE"
                          >
                            {bulkSaving ? 'Updating...' : 'Apply to selected'}
                          </button>
                          <button
                            type="button"
                            disabled={bulkSaving || selectedAssignedIds.size === 0}
                            onClick={() => handleBulkDueUpdate(true)}
                            className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-gray-700 ring-1 ring-gray-200 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                            data-ui="BTN-BULK-DUE-CLEAR"
                          >
                            Clear due dates
                          </button>
                        </div>
                      </div>
                    </div>

                    <div
                      className="divide-y divide-gray-200 overflow-hidden rounded-lg border border-gray-200"
                      data-ui="LIST-ASSIGNED-STUDENTS"
                    >
                      {assignedGroups.sortedClasses.length === 0 ? (
                        <div className="bg-gray-50 py-8 text-center text-sm text-gray-500">
                          No assigned students match the current filter.
                        </div>
                      ) : (
                        assignedGroups.sortedClasses.map((className) => (
                          <div key={className}>
                            <div className="bg-gray-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-gray-400">
                              {className}
                            </div>
                            {assignedGroups.groups[className]
                              .sort((a, b) => (a.class_number || 99) - (b.class_number || 99))
                              .map((assignment) => (
                                <AssignedStudentRow
                                  key={assignment.id}
                                  assignment={assignment}
                                  selected={selectedAssignedIds.has(assignment.id)}
                                  busy={busyIds.has(assignment.id) || bulkSaving}
                                  onToggleSelect={() => {
                                    setSelectedAssignedIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(assignment.id)) next.delete(assignment.id);
                                      else next.add(assignment.id);
                                      return next;
                                    });
                                  }}
                                  onStatusChange={(completed) => handleStatusChange(assignment, completed)}
                                  onSaveDue={(localValue) => handleSaveDue(assignment, localValue)}
                                  onClearDue={() => handleSaveDue(assignment, '')}
                                  onUnassign={() => handleUnassign(assignment)}
                                />
                              ))}
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end border-t border-gray-200 p-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-gray-200 px-6 py-2 font-medium text-gray-800 hover:bg-gray-300"
            data-ui="BTN-ASSIGN-MODAL-CANCEL"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default MemorizationAssignment;
