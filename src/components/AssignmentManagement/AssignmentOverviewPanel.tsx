import React from 'react';
import {
  ClipboardList,
  Clock,
  AlertCircle,
  TrendingUp,
} from 'lucide-react';
import type { AssignmentOverviewPayload } from '@/lib/assignments/fetchAssignmentOverview';
import { AM } from './assignmentUi';

type Props = {
  overview: AssignmentOverviewPayload | null;
  loading?: boolean;
};

export const AssignmentOverviewPanel: React.FC<Props> = ({ overview, loading }) => {
  const total = overview?.total_across_all_types;
  const totalCount = total?.total ?? 0;
  const completed = total?.completed ?? 0;
  const inProgress = total?.in_progress ?? 0;
  const overdue = total?.overdue ?? 0;
  const completionRate = (() => {
    if (!overview || totalCount === 0) return 0;
    const ongoing =
      (overview.spaced_repetition?.ongoing || 0) + (overview.study_plan?.ongoing || 0);
    const base = Math.max(totalCount - ongoing, 0);
    if (base === 0) return 0;
    return Math.round((completed / base) * 1000) / 10;
  })();

  const empty = loading && !overview;

  return (
    <section
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8"
      data-ui="PANEL-ASSIGNMENT-OVERVIEW"
    >
      <div className={`${AM.card} p-6`} data-ui="CARD-ASSIGNMENT-SUMMARY" data-card="total">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-600">Total Assignments</h3>
          <ClipboardList className="text-blue-600" size={24} />
        </div>
        <p className="text-3xl font-bold text-slate-800">{empty ? '—' : totalCount}</p>
        <p className="text-sm text-slate-500 mt-1">
          {empty ? '—' : `${completed} completed`}
        </p>
      </div>

      <div className={`${AM.card} p-6`} data-ui="CARD-ASSIGNMENT-SUMMARY" data-card="progress">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-600">In Progress</h3>
          <Clock className="text-blue-600" size={24} />
        </div>
        <p className="text-3xl font-bold text-slate-800">{empty ? '—' : inProgress}</p>
        {overview && (
          <div className="mt-2 space-y-1">
            <p className="text-xs text-slate-500">Memorization: {overview.memorization?.in_progress ?? 0}</p>
            <p className="text-xs text-slate-500">Spelling: {overview.spelling?.in_progress ?? 0}</p>
            <p className="text-xs text-slate-500">Proofreading: {overview.proofreading?.in_progress ?? 0}</p>
            {overview.spaced_repetition && (
              <p className="text-xs text-slate-500">Spaced Repetition: {overview.spaced_repetition.in_progress}</p>
            )}
          </div>
        )}
      </div>

      <div className={`${AM.card} p-6`} data-ui="CARD-ASSIGNMENT-SUMMARY" data-card="overdue">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-600">Overdue</h3>
          <AlertCircle className="text-red-600" size={24} />
        </div>
        <p className="text-3xl font-bold text-red-600">{empty ? '—' : overdue}</p>
        {overview && (
          <div className="mt-2 space-y-1">
            <p className="text-xs text-slate-500">Memorization: {overview.memorization?.overdue ?? 0}</p>
            <p className="text-xs text-slate-500">Spelling: {overview.spelling?.overdue ?? 0}</p>
            <p className="text-xs text-slate-500">Proofreading: {overview.proofreading?.overdue ?? 0}</p>
            {overview.spaced_repetition && (
              <p className="text-xs text-slate-500">Spaced Repetition: {overview.spaced_repetition.overdue}</p>
            )}
          </div>
        )}
      </div>

      <div className={`${AM.card} p-6`} data-ui="CARD-ASSIGNMENT-SUMMARY" data-card="rate">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-600">Completion Rate</h3>
          <TrendingUp className="text-green-600" size={24} />
        </div>
        <p className="text-3xl font-bold text-slate-800">{empty ? '—' : `${completionRate}%`}</p>
        {overview && (
          <div className="mt-2 space-y-1">
            <p className="text-xs text-slate-500">Memorization: {overview.memorization?.completion_rate ?? 0}%</p>
            <p className="text-xs text-slate-500">Spelling: {overview.spelling?.completion_rate ?? 0}%</p>
            <p className="text-xs text-slate-500">Proofreading: {overview.proofreading?.completion_rate ?? 0}%</p>
            {overview.spaced_repetition && (
              <p className="text-xs text-slate-500">Spaced Repetition: {overview.spaced_repetition.completion_rate}%</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
