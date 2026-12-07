'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Download, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { formatVnd } from '@/lib/pricing';
import { formatVnDateGroupLabel, formatVnTime, getVnDateKey } from '@/lib/time';
import {
  CHANNEL_LABELS,
  PAYMENT_LABELS,
  STATUS_LABELS,
  type OrderItem,
} from '@/lib/types';
import { useAppSession } from './AppShell';
import { ChannelBadgeIcon } from './ChannelBadgeIcon';
import type { OrderFilterValues } from './lucian/FilterDrawer';

const FilterDrawer = dynamic(
  () => import('./lucian/FilterDrawer').then((m) => m.FilterDrawer),
  { ssr: false },
);
const OrderDetailSheet = dynamic(
  () => import('./OrderDetailSheet').then((m) => m.OrderDetailSheet),
  { ssr: false },
);
const OrderFormSheet = dynamic(
  () => import('./OrderFormSheet').then((m) => m.OrderFormSheet),
  { ssr: false },
);

const EMPTY_FILTERS: OrderFilterValues = {
  assigneeId: '',
  paymentMethod: '',
  status: '',
  channel: '',
  dateFrom: '',
  dateTo: '',
};

function buildOrderQuery(q: string, f: OrderFilterValues): string {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (f.assigneeId) params.set('assigneeId', f.assigneeId);
  if (f.paymentMethod) params.set('paymentMethod', f.paymentMethod);
  if (f.status) params.set('status', f.status);
  if (f.channel) params.set('channel', f.channel);
  if (f.dateFrom) params.set('dateFrom', f.dateFrom);
  if (f.dateTo) params.set('dateTo', f.dateTo);
  return params.toString();
}

interface OrdersClientProps {
  initialOrders?: OrderItem[];
}

