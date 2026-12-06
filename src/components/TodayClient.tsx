'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { classifyDeliveryUrgency } from '@/lib/time';
import type { OrderItem } from '@/lib/types';
import { AlertBanner } from './AlertBanner';
import { useAppSession } from './AppShell';
import { OrderCard } from './OrderCard';
import { OrderDetailSheet } from './OrderDetailSheet';
import { OrderFormSheet } from './OrderFormSheet';

export function TodayClient() {
  const { user, members } = useAppSession();
  const [scopeMine, setScopeMine] = useState(false);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const abortRef = useRef<AbortController | null>(null);

  const loadOrders = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setError('');
    try {
      const params = new URLSearchParams({ scope: 'today' });
      if (scopeMine) {
        params.set('assigneeId', user.id);
      }
      const res = await fetch(`/api/orders?${params.toString()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(data.error || 'Không tải được lịch giao hôm nay.');
        return;
      }
      setOrders(data.orders ?? []);
      setNowMs(Date.now());
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('Lỗi kết nối máy chủ.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [scopeMine, user.id]);

  useEffect(() => {
    setLoading(true);
    void loadOrders();
    return () => abortRef.current?.abort();
  }, [loadOrders]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const { overdueCount, upcomingCount } = useMemo(() => {
    const now = new Date(nowMs);
    let overdue = 0;
    let upcoming = 0;
    for (const o of orders) {
      const urgency = classifyDeliveryUrgency(o.scheduledAt ? new Date(o.scheduledAt) : null, now);
      if (urgency === 'OVERDUE') overdue += 1;
      else if (urgency === 'UPCOMING') upcoming += 1;
    }
    return { overdueCount: overdue, upcomingCount: upcoming };
  }, [orders, nowMs]);

  async function handleMarkDelivered(order: OrderItem) {
    setMarkingId(order.id);
    setError('');
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'DELIVERED' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Không thể cập nhật trạng thái.');
        return;
      }
      await loadOrders();
    } catch {
      setError('Lỗi kết nối máy chủ.');
    } finally {
      setMarkingId(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setScopeMine(false)}
            className={`min-h-[44px] rounded-lg px-3 text-sm font-bold transition ${
              !scopeMine ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Cả nhóm
          </button>
          <button
            type="button"
            onClick={() => setScopeMine(true)}
            className={`min-h-[44px] rounded-lg px-3 text-sm font-bold transition ${
              scopeMine ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Của tôi
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadOrders()}
          aria-label="Làm mới lịch giao"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      <AlertBanner overdueCount={overdueCount} upcomingCount={upcomingCount} />

      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Đang tải lịch giao hôm nay...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="font-semibold text-slate-800">Không còn đơn chờ giao hôm nay</p>
          <p className="mt-1 text-sm text-slate-500">
            Bấm nút &ldquo;+ Tạo đơn&rdquo; ở góc dưới để ghi đơn mới trong vài giây.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              currentUser={user}
              nowMs={nowMs}
              markingId={markingId}
              onMarkDelivered={handleMarkDelivered}
              onSelect={setSelectedOrder}
            />
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => setCreateOpen(true)}
        style={{ bottom: 'calc(4.75rem + env(safe-area-inset-bottom, 0px))' }}
        className="fixed right-4 z-20 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-700 active:scale-95"
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
        Tạo đơn
      </button>

      <OrderFormSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        currentUser={user}
        members={members}
        onCreated={() => void loadOrders()}
      />

      <OrderDetailSheet
        order={selectedOrder}
        currentUser={user}
        onClose={() => setSelectedOrder(null)}
        onUpdated={() => void loadOrders()}
      />
    </div>
  );
}
