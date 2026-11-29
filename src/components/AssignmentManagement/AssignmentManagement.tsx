import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isArchivedClassName } from '../../utils/archiveClassExporter';
import { getUserClasses } from '@/lib/users/classMembership';
import {
  fetchAdminAssignments,
  fetchAssignmentOverview,
  type AdminAssignmentRow,
  type AssignmentOverviewPayload,
} from '@/lib/assignments/fetchAssignmentOverview';
import { fetchStudentsForAssignment } from '@/lib/learningSystem/assignmentService';
import { AssignWizard } from './AssignWizard';
import { AssignmentOverviewPanel } from './AssignmentOverviewPanel';
import { AssignmentListPanel } from './AssignmentListPanel';
import { AM } from './assignmentUi';

export const AssignmentManagement: React.FC = () => {
  const { isAdmin } = useAuth();
  const [overview, setOverview] = useState<AssignmentOverviewPayload | null>(null);
  const [rows, setRows] = useState<AdminAssignmentRow[]>([]);
  const [students, setStudents] = useState<Array<{ id: string; label: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);

  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterStudent, setFilterStudent] = useState('all');
  const [filterClass, setFilterClass] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('assigned_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const loadOverview = useCallback(async () => {
    const data = await fetchAssignmentOverview();
    setOverview(data);
  }, []);

  const loadRows = useCallback(async () => {
    const data = await fetchAdminAssignments({
      filterType,
      filterStatus,
      filterStudentId: filterStudent,
      sortBy,
      sortOrder,
    });
    setRows(data);
  }, [filterType, filterStatus, filterStudent, sortBy, sortOrder]);

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      await Promise.all([loadOverview(), loadRows()]);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Failed to load assignment data');
    } finally {
      setLoading(false);
    }
  }, [loadOverview, loadRows]);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    refreshAll();
  }, [isAdmin, refreshAll]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchStudentsForAssignment()
      .then((list) =>
        setStudents(
          list
            .filter((s) => {
              const classes = getUserClasses(s);
              return classes.length === 0 || classes.some((c) => !isArchivedClassName(c));
            })
            .map((s) => ({
              id: s.id,
              label: s.display_name || s.username,
            })),
        ),
      )
      .catch((err) => {
        console.error(err);
        setError(err?.message || 'Failed to load students');
      });
  }, [isAdmin]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) {
      if (row.assigned_class) set.add(row.assigned_class);
    }
    return Array.from(set).sort();
  }, [rows]);

  if (!isAdmin) {
    return (
      <div className={`min-h-[50vh] ${AM.pageBg} ${AM.text} p-6`} data-ui="PAGE-ASSIGNMENT-MANAGEMENT">
        <p className="text-sm">Admin access is required for Assignment Management.</p>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen w-full ${AM.pageBg} ${AM.text} px-6 py-6 md:px-8 md:py-8`}
      data-ui="PAGE-ASSIGNMENT-MANAGEMENT"
    >
      <div className="w-full max-w-none space-y-8">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-800 mb-2">Assignment Management</h1>
            <p className="text-slate-600">
              Track and manage all student assignments
            </p>
          </div>
          <button
            type="button"
            className={AM.btnPrimary}
            data-ui="BTN-ASSIGN-WORK-OPEN"
            onClick={() => setAssignOpen(true)}
          >
            <Plus className="w-5 h-5" />
            Assign Work
          </button>
        </header>

        {error && (
          <p
            className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3"
            data-ui="MSG-ASSIGNMENT-PAGE-ERROR"
          >
            {error}
          </p>
        )}

        <AssignmentOverviewPanel overview={overview} loading={loading} />

        <AssignmentListPanel
          rows={rows}
          students={students}
          classOptions={classOptions}
          filterType={filterType}
          filterStatus={filterStatus}
          filterStudent={filterStudent}
          filterClass={filterClass}
          searchQuery={searchQuery}
          sortBy={sortBy}
          sortOrder={sortOrder}
          loading={loading}
          onFilterType={setFilterType}
          onFilterStatus={setFilterStatus}
          onFilterStudent={setFilterStudent}
          onFilterClass={setFilterClass}
          onSearchQuery={setSearchQuery}
          onSortBy={setSortBy}
          onSortOrder={setSortOrder}
        />
      </div>

      <AssignWizard
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        onAssigned={() => {
          refreshAll();
        }}
      />
    </div>
  );
};

export default AssignmentManagement;
