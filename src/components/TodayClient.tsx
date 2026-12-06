'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { classifyDeliveryUrgency } from '@/lib/time';
import type { OrderItem } from '@/lib/types';
import { AlertBanner } from './AlertBanner';
import { useAppSession } from './AppShell';
import { SlidingPillTabs } from './lucian/SlidingPillTabs';
import { useToast } from './lucian/ToastProvider';
import { OrderCard } from './OrderCard';
import { OrderDetailSheet } from './OrderDetailSheet';
import { OrderFormSheet } from './OrderFormSheet';

export function TodayClient() {
  const { user, members } = useAppSession();
  const { showToast } = useToast();
  const [scopeMode, setScopeMode] = useState<'team' | 'mine'>('team');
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
      if (scopeMode === 'mine') {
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
  }, [scopeMode, user.id]);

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
      showToast(`Đã giao đơn ${order.customerName}`);
      await loadOrders();
    } catch {
      setError('Lỗi kết nối máy chủ.');
    } finally {
      setMarkingId(null);
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2.5">
        <div className="flex-1">
          <SlidingPillTabs
            ariaLabel="Chọn phạm vi lịch giao"
            value={scopeMode}
            onChange={setScopeMode}
            options={[
              { value: 'team', label: 'Cả nhóm' },
              { value: 'mine', label: 'Của tôi' },
            ]}
          />
        </div>

        <button
          type="button"
          onClick={() => void loadOrders()}
          aria-label="Làm mới lịch giao"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-slate-800 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/5 transition active:scale-95"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      <AlertBanner overdueCount={overdueCount} upcomingCount={upcomingCount} />

      {error ? (
        <p role="alert" className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="rounded-[24px] bg-white p-6 text-center text-sm text-slate-500 shadow-[0_12px_28px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
          Đang tải lịch giao hôm nay...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-[24px] bg-white p-7 text-center shadow-[0_12px_28px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
          <p className="font-bold text-slate-900">Không còn đơn chờ giao hôm nay</p>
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
        style={{ bottom: 'calc(5.25rem + env(safe-area-inset-bottom, 0px))' }}
        className="fixed right-4 z-20 inline-flex min-h-[50px] items-center gap-2 rounded-full bg-slate-900 px-5 text-sm font-bold text-white shadow-[0_14px_28px_-12px_rgba(15,23,42,0.6)] transition hover:bg-slate-800 active:scale-95"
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