export function OrdersClient({ initialOrders = [] }: OrdersClientProps) {
  const router = useRouter();
  const { user, members, isMutationPending, hasRecentMutation, onMutationSettled } = useAppSession();
  const [orders, setOrders] = useState<OrderItem[]>(initialOrders);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [q, setQ] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<OrderFilterValues>(EMPTY_FILTERS);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [draftFilters, setDraftFilters] = useState<OrderFilterValues>(EMPTY_FILTERS);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createMounted, setCreateMounted] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);
  const [detailMounted, setDetailMounted] = useState(false);

  const didMountRef = useRef(false);
  const prevQRef = useRef('');
  const listAbortRef = useRef<AbortController | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const suppressedDeletedRef = useRef<Set<string>>(new Set());
  const recentCreatedRef = useRef<Map<string, { order: OrderItem; expiresAt: number }>>(new Map());

  const queryString = useMemo(
    () => buildOrderQuery(q, appliedFilters),
    [q, appliedFilters],
  );

  const applyOrdersList = useCallback((incoming: OrderItem[]) => {
    const nowTime = Date.now();
    const incomingIds = new Set(incoming.map((item) => item.id));
    for (const deletedId of suppressedDeletedRef.current) {
      if (!incomingIds.has(deletedId)) {
        suppressedDeletedRef.current.delete(deletedId);
      }
    }

    const nextList = incoming.filter((item) => !suppressedDeletedRef.current.has(item.id));
    if (!queryString) {
      for (const [id, entry] of recentCreatedRef.current.entries()) {
        if (incomingIds.has(id) || entry.expiresAt <= nowTime || suppressedDeletedRef.current.has(id)) {
          recentCreatedRef.current.delete(id);
        } else {
          nextList.unshift(entry.order);
        }
      }
    }
    setOrders(nextList);
  }, [queryString]);

  useEffect(() => {
    if (!queryString) {
      applyOrdersList(initialOrders);
    }
  }, [initialOrders, queryString, applyOrdersList]);

  const loadOrders = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    setRefreshing(true);
    setError('');
    try {
      const url = queryString ? `/api/orders?${queryString}` : '/api/orders';
      const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(data.error || 'Không tải được danh sách đơn hàng.');
        return;
      }
      applyOrdersList(data.orders ?? []);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('Lỗi kết nối máy chủ.');
    } finally {
      if (listAbortRef.current === controller) {
        listAbortRef.current = null;
        setRefreshing(false);
      }
    }
  }, [queryString, applyOrdersList]);

  useEffect(() => {
    if (isMutationPending() || hasRecentMutation()) {
      void loadOrders();
    }
    return onMutationSettled(() => {
      void loadOrders();
    });
  }, [isMutationPending, hasRecentMutation, onMutationSettled, loadOrders]);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      prevQRef.current = q;
      return;
    }

    const qChanged = prevQRef.current !== q;
    prevQRef.current = q;

    if (!qChanged) {
      void loadOrders();
      return () => {
        listAbortRef.current?.abort();
      };
    }

    const timer = window.setTimeout(() => {
      void loadOrders();
    }, 180);
    return () => {
      window.clearTimeout(timer);
      listAbortRef.current?.abort();
    };
  }, [loadOrders, q]);

  // Đếm trước số đơn khớp chỉ lấy countOnly=1 (không kéo cả danh sách JSON)
  useEffect(() => {
    if (!drawerOpen) {
      setLoadingCount(false);
      return;
    }
    const draftQuery = buildOrderQuery(q, draftFilters);
    if (draftQuery === queryString) {
      setPreviewCount(orders.length);
      setLoadingCount(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      previewAbortRef.current?.abort();
      const controller = new AbortController();
      previewAbortRef.current = controller;
      setLoadingCount(true);
      try {
        const url = draftQuery
          ? `/api/orders?${draftQuery}&countOnly=1`
          : '/api/orders?countOnly=1';
        const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setPreviewCount(null);
          return;
        }
        const data = await res.json().catch(() => null);
        if (controller.signal.aborted) return;
        if (typeof data?.count === 'number') {
          setPreviewCount(data.count);
        } else {
          setPreviewCount(Array.isArray(data?.orders) ? data.orders.length : null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPreviewCount(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoadingCount(false);
        }
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      previewAbortRef.current?.abort();
      setLoadingCount(false);
    };
  }, [drawerOpen, q, draftFilters, queryString, orders.length]);

  const activeChips = useMemo(() => {
    const list: Array<{ key: string; label: string; clear: () => void }> = [];
    if (appliedFilters.assigneeId) {
      const m = members.find((item) => item.id === appliedFilters.assigneeId);
      list.push({
        key: 'assigneeId',
        label: m ? m.name : 'Thành viên',
        clear: () => setAppliedFilters((prev) => ({ ...prev, assigneeId: '' })),
      });
    }
    if (appliedFilters.paymentMethod) {
      list.push({
        key: 'paymentMethod',
        label: PAYMENT_LABELS[appliedFilters.paymentMethod as keyof typeof PAYMENT_LABELS] ?? appliedFilters.paymentMethod,
        clear: () => setAppliedFilters((prev) => ({ ...prev, paymentMethod: '' })),
      });
    }
    if (appliedFilters.status) {
      list.push({
        key: 'status',
        label: STATUS_LABELS[appliedFilters.status as keyof typeof STATUS_LABELS] ?? appliedFilters.status,
        clear: () => setAppliedFilters((prev) => ({ ...prev, status: '' })),
      });
    }
    if (appliedFilters.channel) {
      list.push({
        key: 'channel',
        label: CHANNEL_LABELS[appliedFilters.channel as keyof typeof CHANNEL_LABELS] ?? appliedFilters.channel,
        clear: () => setAppliedFilters((prev) => ({ ...prev, channel: '' })),
      });
    }
    if (appliedFilters.dateFrom || appliedFilters.dateTo) {
      list.push({
        key: 'dateRange',
        label: `${appliedFilters.dateFrom || '...'} → ${appliedFilters.dateTo || '...'}`,
        clear: () => setAppliedFilters((prev) => ({ ...prev, dateFrom: '', dateTo: '' })),
      });
    }
    return list;
  }, [appliedFilters, members]);

  const groupedOrders = useMemo(() => {
    const now = new Date();
    const groups: Array<{ dateKey: string; label: string; items: OrderItem[] }> = [];
    const map = new Map<string, { dateKey: string; label: string; items: OrderItem[] }>();

    for (const order of orders) {
      const created = new Date(order.createdAt);
      const dateKey = getVnDateKey(created);
      let group = map.get(dateKey);
      if (!group) {
        group = {
          dateKey,
          label: formatVnDateGroupLabel(created, now),
          items: [],
        };
        map.set(dateKey, group);
        groups.push(group);
      }
      group.items.push(order);
    }
    return groups;
  }, [orders]);

  const exportUrl = queryString ? `/api/export/orders?${queryString}` : '/api/export/orders';

  return (
    <div className="space-y-3.5">
      {/* Thanh tìm kiếm viên thuốc trắng + nút tròn đen mở bộ lọc giống ảnh mẫu */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            enterKeyHint="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm tên khách, SĐT, địa chỉ..."
            aria-label="Tìm kiếm đơn hàng"
            className="min-h-[48px] w-full rounded-full bg-white pr-4 pl-10 text-sm font-medium text-slate-900 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/5 outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setDraftFilters(appliedFilters);
            setPreviewCount(orders.length);
            setDrawerMounted(true);
            setDrawerOpen(true);
          }}
          aria-label="Mở bộ lọc đơn hàng"
          className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white shadow-[0_10px_22px_-12px_rgba(15,23,42,0.55)] transition active:scale-95"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {activeChips.length > 0 ? (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#4F6EF7] px-1 text-[10px] font-extrabold text-white ring-2 ring-[#F5F7FB]">
              {activeChips.length}
            </span>
          ) : null}
        </button>

        <a
          href={exportUrl}
          aria-label="Xuất CSV theo bộ lọc"
          title="Xuất CSV"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-slate-800 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/5 transition hover:bg-slate-50 active:scale-95"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>

      {/* Chip bộ lọc đang áp dụng (#305) */}
      {activeChips.length > 0 ? (
        <div className="ux u305-ac">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              aria-label={`${chip.label} — gỡ lọc`}
              onClick={chip.clear}
            >
              <span>{chip.label}</span>
              <svg viewBox="0 0 9 9" aria-hidden="true">
                <path
                  d="M1.5 1.5l6 6M7.5 1.5l-6 6"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          ))}
        </div>
      ) : null}

      <p className="px-1 text-xs font-semibold text-slate-500">
        {orders.length} đơn hàng
      </p>

      {error ? (
        <p role="alert" className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      {groupedOrders.length === 0 && !refreshing ? (
        <div className="rounded-[24px] bg-white p-6 text-center text-sm text-slate-500 shadow-[0_12px_28px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
          Không có đơn hàng nào khớp bộ lọc.
        </div>
      ) : groupedOrders.length === 0 ? (
        <div className="rounded-[24px] bg-white p-6 text-center text-sm text-slate-500 shadow-[0_12px_28px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
          Đang tải danh sách đơn...
        </div>
      ) : (
        <div className={`space-y-4 transition-opacity ${refreshing ? 'opacity-70' : ''}`}>
          {groupedOrders.map((group, groupIdx) => (
            <section
              key={group.dateKey}
              className={`overflow-hidden rounded-[24px] bg-white shadow-[0_12px_30px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5 ${groupIdx >= 1 ? 'cv-order-group' : ''}`}
            >
              <h2 className="px-4 pt-3.5 pb-2 text-xs font-bold tracking-wide text-slate-400 uppercase">
                {group.label}
              </h2>

              <ul className="divide-y divide-slate-100">
                {group.items.map((order) => {
                  const statusColor =
                    order.status === 'DELIVERED'
                      ? 'text-emerald-600'
                      : order.status === 'CANCELLED'
                        ? 'text-rose-600'
                        : 'text-orange-600';

                  return (
                    <li key={order.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setDetailMounted(true);
                          setSelectedOrder(order);
                        }}
                        className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50/80 active:bg-slate-100/70"
                      >
                        <ChannelBadgeIcon channel={order.channel} />

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-bold text-slate-900">
                            {order.customerName}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {order.quantity} món · {formatVnTime(new Date(order.createdAt))} ·{' '}
                            <span className="font-medium text-slate-700">{order.assignee.name}</span>
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className={`text-xs font-bold ${statusColor}`}>
                            {STATUS_LABELS[order.status]}
                          </p>
                          <p className="mt-0.5 text-sm font-extrabold text-slate-900">
                            {formatVnd(order.totalAmount)}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-400">
                            {PAYMENT_LABELS[order.paymentMethod]}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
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

      {(drawerMounted || drawerOpen) && (
        <FilterDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          draft={draftFilters}
          members={members}
          previewCount={previewCount}
          loadingCount={loadingCount}
          onDraftChange={(patch) => setDraftFilters((prev) => ({ ...prev, ...patch }))}
          onReset={() => setDraftFilters(EMPTY_FILTERS)}
          onApply={() => {
            setAppliedFilters(draftFilters);
            setDrawerOpen(false);
          }}
        />
      )}

      {(createMounted || createOpen) && (
        <OrderFormSheet
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          currentUser={user}
          members={members}
          onCreated={(createdOrder) => {
            if (listAbortRef.current) {
              listAbortRef.current.abort();
              listAbortRef.current = null;
              setRefreshing(false);
            }
            if (!queryString && createdOrder) {
              recentCreatedRef.current.set(createdOrder.id, {
                order: createdOrder,
                expiresAt: Date.now() + 15_000,
              });
              setOrders((prev) => [
                createdOrder,
                ...prev.filter((item) => item.id !== createdOrder.id),
              ]);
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
            if (listAbortRef.current) {
              listAbortRef.current.abort();
              listAbortRef.current = null;
              setRefreshing(false);
            }
            if (updatedOrder) {
              const hiddenByStatusFilter =
                Boolean(appliedFilters.status) && updatedOrder.status !== appliedFilters.status;
              setOrders((prev) =>
                hiddenByStatusFilter
                  ? prev.filter((item) => item.id !== updatedOrder.id)
                  : prev.map((item) => (item.id === updatedOrder.id ? updatedOrder : item)),
              );
              if (queryString) {
                void loadOrders();
              }
            } else {
              void loadOrders();
            }
            router.refresh();
          }}
          onDeleted={(deletedId) => {
            if (listAbortRef.current) {
              listAbortRef.current.abort();
              listAbortRef.current = null;
              setRefreshing(false);
            }
            recentCreatedRef.current.delete(deletedId);
            suppressedDeletedRef.current.add(deletedId);
            setOrders((prev) => prev.filter((item) => item.id !== deletedId));
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
