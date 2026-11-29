import React, { useMemo } from 'react';
import { Search } from 'lucide-react';
import {
  displayTypeLabel,
  type AdminAssignmentRow,
} from '@/lib/assignments/fetchAssignmentOverview';
import { AM, EXERCISE_TYPE_OPTIONS, typeBadgeClass } from './assignmentUi';

type StudentOption = { id: string; label: string };

type Props = {
  rows: AdminAssignmentRow[];
  students: StudentOption[];
  classOptions: string[];
  filterType: string;
  filterStatus: string;
  filterStudent: string;
  filterClass: string;
  searchQuery: string;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  loading?: boolean;
  onFilterType: (v: string) => void;
  onFilterStatus: (v: string) => void;
  onFilterStudent: (v: string) => void;
  onFilterClass: (v: string) => void;
  onSearchQuery: (v: string) => void;
  onSortBy: (v: string) => void;
  onSortOrder: (v: 'asc' | 'desc') => void;
};

const selectClass =
  'px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none bg-white text-sm text-slate-800';

export const AssignmentListPanel: React.FC<Props> = ({
  rows,
  students,
  classOptions,
  filterType,
  filterStatus,
  filterStudent,
  filterClass,
  searchQuery,
  sortBy,
  sortOrder,
  loading,
  onFilterType,
  onFilterStatus,
  onFilterStudent,
  onFilterClass,
  onSearchQuery,
  onSortBy,
  onSortOrder,
}) => {
  const filtered = useMemo(() => {
    let list =
      filterClass === 'all'
        ? rows
        : rows.filter((r) => (r.assigned_class || '') === filterClass);

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((r) => {
        const title = (r.title || '').toLowerCase();
        const name = (r.student_display_name || r.student_username || '').toLowerCase();
        return title.includes(q) || name.includes(q);
      });
    }

    const sorted = [...list];
    sorted.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'due_date') {
        const ad = a.due_date ? new Date(a.due_date).getTime() : 0;
        const bd = b.due_date ? new Date(b.due_date).getTime() : 0;
        cmp = ad - bd;
      } else if (sortBy === 'student_name') {
        const an = (a.student_display_name || a.student_username || '').toLowerCase();
        const bn = (b.student_display_name || b.student_username || '').toLowerCase();
        cmp = an.localeCompare(bn);
      } else {
        cmp =
          new Date(a.assigned_at).getTime() - new Date(b.assigned_at).getTime();
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [rows, filterClass, searchQuery, sortBy, sortOrder]);

  return (
    <section className={`${AM.cardLg} overflow-hidden w-full`} data-ui="PANEL-ASSIGNMENT-LIST">
      <div className="p-6 border-b border-slate-200">
        <div
          className="flex flex-col md:flex-row md:items-center gap-3"
          data-ui="TOOLBAR-ASSIGNMENT-FILTERS"
        >
          <div className="relative w-full md:flex-1 md:min-w-[14rem]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input
              type="search"
              placeholder="Search by title or student name..."
              value={searchQuery}
              onChange={(e) => onSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm text-slate-800"
              data-ui="FIELD-ASSIGNMENT-SEARCH"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto md:shrink-0">
            <select
              className={selectClass}
              data-ui="FIELD-FILTER-TYPE"
              value={filterType}
              onChange={(e) => onFilterType(e.target.value)}
            >
              <option value="all">All types</option>
              {EXERCISE_TYPE_OPTIONS.filter((o) => o.enabled).map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <select
              className={selectClass}
              data-ui="FIELD-FILTER-STATUS"
              value={filterStatus}
              onChange={(e) => onFilterStatus(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
              <option value="overdue">Overdue</option>
              <option value="ongoing">Ongoing</option>
            </select>
            <select
              className={selectClass}
              data-ui="FIELD-FILTER-STUDENT"
              value={filterStudent}
              onChange={(e) => onFilterStudent(e.target.value)}
            >
              <option value="all">All students</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
            <select
              className={selectClass}
              data-ui="FIELD-FILTER-CLASS"
              value={filterClass}
              onChange={(e) => onFilterClass(e.target.value)}
            >
              <option value="all">All class snapshots</option>
              {classOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              className={selectClass}
              data-ui="FIELD-SORT-BY"
              value={sortBy}
              onChange={(e) => onSortBy(e.target.value)}
            >
              <option value="assigned_at">Sort by Assigned Date</option>
              <option value="due_date">Sort by Due Date</option>
              <option value="student_name">Sort by Student</option>
            </select>
            <button
              type="button"
              className="px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 transition text-sm text-slate-700"
              data-ui="BTN-SORT-ORDER"
              onClick={() => onSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              aria-label={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
            >
              {sortOrder === 'asc' ? '↑ Asc' : '↓ Desc'}
            </button>
          </div>
        </div>
      </div>

      {loading && <p className={`text-sm ${AM.muted} px-6 pt-4`}>Loading list…</p>}

      <div className="overflow-x-auto" data-ui="LIST-ASSIGNMENT-ROWS">
        <table className="min-w-full text-sm">
          <thead>
            <tr className={`${AM.muted} text-left border-b ${AM.border} bg-slate-50/80`}>
              <th className="py-3.5 px-6 font-medium">Student</th>
              <th className="py-3.5 pr-4 font-medium">Type</th>
              <th className="py-3.5 pr-4 font-medium">Title</th>
              <th className="py-3.5 pr-4 font-medium">Class snapshot</th>
              <th className="py-3.5 pr-4 font-medium">Status</th>
              <th className="py-3.5 pr-4 font-medium">Due</th>
              <th className="py-3.5 pr-6 font-medium">Score</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr
                key={row.assignment_id}
                className={`border-b border-slate-100 ${AM.text} hover:bg-slate-50/60`}
                data-ui="ROW-ASSIGNMENT"
              >
                <td className="py-3.5 px-6">{row.student_display_name || row.student_username}</td>
                <td className="py-3.5 pr-4">
                  <span className={`inline-flex text-xs font-semibold px-2.5 py-1 rounded-full border ${typeBadgeClass(row.assignment_type)}`}>
                    {displayTypeLabel(row.assignment_type)}
                  </span>
                </td>
                <td className="py-3.5 pr-4 max-w-[18rem] truncate" title={row.title}>{row.title}</td>
                <td className="py-3.5 pr-4">{row.assigned_class || '—'}</td>
                <td className="py-3.5 pr-4">
                  {row.status || (row.completed ? 'completed' : 'pending')}
                  {row.is_overdue && <span className="ml-1 text-xs text-red-600">overdue</span>}
                </td>
                <td className="py-3.5 pr-4">{row.due_date ? new Date(row.due_date).toLocaleString() : '—'}</td>
                <td className="py-3.5 pr-6">{row.score != null ? row.score : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && filtered.length === 0 && (
          <p className={`text-sm ${AM.muted} px-6 py-8`}>No assignments match these filters.</p>
        )}
      </div>
    </section>
  );
};
