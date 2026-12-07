'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Plus, RefreshCw } from 'lucide-react';
import { belongsInTodayQueue, reconcileTodayOrders, sortTodayOrders } from '@/lib/orders';
import { classifyDeliveryUrgency } from '@/lib/time';
import type { OrderItem } from '@/lib/types';
import { AlertBanner } from './AlertBanner';
import { useAppSession } from './AppShell';
import { SlidingPillTabs } from './lucian/SlidingPillTabs';
import { useToast } from './lucian/ToastProvider';
import { OrderCard } from './OrderCard';

const OrderFormSheet = dynamic(
  () => import('./OrderFormSheet').then((m) => m.OrderFormSheet),
  { ssr: false },
);
const OrderDetailSheet = dynamic(
  () => import('./OrderDetailSheet').then((m) => m.OrderDetailSheet),
  { ssr: false },
);

interface TodayClientProps {
  initialOrders?: OrderItem[];
}

export function TodayClient({ initialOrders = [] }: TodayClientProps) {
  const router = useRouter();
  const {
    user,
    members,
    trackOrderMutation,
    isMutationPending,
    hasRecentMutation,
    onMutationSettled,
  } = useAppSession();
  const { showToast } = useToast();
  const [scopeMode, setScopeMode] = useState<'team' | 'mine'>('team');
  const [allOrders, setAllOrders] = useState<OrderItem[]>(initialOrders);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createMounted, setCreateMounted] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);
  const [detailMounted, setDetailMounted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const abortRef = useRef<AbortController | null>(null);
  const suppressedIdsRef = useRef<Map<string, 'in_flight' | 'done'>>(new Map());
  const recentCreatedRef = useRef<Map<string, { order: OrderItem; expiresAt: number }>>(new Map());

  const cancelInFlightLoad = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setRefreshing(false);
    }
  }, []);

  const applyServerOrders = useCallback((incoming: OrderItem[]) => {
    const nowTime = Date.now();
    const incomingIds = new Set(incoming.map((item) => item.id));
    for (const [id, state] of suppressedIdsRef.current.entries()) {
      if (state === 'done' && !incomingIds.has(id)) {
        suppressedIdsRef.current.delete(id);
      }
    }

    const merged = [...incoming];
    for (const [id, entry] of recentCreatedRef.current.entries()) {
      if (incomingIds.has(id) || entry.expiresAt <= nowTime || suppressedIdsRef.current.has(id)) {
        recentCreatedRef.current.delete(id);
      } else if (belongsInTodayQueue(entry.order)) {
        merged.push(entry.order);
      }
    }

    setAllOrders(sortTodayOrders(reconcileTodayOrders(merged, suppressedIdsRef.current)));
  }, []);

  useEffect(() => {
    applyServerOrders(initialOrders);
  }, [initialOrders, applyServerOrders]);

  const loadOrders = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRefreshing(true);
    setError('');
    try {
      const res = await fetch('/api/orders?scope=today', {
        cache: 'no-store',
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(data.error || 'Không tải được lịch giao hôm nay.');
        return;
      }
      applyServerOrders(data.orders ?? []);
      setNowMs(Date.now());
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('Lỗi kết nối máy chủ.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setRefreshing(false);
      }
    }
  }, [applyServerOrders]);

  useEffect(() => {
    if (isMutationPending() || hasRecentMutation()) {
      void loadOrders();
    }
    const unsub = onMutationSettled(() => {
      void loadOrders();
    });
    return () => {
      unsub();
      abortRef.current?.abort();
    };
  }, [isMutationPending, hasRecentMutation, onMutationSettled, loadOrders]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Lọc Cả nhóm / Của tôi hoàn toàn ở client (0ms, không gọi mạng lại).
  const visibleOrders = useMemo(
    () =>
      scopeMode === 'mine' ? allOrders.filter((o) => o.assigneeId === user.id) : allOrders,
    [allOrders, scopeMode, user.id],
  );

  const { overdueCount, upcomingCount } = useMemo(() => {
    const now = new Date(nowMs);
    let overdue = 0;
    let upcoming = 0;
    for (const o of visibleOrders) {
      const urgency = classifyDeliveryUrgency(o.scheduledAt ? new Date(o.scheduledAt) : null, now);
      if (urgency === 'OVERDUE') overdue += 1;
      else if (urgency === 'UPCOMING') upcoming += 1;
    }
    return { overdueCount: overdue, upcomingCount: upcoming };
  }, [visibleOrders, nowMs]);

  async function handleMarkDelivered(order: OrderItem) {
    if (suppressedIdsRef.current.has(order.id)) {
      return;
    }

    cancelInFlightLoad();
    suppressedIdsRef.current.set(order.id, 'in_flight');
    setError('');
    setAllOrders((prev) => prev.filter((item) => item.id !== order.id));
    showToast(`Đã giao đơn ${order.customerName}`);

    try {
      const res = await trackOrderMutation(
        fetch(`/api/orders/${order.id}`, {
          method: 'PATCH',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'DELIVERED' }),
        }),
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        suppressedIdsRef.current.delete(order.id);
        setAllOrders((prev) =>
          prev.some((item) => item.id === order.id) ? prev : sortTodayOrders([...prev, order]),
        );
        setError(data.error || 'Không thể cập nhật trạng thái.');
        return;
      }
      suppressedIdsRef.current.set(order.id, 'done');
      router.refresh();
    } catch {
      suppressedIdsRef.current.delete(order.id);
      setAllOrders((prev) =>
        prev.some((item) => item.id === order.id) ? prev : sortTodayOrders([...prev, order]),
      );
      setError('Lỗi kết nối máy chủ.');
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
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      <AlertBanner overdueCount={overdueCount} upcomingCount={upcomingCount} />

      {error ? (
        <p role="alert" className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </p>
      ) : null}

      {visibleOrders.length === 0 ? (
        <div className="rounded-[24px] bg-white p-7 text-center shadow-[0_12px_28px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
          <p className="font-bold text-slate-900">Không còn đơn chờ giao hôm nay</p>
          <p className="mt-1 text-sm text-slate-500">
            Bấm nút &ldquo;+ Tạo đơn&rdquo; ở góc dưới để ghi đơn mới trong vài giây.
          </p>
        </div>
      ) : (
        <div className={`space-y-3 transition-opacity ${refreshing ? 'opacity-75' : ''}`}>
          {visibleOrders.map((order, idx) => (
            <div key={order.id} className={idx >= 4 ? 'cv-order-card' : undefined}>
              <OrderCard
                order={order}
                currentUser={user}
                nowMs={nowMs}
                markingId={null}
                onMarkDelivered={handleMarkDelivered}
                onSelect={(item) => {
                  setDetailMounted(true);
                  setSelectedOrder(item);
                }}
              />
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setCreateMounted(true);
          setCreateOpen(true);
        }}
        style={{ bottom: 'calc(5.25rem + env(safe-area-inset-bottom, 0px))' }}
        className="fixed right-4 z-20 inline-flex min-h-[50px] items-center gap-2 rounded-full bg-slate-900 px-5 text-sm font-bold text-white shadow-[0_14px_28px_-12px_rgba(15,23,42,0.6)] transition hover:bg-slate-800 active:scale-95"
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
        Tạo đơn
      </button>

      {(createMounted || createOpen) && (
        <OrderFormSheet
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          currentUser={user}
          members={members}
          onCreated={(createdOrder) => {
            cancelInFlightLoad();
            if (createdOrder) {
              if (belongsInTodayQueue(createdOrder)) {
                recentCreatedRef.current.set(createdOrder.id, {
                  order: createdOrder,
                  expiresAt: Date.now() + 15_000,
                });
                setAllOrders((prev) =>
                  sortTodayOrders([
                    createdOrder,
                    ...prev.filter((item) => item.id !== createdOrder.id),
                  ]),
                );
              }
            } else {
              void loadOrders();
            }
            router.refresh();
          }}
        />
      )}

      {(detailMounted || selectedOrder !== null) && (
        <OrderDetailSheet
          order={selectedOrder}
          currentUser={user}
          onClose={() => setSelectedOrder(null)}
          onUpdated={(updatedOrder) => {
            cancelInFlightLoad();
            if (updatedOrder) {
              if (belongsInTodayQueue(updatedOrder)) {
                suppressedIdsRef.current.delete(updatedOrder.id);
                recentCreatedRef.current.set(updatedOrder.id, {
                  order: updatedOrder,
                  expiresAt: Date.now() + 15_000,
                });
                setAllOrders((prev) =>
                  sortTodayOrders([
                    ...prev.filter((item) => item.id !== updatedOrder.id),
                    updatedOrder,
                  ]),
                );
              } else {
                recentCreatedRef.current.delete(updatedOrder.id);
                suppressedIdsRef.current.set(updatedOrder.id, 'done');
                setAllOrders((prev) => prev.filter((item) => item.id !== updatedOrder.id));
              }
            } else {
              void loadOrders();
            }
            router.refresh();
          }}
          onDeleted={(deletedId) => {
            cancelInFlightLoad();
            recentCreatedRef.current.delete(deletedId);
            suppressedIdsRef.current.set(deletedId, 'done');
            setAllOrders((prev) => prev.filter((item) => item.id !== deletedId));
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
