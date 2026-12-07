'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Download, PackageCheck, ShoppingBag, Wallet } from 'lucide-react';
import { formatVnd } from '@/lib/pricing';
import { getVnDateKey } from '@/lib/time';
import { CHANNEL_LABELS, type DashboardData } from '@/lib/types';
import { useAppSession } from './AppShell';
import { PeriodSegmentedControl } from './lucian/PeriodSegmentedControl';

type DatePreset = 'all' | 'today' | '7d' | 'month' | 'custom';
type SegmentedPreset = Exclude<DatePreset, 'custom'>;

const PERIOD_OPTIONS: ReadonlyArray<{ value: SegmentedPreset; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày' },
  { value: 'month', label: 'Tháng này' },
];

const PERIOD_SUBTITLES: Record<DatePreset, string> = {
  all: 'Tổng doanh thu giao thành công (từ đầu)',
  today: 'Doanh thu giao thành công hôm nay',
  '7d': 'Doanh thu giao thành công 7 ngày qua',
  month: 'Doanh thu giao thành công tháng này',
  custom: 'Doanh thu giao thành công theo khoảng ngày chọn',
};

function getPresetDates(preset: SegmentedPreset): { dateFrom: string; dateTo: string } {
  const now = new Date();
  const todayKey = getVnDateKey(now);
  if (preset === 'today') {
    return { dateFrom: todayKey, dateTo: todayKey };
  }
  if (preset === '7d') {
    const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    return { dateFrom: getVnDateKey(start), dateTo: todayKey };
  }
  if (preset === 'month') {
    return { dateFrom: `${todayKey.slice(0, 7)}-01`, dateTo: todayKey };
  }
  return { dateFrom: '', dateTo: '' };
}

interface DashboardClientProps {
  initialData: DashboardData;
}

