import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { homeworkDb } from '@/lib/homework/client';
import {
  EMPTY_ENGLISH_CHECK,
  englishCheckKey,
  groupWorksByClass,
  listEnglishWork,
  nextEnglishCheck,
  workScopeHeader,
  type EnglishCheck,
  type EnglishCheckField,
  type EnglishWorkCell,
} from '@/lib/homework/englishWork';
import { PREFERRED_DEFAULT_CLASS } from '@/constants/classDefaults';
import { resolveEnglishClassFilter } from '@/lib/homework/englishClassFilter';
import { fetchManagedClassIds, filterClassNameList } from '@/lib/staff/managedClasses';
import { isArchivedClassName } from '@/utils/archiveClassExporter';
import { distinctClassNamesFromUsers, getUserClasses } from '@/lib/users/classMembership';

type Student = {
  id: string;
  display_name: string | null;
  classes?: string[] | null;
  class?: string | null;
  class_number: number | null;
};

type CheckRow = {
  class_name: string;
  record_date: string;
  subject: string;
  item_name: string;
  detail: string;
  student_id: string;
  handed_in: boolean;
  needs_correction: boolean;
  is_complete: boolean;
};

const CHECK_FIELDS: { field: EnglishCheckField; label: string; short: string }[] = [
  { field: 'handedIn', label: 'Handed in', short: 'In' },
  { field: 'correction', label: 'Correction needed', short: 'Corr' },
  { field: 'complete', label: 'Completed', short: 'Done' },
];

function listedClassNames(rows: { classes?: string[] | null; class?: string | null }[] | null | undefined): string[] {
  return distinctClassNamesFromUsers(rows).filter((name) => !isArchivedClassName(name));
}

function formatLedgerDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  return new Intl.DateTimeFormat('en-HK', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Hong_Kong',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatShortDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  return new Intl.DateTimeFormat('en-HK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Hong_Kong',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function workColumnKey(work: EnglishWorkCell): string {
  return [work.className, work.date, work.subject, work.name, work.detail].join('\0');
}

