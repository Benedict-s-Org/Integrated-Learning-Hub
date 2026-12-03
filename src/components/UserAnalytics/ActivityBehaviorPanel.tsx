import { useEffect, useMemo, useState } from 'react';
import { Loader2, Coins, Calendar } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

export type BehaviorRecord = {
  id: string;
  message: string;
  type: 'positive' | 'neutral' | 'negative';
  coin_amount: number;
  created_at: string;
  assigned_at: string | null;
};

export type ActivityBehaviorPanelProps = {
  userId: string;
  pageSize?: number;
  onRecordsLoaded?: (payload: {
    records: BehaviorRecord[];
    totalCount: number;
  }) => void;
};

const PAGE_SIZE_DEFAULT = 50;

function typeBadge(type: BehaviorRecord['type']): string {
  switch (type) {
    case 'positive':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'negative':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function typeLabel(type: BehaviorRecord['type']): string {
  switch (type) {
    case 'positive':
      return 'Positive';
    case 'negative':
      return 'Negative';
    default:
      return 'Neutral';
  }
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function monthBounds(yearMonth: string): { startIso: string; endIso: string } | null {
  if (!yearMonth || yearMonth === 'all') return null;
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return null;
  // HK calendar month: 00:00 HKT day 1 → 23:59:59.999 HKT last day
  const startHk = new Date(Date.UTC(y, m - 1, 1, -8, 0, 0, 0));
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const endHk = new Date(Date.UTC(y, m - 1, lastDay, 15, 59, 59, 999));
  return { startIso: startHk.toISOString(), endIso: endHk.toISOString() };
}

function buildMonthOptions(): { value: string; label: string }[] {
  const options = [{ value: 'all', label: 'All months' }];
  const now = new Date();
  for (let i = 0; i < 18; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const value = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    options.push({ value, label });
  }
  return options;
}

export async function fetchStudentBehaviorPage(opts: {
  userId: string;
  offset: number;
  limit: number;
  yearMonth?: string;
}): Promise<{ rows: BehaviorRecord[]; total: number }> {
  const bounds = monthBounds(opts.yearMonth || 'all');
  let query = (supabase as any)
    .from('student_records')
    .select('id, message, type, coin_amount, created_at, assigned_at', { count: 'exact' })
    .eq('student_id', opts.userId)
    .eq('is_reverted', false)
    .or('is_deleted.is.null,is_deleted.eq.false')
    .or('is_internal.is.null,is_internal.eq.false')
    .order('created_at', { ascending: false })
    .range(opts.offset, opts.offset + opts.limit - 1);

  if (bounds) {
    query = query.gte('created_at', bounds.startIso).lte('created_at', bounds.endIso);
  }

  const { data, error, count } = await query;
  if (error) throw error;
  return {
    rows: (data || []) as BehaviorRecord[],
    total: typeof count === 'number' ? count : (data || []).length,
  };
}

export function ActivityBehaviorPanel({
  userId,
  pageSize = PAGE_SIZE_DEFAULT,
  onRecordsLoaded,
}: ActivityBehaviorPanelProps) {
  const [records, setRecords] = useState<BehaviorRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [yearMonth, setYearMonth] = useState('all');
  const monthOptions = useMemo(() => buildMonthOptions(), []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const { rows, total } = await fetchStudentBehaviorPage({
          userId,
          offset: 0,
          limit: pageSize,
          yearMonth,
        });
        if (cancelled) return;
        setRecords(rows);
        setTotalCount(total);
        onRecordsLoaded?.({ records: rows, totalCount: total });
      } catch (err: any) {
        console.error('[ActivityBehaviorPanel] load failed', err);
        if (cancelled) return;
        setError(err?.message || 'Could not load behavior records.');
        setRecords([]);
        setTotalCount(0);
        onRecordsLoaded?.({ records: [], totalCount: 0 });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
    // onRecordsLoaded is optional notification only; omit from deps to avoid reload loops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, pageSize, yearMonth]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const { rows, total } = await fetchStudentBehaviorPage({
        userId,
        offset: records.length,
        limit: pageSize,
        yearMonth,
      });
      const next = [...records, ...rows];
      setRecords(next);
      setTotalCount(total);
      onRecordsLoaded?.({ records: next, totalCount: total });
    } catch (err: any) {
      console.error('[ActivityBehaviorPanel] load more failed', err);
      setError(err?.message || 'Could not load more behavior records.');
    } finally {
      setLoadingMore(false);
    }
  };

  const hasMore = records.length < totalCount;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-48 space-y-4" data-ui="PANEL-ACTIVITY-BEHAVIOR">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        <p className="text-sm text-slate-500">Loading behavior records...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-ui="PANEL-ACTIVITY-BEHAVIOR">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-slate-500">
          Showing <span className="font-semibold text-slate-700">{records.length}</span>
          {' of '}
          <span className="font-semibold text-slate-700">{totalCount}</span> records
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <Calendar size={14} className="text-slate-400" />
          <select
            data-ui="SELECT-ACTIVITY-BEHAVIOR-MONTH"
            value={yearMonth}
            onChange={(e) => setYearMonth(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <div className="text-center py-8 px-4 text-rose-700 bg-white rounded-xl border border-rose-200 border-dashed">
          {error}
        </div>
      )}

      {!error && records.length === 0 && (
        <div className="text-center py-12 text-slate-500 bg-white rounded-xl border border-slate-200 border-dashed">
          No behavior records found for this student.
        </div>
      )}

      {records.length > 0 && (
        <div className="space-y-3" data-ui="LIST-ACTIVITY-BEHAVIOR">
          {records.map((row) => {
            const when = row.assigned_at || row.created_at;
            const coins = row.coin_amount || 0;
            return (
              <article
                key={row.id}
                className="bg-white border border-slate-200 rounded-xl shadow-sm px-5 py-4 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <h4 className="font-semibold text-slate-800 break-words">{row.message}</h4>
                  <p className="text-xs text-slate-400 mt-1">{formatWhen(when)}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${typeBadge(row.type)}`}
                  >
                    {typeLabel(row.type)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-sm font-bold px-2.5 py-1 rounded-lg ${
                      coins > 0
                        ? 'text-emerald-700 bg-emerald-50'
                        : coins < 0
                          ? 'text-rose-700 bg-rose-50'
                          : 'text-slate-600 bg-slate-100'
                    }`}
                  >
                    <Coins size={14} />
                    {coins > 0 ? `+${coins}` : coins}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            data-ui="BTN-ACTIVITY-BEHAVIOR-LOAD-MORE"
            disabled={loadingMore}
            onClick={() => void loadMore()}
            className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-2"
          >
            {loadingMore && <Loader2 size={14} className="animate-spin" />}
            Load More
          </button>
        </div>
      )}
    </div>
  );
}