export function DashboardClient({ initialData }: DashboardClientProps) {
  const { isMutationPending, hasRecentMutation, onMutationSettled } = useAppSession();
  const [preset, setPreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [data, setData] = useState<DashboardData>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef(new Map<string, DashboardData>([['|', initialData]]));
  const didMountRef = useRef(false);
  const initialSyncedRef = useRef(false);
  const dateRangeRef = useRef({ dateFrom, dateTo });
  dateRangeRef.current = { dateFrom, dateTo };

  const loadDashboard = useCallback(async (forceRefresh = false) => {
    const currentFrom = dateRangeRef.current.dateFrom;
    const currentTo = dateRangeRef.current.dateTo;
    const cacheKey = `${currentFrom}|${currentTo}`;
    const cached = forceRefresh ? undefined : cacheRef.current.get(cacheKey);
    if (cached) {
      setData(cached);
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(!cached && !forceRefresh);
    setError('');
    try {
      const params = new URLSearchParams();
      if (currentFrom) params.set('dateFrom', currentFrom);
      if (currentTo) params.set('dateTo', currentTo);
      const url = params.toString() ? `/api/dashboard?${params.toString()}` : '/api/dashboard';
      const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
      const json = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(json.error || 'Không tải được dữ liệu hiệu suất.');
        return;
      }
      cacheRef.current.set(cacheKey, json);
      setData(json);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('Lỗi kết nối máy chủ.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }, []);

  // Chỉ xóa cache khi initialData thực sự thay đổi từ router.refresh(), không xóa lúc đổi preset.
  useEffect(() => {
    if (!initialSyncedRef.current) {
      initialSyncedRef.current = true;
      return;
    }
    cacheRef.current.clear();
    cacheRef.current.set('|', initialData);
    if (!dateRangeRef.current.dateFrom && !dateRangeRef.current.dateTo) {
      setData(initialData);
    } else {
      void loadDashboard(true);
    }
  }, [initialData, loadDashboard]);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      if (isMutationPending() || hasRecentMutation()) {
        void loadDashboard(true);
      }
      return;
    }
    void loadDashboard();
  }, [dateFrom, dateTo, loadDashboard, isMutationPending, hasRecentMutation]);

  useEffect(() => {
    const unsub = onMutationSettled(() => {
      cacheRef.current.clear();
      void loadDashboard(true);
    });
    return () => {
      unsub();
      abortRef.current?.abort();
    };
  }, [onMutationSettled, loadDashboard]);

  function selectPreset(next: SegmentedPreset) {
    setPreset(next);
    const range = getPresetDates(next);
    setDateFrom(range.dateFrom);
    setDateTo(range.dateTo);
  }

  const maxMemberRevenue = Math.max(
    1,
    ...(data?.leaderboard.map((m) => m.totalRevenue) ?? [0]),
  );
  const maxChannelRevenue = Math.max(
    1,
    ...(data?.byChannel.map((c) => c.totalRevenue) ?? [0]),
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <a
          href="/api/export/orders"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-slate-900 px-4 text-xs font-bold text-white shadow-[0_8px_20px_-12px_rgba(15,23,42,0.45)] transition hover:bg-slate-800 active:scale-95"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Xuất tất cả (.csv)
        </a>
      </div>

      {/* Period segmented control + Doanh thu chạy đếm mượt (#047) */}
      <PeriodSegmentedControl
        options={PERIOD_OPTIONS}
        value={preset === 'custom' ? null : preset}
        onChange={selectPreset}
        revenue={data?.totals.totalRevenue ?? 0}
        subtitle={PERIOD_SUBTITLES[preset]}
        loading={loading && !data}
      />

      {/* Bộ lọc ngày tùy chọn */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-[20px] bg-white p-2.5 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
        <input
          type="date"
          aria-label="Từ ngày giao"
          value={dateFrom}
          onChange={(e) => {
            setPreset('custom');
            setDateFrom(e.target.value);
          }}
          className="min-h-[44px] w-full min-w-0 rounded-xl bg-[#F5F7FB] px-3 text-xs font-semibold text-slate-800"
        />
        <span className="text-xs font-bold text-slate-400">→</span>
        <input
          type="date"
          aria-label="Đến ngày giao"
          value={dateTo}
          onChange={(e) => {
            setPreset('custom');
            setDateTo(e.target.value);
          }}
          className="min-h-[44px] w-full min-w-0 rounded-xl bg-[#F5F7FB] px-3 text-xs font-semibold text-slate-800"
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      {loading && !data ? (
        <div className="rounded-[24px] bg-white p-6 text-center text-sm text-slate-500 shadow-[0_12px_28px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
          Đang tính toán số liệu...
        </div>
      ) : data ? (
        <>
          {/* 3 thẻ chỉ số phụ */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-[22px] bg-white p-3.5 shadow-[0_10px_24px_-18px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
              <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <PackageCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Đơn giao
              </p>
              <p className="mt-1 text-lg font-extrabold text-slate-900">
                {data.totals.deliveredOrders}
              </p>
            </div>

            <div className="rounded-[22px] bg-white p-3.5 shadow-[0_10px_24px_-18px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
              <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <ShoppingBag className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                Số món
              </p>
              <p className="mt-1 text-lg font-extrabold text-slate-900">
                {data.totals.totalQuantity}
              </p>
            </div>

            <div className="rounded-[22px] bg-white p-3.5 shadow-[0_10px_24px_-18px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
              <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <Wallet className="h-3.5 w-3.5 text-orange-600" aria-hidden="true" />
                Tiền COD
              </p>
              <p className="mt-1 truncate text-base font-extrabold text-orange-600">
                {formatVnd(data.totals.codCollected)}
              </p>
            </div>
          </div>

          {/* Xếp hạng 4 thành viên */}
          <section className="space-y-3.5 rounded-[24px] bg-white p-4 shadow-[0_12px_30px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-slate-900">
              <Award className="h-5 w-5 text-amber-500" aria-hidden="true" />
              Xếp hạng 4 thành viên
            </h2>

            <div className="space-y-3.5">
              {data.leaderboard.map((member, index) => {
                const widthPct = Math.round((member.totalRevenue / maxMemberRevenue) * 100);
                return (
                  <div key={member.userId} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-bold text-slate-900">
                        #{index + 1} {member.name}
                      </span>
                      <span className="font-extrabold text-slate-900">
                        {formatVnd(member.totalRevenue)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EEF2FA]">
                      <div
                        className="h-full rounded-full bg-slate-900 transition-all duration-500"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {member.deliveredOrders} đơn · {member.totalQuantity} món
                      </span>
                      <span>
                        COD đã giữ:{' '}
                        <strong className="text-orange-600">{formatVnd(member.codCollected)}</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Thống kê theo kênh bán */}
          <section className="space-y-3 rounded-[24px] bg-white p-4 shadow-[0_12px_30px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
            <h2 className="text-[15px] font-extrabold text-slate-900">Hiệu quả theo kênh bán</h2>
            <div className="space-y-2.5">
              {data.byChannel.map((row) => {
                const widthPct = Math.round((row.totalRevenue / maxChannelRevenue) * 100);
                return (
                  <div key={row.channel} className="space-y-1">
                    <div className="flex items-baseline justify-between text-xs sm:text-sm">
                      <span className="font-semibold text-slate-700">
                        {CHANNEL_LABELS[row.channel]} ({row.deliveredOrders} đơn · {row.totalQuantity} món)
                      </span>
                      <span className="font-bold text-slate-900">{formatVnd(row.totalRevenue)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF2FA]">
                      <div
                        className="h-full rounded-full bg-[#4F6EF7] transition-all duration-500"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
