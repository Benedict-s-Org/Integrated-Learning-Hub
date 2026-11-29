import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import { createAssignmentsUnified } from '@/lib/assignments/createAssignments';
import {
  searchExerciseCatalog,
  type CatalogItem,
} from '@/lib/assignments/fetchAssignmentCatalog';
import type { ExerciseType } from '@/lib/assignments/types';
import { ONGOING_EXERCISE_TYPES, PHASE2_ENABLED_TYPES } from '@/lib/assignments/types';
import { fetchStudentsForAssignment } from '@/lib/learningSystem/assignmentService';
import { isArchivedClassName } from '@/utils/archiveClassExporter';
import { formatClassesLabel, getUserClasses, userBelongsToClass } from '@/lib/users/classMembership';
import { AM, EXERCISE_TYPE_OPTIONS } from './assignmentUi';

type StudentRow = {
  id: string;
  display_name: string | null;
  username: string;
  classes?: string[];
  class: string | null;
};

type AssignWizardProps = {
  open: boolean;
  onClose: () => void;
  onAssigned: () => void;
};

export const AssignWizard: React.FC<AssignWizardProps> = ({
  open,
  onClose,
  onAssigned,
}) => {
  const [exerciseType, setExerciseType] = useState<ExerciseType>('spelling');
  const [contentQuery, setContentQuery] = useState('');
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [selectedContent, setSelectedContent] = useState<CatalogItem | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);

  const [students, setStudents] = useState<StudentRow[]>([]);
  const [classFilter, setClassFilter] = useState<string>('all');
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  const [dueDate, setDueDate] = useState('');
  const [offlineName, setOfflineName] = useState('');
  const [offlineSubject, setOfflineSubject] = useState('English');
  const [offlineDetail, setOfflineDetail] = useState('');
  const [offlineDate, setOfflineDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const enabled = (PHASE2_ENABLED_TYPES as readonly string[]).includes(exerciseType);
  const hideDue = (ONGOING_EXERCISE_TYPES as readonly string[]).includes(exerciseType);

  const classNames = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      getUserClasses(s).forEach((cn) => {
        if (!isArchivedClassName(cn)) set.add(cn);
      });
    }
    return Array.from(set).sort();
  }, [students]);

  const visibleStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      const roster = getUserClasses(s);
      if (roster.length > 0 && roster.every((c) => isArchivedClassName(c))) return false;
      if (classFilter === 'unassigned' && roster.length > 0) return false;
      if (classFilter !== 'all' && classFilter !== 'unassigned' && !userBelongsToClass(s, classFilter)) {
        return false;
      }
      if (!q) return true;
      const name = (s.display_name || s.username || '').toLowerCase();
      return (
        name.includes(q) ||
        formatClassesLabel(s, '').toLowerCase().includes(q) ||
        getUserClasses(s).some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [students, classFilter, studentSearch]);

  useEffect(() => {
    if (!open) return;
    fetchStudentsForAssignment()
      .then((rows) => setStudents(rows))
      .catch((err) => setError(err?.message || 'Failed to load students'));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setSelectedContent(null);
    setMessage(null);
    if (!enabled || exerciseType === 'offline_manual') {
      setCatalog([]);
      return;
    }
    let cancelled = false;
    setCatalogLoading(true);
    const handle = window.setTimeout(() => {
      searchExerciseCatalog(exerciseType, contentQuery)
        .then((items) => {
          if (!cancelled) setCatalog(items);
        })
        .catch((err) => {
          if (!cancelled) setError(err?.message || 'Failed to load catalog');
        })
        .finally(() => {
          if (!cancelled) setCatalogLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [exerciseType, contentQuery, enabled, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const toggleClass = (name: string) => {
    setSelectedClasses((prev) =>
      prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name],
    );
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const canSubmit = () => {
    if (!enabled) return false;
    if (selectedStudentIds.length === 0 && selectedClasses.length === 0) return false;
    if (exerciseType === 'offline_manual') return offlineName.trim().length > 0;
    if (exerciseType === 'learning_system') return Boolean(selectedContent?.meta?.grade_key);
    return Boolean(selectedContent?.id);
  };

  const onSubmit = async () => {
    if (!canSubmit() || submitting) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const metadata: Record<string, unknown> = { ...(selectedContent?.meta || {}) };
      let exerciseId: string | null = selectedContent?.id ?? null;
      let title: string | null = selectedContent?.title ?? null;
      let source: 'teacher' | 'offline_manual' = 'teacher';

      if (exerciseType === 'offline_manual') {
        source = 'offline_manual';
        exerciseId = null;
        title = offlineName.trim();
        metadata.name = offlineName.trim();
        metadata.subject = offlineSubject.trim() || 'General';
        metadata.detail = offlineDetail.trim();
        metadata.daily_homework_date = offlineDate;
        if (selectedClasses.length === 1) metadata.class_name = selectedClasses[0];
      }

      if (exerciseType === 'learning_system') {
        exerciseId = null;
        metadata.grade_key = selectedContent?.meta?.grade_key;
      }

      const result = await createAssignmentsUnified({
        exerciseType,
        exerciseId,
        title,
        dueDate: hideDue || !dueDate ? null : new Date(dueDate).toISOString(),
        targetUserIds: selectedStudentIds,
        targetClassNames: selectedClasses,
        metadata,
        source,
      });

      setMessage(`Assigned ${result.inserted} student${result.inserted === 1 ? '' : 's'}.`);
      onAssigned();
    } catch (err: any) {
      setError(err?.message || 'Assignment failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4"
      data-ui="MODAL-ASSIGN-WORK"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`${AM.card} w-full max-w-3xl max-h-[92vh] overflow-y-auto p-4 sm:p-5 space-y-4`}
        data-ui="PANEL-ASSIGN-WIZARD"
        role="dialog"
        aria-modal="true"
        aria-label="Assign work"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className={`text-lg font-semibold ${AM.text}`}>Assign work</h2>
            <p className={`text-sm ${AM.muted} mt-1`}>
              Choose a type, pick content, select classes or students, then assign.
            </p>
          </div>
          <button
            type="button"
            className={AM.btnGhost}
            data-ui="BTN-ASSIGN-MODAL-CLOSE"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className={`text-xs font-semibold uppercase tracking-wide ${AM.muted}`}>
              Exercise type
            </span>
            <select
              className={AM.input}
              data-ui="FIELD-EXERCISE-TYPE"
              value={exerciseType}
              onChange={(e) => setExerciseType(e.target.value as ExerciseType)}
            >
              {EXERCISE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={!opt.enabled}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {!hideDue && (
            <label className="block space-y-1.5">
              <span className={`text-xs font-semibold uppercase tracking-wide ${AM.muted}`}>
                Due date
              </span>
              <input
                type="datetime-local"
                className={AM.input}
                data-ui="FIELD-DUE-DATE"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </label>
          )}
        </div>

        {exerciseType === 'offline_manual' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className={`text-xs font-semibold uppercase tracking-wide ${AM.muted}`}>Item name</span>
              <input className={AM.input} data-ui="FIELD-OFFLINE-NAME" value={offlineName} onChange={(e) => setOfflineName(e.target.value)} placeholder="e.g. Workbook p.12" />
            </label>
            <label className="block space-y-1.5">
              <span className={`text-xs font-semibold uppercase tracking-wide ${AM.muted}`}>Subject</span>
              <input className={AM.input} data-ui="FIELD-OFFLINE-SUBJECT" value={offlineSubject} onChange={(e) => setOfflineSubject(e.target.value)} />
            </label>
            <label className="block space-y-1.5 md:col-span-2">
              <span className={`text-xs font-semibold uppercase tracking-wide ${AM.muted}`}>Detail</span>
              <input className={AM.input} data-ui="FIELD-OFFLINE-DETAIL" value={offlineDetail} onChange={(e) => setOfflineDetail(e.target.value)} placeholder="Optional pages or notes" />
            </label>
            <label className="block space-y-1.5">
              <span className={`text-xs font-semibold uppercase tracking-wide ${AM.muted}`}>Homework date</span>
              <input type="date" className={AM.input} data-ui="FIELD-OFFLINE-DATE" value={offlineDate} onChange={(e) => setOfflineDate(e.target.value)} />
            </label>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="block space-y-1.5">
              <span className={`text-xs font-semibold uppercase tracking-wide ${AM.muted}`}>Content</span>
              <input
                className={AM.input}
                data-ui="FIELD-CONTENT-SEARCH"
                value={contentQuery}
                onChange={(e) => setContentQuery(e.target.value)}
                placeholder="Search practices…"
                disabled={!enabled}
              />
            </label>
            <div className={`max-h-36 overflow-y-auto rounded-lg border ${AM.border} bg-white`} data-ui="LIST-CONTENT-CATALOG">
              {catalogLoading && <p className={`p-3 text-sm ${AM.muted}`}>Loading…</p>}
              {!catalogLoading && catalog.length === 0 && enabled && (
                <p className={`p-3 text-sm ${AM.muted}`}>No matching content.</p>
              )}
              {catalog.map((item) => {
                const key = item.id || String(item.meta?.grade_key || item.title);
                const selected =
                  selectedContent?.id === item.id &&
                  selectedContent?.title === item.title &&
                  selectedContent?.meta?.grade_key === item.meta?.grade_key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`w-full text-left px-3 py-2 text-sm border-b border-slate-100 last:border-0 ${
                      selected ? 'bg-blue-50' : 'hover:bg-slate-50'
                    } ${AM.text}`}
                    data-ui="BTN-CONTENT-OPTION"
                    onClick={() => setSelectedContent(item)}
                  >
                    <span className="font-medium">{item.title}</span>
                    {item.subtitle && <span className={`ml-2 text-xs ${AM.muted}`}>{item.subtitle}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-semibold uppercase tracking-wide ${AM.muted}`}>Classes</span>
              <span className={AM.chip}>{selectedClasses.length} selected</span>
            </div>
            <div className={`flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 rounded-lg border ${AM.border}`} data-ui="FIELD-CLASS-MULTI">
              {classNames.map((name) => {
                const on = selectedClasses.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    className={`${AM.btnGhost} ${on ? 'bg-blue-50 border-blue-300 text-blue-800' : ''}`}
                    data-ui="BTN-CLASS-OPTION"
                    onClick={() => toggleClass(name)}
                  >
                    {name}
                  </button>
                );
              })}
              {classNames.length === 0 && <p className={`text-sm ${AM.muted}`}>No classes found.</p>}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`text-xs font-semibold uppercase tracking-wide ${AM.muted}`}>Students</span>
              <div className="flex gap-2">
                <button type="button" className={AM.btnGhost} data-ui="BTN-STUDENT-SELECT-ALL" onClick={() => setSelectedStudentIds(visibleStudents.map((s) => s.id))}>
                  Select visible
                </button>
                <button type="button" className={AM.btnGhost} data-ui="BTN-STUDENT-CLEAR" onClick={() => setSelectedStudentIds([])}>
                  Clear
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <select className={`${AM.input} max-w-[10rem]`} value={classFilter} onChange={(e) => setClassFilter(e.target.value)} data-ui="FIELD-STUDENT-CLASS-FILTER">
                <option value="all">All classes</option>
                <option value="unassigned">Unassigned</option>
                {classNames.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input className={`${AM.input} flex-1 min-w-[8rem]`} placeholder="Search students…" value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} data-ui="FIELD-STUDENT-SEARCH" />
            </div>
            <div className={`max-h-40 overflow-y-auto rounded-lg border ${AM.border}`} data-ui="FIELD-STUDENT-MULTI">
              {visibleStudents.map((s) => {
                const on = selectedStudentIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`flex items-center gap-2 px-3 py-2 text-sm border-b border-slate-100 last:border-0 cursor-pointer ${
                      on ? 'bg-blue-50' : 'hover:bg-slate-50'
                    } ${AM.text}`}
                  >
                    <input type="checkbox" checked={on} onChange={() => toggleStudent(s.id)} data-ui="CHK-STUDENT-OPTION" />
                    <span className="flex-1 truncate">{s.display_name || s.username}</span>
                    <span className={`text-xs ${AM.muted}`}>{formatClassesLabel(s, '—')}</span>
                  </label>
                );
              })}
              {visibleStudents.length === 0 && <p className={`p-3 text-sm ${AM.muted}`}>No students match.</p>}
            </div>
          </div>
        </div>

        {error && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" data-ui="MSG-ASSIGN-ERROR">{error}</p>
        )}
        {message && (
          <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2" data-ui="MSG-ASSIGN-SUCCESS">{message}</p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={AM.btnGhost} data-ui="BTN-ASSIGN-MODAL-CANCEL" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={AM.btnPrimary}
            data-ui="BTN-ASSIGN-SUBMIT"
            disabled={!canSubmit() || submitting}
            onClick={onSubmit}
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Assign
          </button>
        </div>
      </div>
    </div>
  );
};
