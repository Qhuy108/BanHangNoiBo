'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Download, PackageCheck, ShoppingBag, TrendingUp, Wallet } from 'lucide-react';
import { formatVnd } from '@/lib/pricing';
import { getVnDateKey } from '@/lib/time';
import { CHANNEL_LABELS, type DashboardData } from '@/lib/types';

type DatePreset = 'all' | 'today' | '7d' | 'month' | 'custom';

function getPresetDates(preset: DatePreset): { dateFrom: string; dateTo: string } {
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

export function DashboardClient() {
  const [preset, setPreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const loadDashboard = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      const url = params.toString() ? `/api/dashboard?${params.toString()}` : '/api/dashboard';
      const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
      const json = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(json.error || 'Không tải được dữ liệu hiệu suất.');
        return;
      }
      setData(json);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('Lỗi kết nối máy chủ.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    void loadDashboard();
    return () => abortRef.current?.abort();
  }, [loadDashboard]);

  function selectPreset(next: Exclude<DatePreset, 'custom'>) {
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Hiệu suất nhóm</h1>
          <p className="text-xs text-slate-500">Tính theo ngày giao hàng thành công (Giờ VN)</p>
        </div>

        <a
          href="/api/export/orders"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Xuất tất cả (.csv)
        </a>
      </div>

      {/* Bộ lọc thời gian */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'Tất cả'],
              ['today', 'Hôm nay'],
              ['7d', '7 ngày'],
              ['month', 'Tháng này'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => selectPreset(key)}
              className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${
                preset === key
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="Từ ngày giao"
            value={dateFrom}
            onChange={(e) => {
              setPreset('custom');
              setDateFrom(e.target.value);
            }}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs"
          />
          <span className="text-xs text-slate-400">→</span>
          <input
            type="date"
            aria-label="Đến ngày giao"
            value={dateTo}
            onChange={(e) => {
              setPreset('custom');
              setDateTo(e.target.value);
            }}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs"
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      {loading || !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Đang tính toán số liệu...
        </div>
      ) : (
        <>
          {/* 4 thẻ KPI tổng quan */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Doanh thu thành công
              </p>
              <p className="mt-1 text-xl font-extrabold text-emerald-700">
                {formatVnd(data.totals.totalRevenue)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <PackageCheck className="h-4 w-4 text-sky-600" aria-hidden="true" />
                Đơn đã giao
              </p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {data.totals.deliveredOrders} đơn
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <ShoppingBag className="h-4 w-4 text-violet-600" aria-hidden="true" />
                Số lượng bán ra
              </p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {data.totals.totalQuantity} món
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Wallet className="h-4 w-4 text-orange-600" aria-hidden="true" />
                Tổng tiền COD thu
              </p>
              <p className="mt-1 text-xl font-extrabold text-orange-700">
                {formatVnd(data.totals.codCollected)}
              </p>
            </div>
          </div>

          {/* Xếp hạng 4 thành viên */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Award className="h-5 w-5 text-amber-500" aria-hidden="true" />
              Xếp hạng 4 thành viên
            </h2>

            <div className="space-y-3">
              {data.leaderboard.map((member, index) => {
                const widthPct = Math.round((member.totalRevenue / maxMemberRevenue) * 100);
                return (
                  <div key={member.userId} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-bold text-slate-900">
                        #{index + 1} {member.name}
                      </span>
                      <span className="font-extrabold text-emerald-700">
                        {formatVnd(member.totalRevenue)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-600">
                      <span>
                        {member.deliveredOrders} đơn · {member.totalQuantity} món
                      </span>
                      <span>
                        COD đã giữ: <strong className="text-orange-700">{formatVnd(member.codCollected)}</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Thống kê theo kênh bán */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Hiệu quả theo kênh bán</h2>
            <div className="space-y-2.5">
              {data.byChannel.map((row) => {
                const widthPct = Math.round((row.totalRevenue / maxChannelRevenue) * 100);
                return (
                  <div key={row.channel} className="space-y-1">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-semibold text-slate-800">
                        {CHANNEL_LABELS[row.channel]} ({row.deliveredOrders} đơn · {row.totalQuantity} món)
                      </span>
                      <span className="font-bold text-slate-900">{formatVnd(row.totalRevenue)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-sky-500 transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