export function EnglishHomeworkBoard() {
  const { user, isAdmin, session } = useAuth();
  const [classes, setClasses] = useState<string[]>([]);
  const [classFilter, setClassFilter] = useState(PREFERRED_DEFAULT_CLASS);
  const [works, setWorks] = useState<EnglishWorkCell[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [checks, setChecks] = useState<Record<string, EnglishCheck>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const loadBoard = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
      setError('');
    }
    try {
      const { data: classRows, error: classError } = await homeworkDb
        .from('users')
        .select('classes');
      if (classError) throw classError;
      let classNames = listedClassNames((classRows || []) as { class?: string | null }[]);
      if (!isAdmin && user?.id) {
        const managed = await fetchManagedClassIds(user.id, session?.access_token, user.classes ?? user.class);
        classNames = filterClassNameList(classNames, managed, false);
      }
      const resolved = resolveEnglishClassFilter(classFilter, classNames);
      const effectiveFilter = (!isAdmin && (resolved === 'all' || !classNames.includes(resolved)))
        ? (classNames[0] || '')
        : resolved;
      setClasses(classNames);
      if (effectiveFilter !== classFilter) {
        setClassFilter(effectiveFilter);
        return;
      }
      if (!effectiveFilter) {
        setWorks([]);
        setStudents([]);
        setChecks({});
        return;
      }

      let homeworkQuery = homeworkDb
        .from('daily_homework')
        .select('date, class_name, assignments');
      if (effectiveFilter !== 'all') homeworkQuery = homeworkQuery.eq('class_name', effectiveFilter);
      const { data: homeworkRows, error: homeworkError } = await homeworkQuery;
      if (homeworkError) throw homeworkError;

      const cells = listEnglishWork(((homeworkRows || []) as { date: string; class_name: string; assignments: unknown }[]).map((row) => ({
        date: row.date,
        className: row.class_name,
        assignments: row.assignments,
      })));

      let studentQuery = homeworkDb
        .from('users')
        .select('id, display_name, classes, class_number')
        .eq('role', 'user');
      if (effectiveFilter !== 'all') studentQuery = studentQuery.contains('classes', [effectiveFilter]);
      const { data: studentRows, error: studentError } = await studentQuery;
      if (studentError) throw studentError;

      let checkQuery = homeworkDb
        .from('english_homework_checks')
        .select('class_name, record_date, subject, item_name, detail, student_id, handed_in, needs_correction, is_complete');
      if (effectiveFilter !== 'all') checkQuery = checkQuery.eq('class_name', effectiveFilter);
      const { data: checkRows, error: checkError } = await checkQuery;
      if (checkError) throw checkError;

      const nextChecks: Record<string, EnglishCheck> = {};
      for (const row of (checkRows || []) as unknown as CheckRow[]) {
        nextChecks[englishCheckKey({
          className: row.class_name,
          date: row.record_date,
          subject: row.subject,
          name: row.item_name,
          detail: row.detail || '',
        }, row.student_id)] = {
          handedIn: row.handed_in,
          correction: row.needs_correction,
          complete: row.is_complete,
        };
      }

      setWorks(cells);
      setStudents((studentRows || []) as Student[]);
      setChecks(nextChecks);
    } catch (err) {
      console.error('Failed to load English homework', err);
      if (!silent) {
        setError('Could not load English homework. Apply the latest database migration if this table is new.');
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [classFilter, isAdmin, user?.id, session?.access_token, user?.classes, user?.class]);

  useEffect(() => {
    void loadBoard(false);
  }, [loadBoard]);

  // Stay in sync with Class Dashboard homework list + check toggles elsewhere.
  useEffect(() => {
    const channel = supabase
      .channel(`english-homework-tracker-${classFilter}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_homework' }, () => {
        void loadBoard(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'english_homework_checks' }, () => {
        void loadBoard(true);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [classFilter, loadBoard]);

  const classSheets = useMemo(() => groupWorksByClass(works), [works]);
  const studentsByClass = useMemo(() => {
    const map = new Map<string, Student[]>();
    for (const student of students) {
      for (const className of getUserClasses(student)) {
        const list = map.get(className) ?? [];
        list.push(student);
        map.set(className, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.class_number ?? 0) - (b.class_number ?? 0) || (a.display_name || '').localeCompare(b.display_name || ''));
    }
    return map;
  }, [students]);

  const setCheck = async (work: EnglishWorkCell, studentId: string, field: EnglishCheckField, value: boolean) => {
    const key = englishCheckKey(work, studentId);
    const current = checks[key] ?? EMPTY_ENGLISH_CHECK;
    const next = nextEnglishCheck(current, field, value);
    setChecks((prev) => ({ ...prev, [key]: next }));
    setPendingKey(`${key}:${field}`);
    setError('');
    try {
      const { error: rpcError } = await homeworkDb.rpc('set_english_homework_check', {
        p_class: work.className,
        p_date: work.date,
        p_subject: work.subject,
        p_item: work.name,
        p_detail: work.detail,
        p_student_id: studentId,
        p_handed_in: next.handedIn,
        p_needs_correction: next.correction,
        p_is_complete: next.complete,
        p_is_late: false,
      });
      if (rpcError) throw rpcError;
    } catch (err) {
      console.error('Failed to save English homework check', err);
      setChecks((prev) => ({ ...prev, [key]: current }));
      setError('Could not save that checkbox.');
    } finally {
      setPendingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-xl font-black text-slate-800">English homework tracker</h2>
          <p className="text-sm font-medium text-slate-500">
            Same Class Dashboard English list. Each assignment is a 3-column group (Handed in, Correction needed, Completed); newest stays on the left.
          </p>
        </div>
        <label className="text-xs font-black uppercase tracking-widest text-slate-400">
          Class
          <select
            value={classFilter}
            onChange={(event) => setClassFilter(event.target.value)}
            className="mt-1 block w-40 rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700"
          >
            {isAdmin && <option value="all">All classes</option>}
            {classes.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</div>}

      {isLoading ? (
        <div className="flex items-center justify-center gap-3 py-16 text-slate-500">
          <Loader2 className="animate-spin" />
          Loading English homework...
        </div>
      ) : works.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center text-slate-500">
          {classFilter === 'all'
            ? 'No English homework has been set on the Class Dashboard yet.'
            : `No English homework for class ${classFilter}. Try All classes, or set English items for this class on the Class Dashboard.`}
        </div>
      ) : (
        <div className="space-y-8">
          {classSheets.map((sheet) => (
            <TrackerSheet
              key={sheet.className}
              className={sheet.className}
              showClassHeading={classFilter === 'all' || classSheets.length > 1}
              works={sheet.works}
              students={studentsByClass.get(sheet.className) || []}
              checks={checks}
              pendingKey={pendingKey}
              onToggle={setCheck}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TrackerSheet({
  className,
  showClassHeading,
  works,
  students,
  checks,
  pendingKey,
  onToggle,
}: {
  className: string;
  showClassHeading: boolean;
  works: EnglishWorkCell[];
  students: Student[];
  checks: Record<string, EnglishCheck>;
  pendingKey: string | null;
  onToggle: (work: EnglishWorkCell, studentId: string, field: EnglishCheckField, value: boolean) => void;
}) {
  return (
    <section className="space-y-3">
      {showClassHeading && (
        <h3 className="text-lg font-black text-slate-800">{className}</h3>
      )}
      <div className="overflow-auto rounded-2xl border-2 border-slate-800 bg-white shadow-sm">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b-2 border-slate-800 bg-slate-50">
              <th
                rowSpan={2}
                className="sticky left-0 z-20 border-r-2 border-slate-800 bg-slate-50 px-2 py-2 text-center text-[11px] font-black uppercase tracking-wider text-slate-500"
              >
                #
              </th>
              <th
                rowSpan={2}
                className="sticky left-10 z-20 min-w-[8.5rem] border-r-2 border-slate-800 bg-slate-50 px-3 py-2 text-[11px] font-black uppercase tracking-wider text-slate-500"
              >
                Student
              </th>
              {works.map((work) => (
                <th
                  key={`head-${workColumnKey(work)}`}
                  colSpan={3}
                  className="border-r-2 border-slate-800 px-2 py-2 text-center align-bottom"
                >
                  <div className="text-xs font-black text-slate-800">{formatShortDate(work.date)}</div>
                  <div className="mt-0.5 text-[11px] font-bold leading-snug text-slate-600" title={formatLedgerDate(work.date)}>
                    {workScopeHeader(work) || 'English'}
                  </div>
                </th>
              ))}
            </tr>
            <tr className="border-b-2 border-slate-800 bg-white">
              {works.map((work) => (
                CHECK_FIELDS.map(({ field, label, short }) => (
                  <th
                    key={`${workColumnKey(work)}:${field}`}
                    className={`min-w-[3.25rem] border-r border-slate-300 px-1 py-1.5 text-center text-[10px] font-black uppercase tracking-wide text-slate-500 ${field === 'complete' ? 'border-r-2 border-r-slate-800' : ''}`}
                    title={label}
                  >
                    <span className="hidden xl:inline">{label}</span>
                    <span className="xl:hidden">{short}</span>
                  </th>
                ))
              ))}
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={2 + works.length * 3} className="px-4 py-6 text-center text-slate-400">
                  No students in this class.
                </td>
              </tr>
            ) : students.map((student, index) => {
              const rowBand = Math.floor(index / 5) % 2 === 1;
              return (
                <tr
                  key={student.id}
                  className={`border-b border-slate-200 ${rowBand ? 'bg-slate-50/70' : 'bg-white'} ${(index + 1) % 5 === 0 ? 'border-b-2 border-b-slate-800' : ''}`}
                >
                  <td className={`sticky left-0 z-10 border-r-2 border-slate-800 px-2 py-1.5 text-center text-xs font-bold text-slate-500 ${rowBand ? 'bg-slate-50' : 'bg-white'}`}>
                    {student.class_number ?? index + 1}
                  </td>
                  <td className={`sticky left-10 z-10 border-r-2 border-slate-800 px-3 py-1.5 font-bold text-slate-800 ${rowBand ? 'bg-slate-50' : 'bg-white'}`}>
                    {student.display_name || 'Unknown'}
                  </td>
                  {works.map((work) => {
                    const state = checks[englishCheckKey(work, student.id)] ?? EMPTY_ENGLISH_CHECK;
                    const busy = pendingKey?.startsWith(englishCheckKey(work, student.id)) ?? false;
                    return CHECK_FIELDS.map(({ field, label }) => (
                      <CheckCell
                        key={`${workColumnKey(work)}:${student.id}:${field}`}
                        label={`${label} — ${student.display_name || 'student'} — ${formatShortDate(work.date)} ${workScopeHeader(work)}`}
                        checked={state[field]}
                        disabled={busy}
                        thickRight={field === 'complete'}
                        onChange={(value) => onToggle(work, student.id, field, value)}
                      />
                    ));
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CheckCell({
  label,
  checked,
  disabled,
  thickRight,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  thickRight?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <td className={`border-r border-slate-300 px-1 py-1.5 text-center ${thickRight ? 'border-r-2 border-r-slate-800' : ''}`}>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-blue-600"
      />
    </td>
  );
}
