'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import type { OrderItem } from '@/lib/types';
import { useAppSession } from './AppShell';
import { OrderCard } from './OrderCard';
import { OrderDetailSheet } from './OrderDetailSheet';
import { OrderFormSheet } from './OrderFormSheet';

export function OrdersClient() {
  const { user, members } = useAppSession();
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [q, setQ] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [status, setStatus] = useState('');
  const [channel, setChannel] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [markingId, setMarkingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const abortRef = useRef<AbortController | null>(null);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (assigneeId) params.set('assigneeId', assigneeId);
    if (paymentMethod) params.set('paymentMethod', paymentMethod);
    if (status) params.set('status', status);
    if (channel) params.set('channel', channel);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    return params.toString();
  }, [q, assigneeId, paymentMethod, status, channel, dateFrom, dateTo]);

  const loadOrders = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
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
  }, [queryString]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOrders();
    }, 180);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [loadOrders]);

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

  function resetFilters() {
    setQ('');
    setAssigneeId('');
    setPaymentMethod('');
    setStatus('');
    setChannel('');
    setDateFrom('');
    setDateTo('');
  }

  const exportUrl = queryString ? `/api/export/orders?${queryString}` : '/api/export/orders';

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            enterKeyHint="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm tên, SĐT, địa chỉ..."
            aria-label="Tìm kiếm đơn hàng"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm outline-none focus:border-emerald-600"
          />
        </div>
        <a
          href={exportUrl}
          aria-label="Xuất CSV theo bộ lọc"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          CSV
        </a>
      </div>

      {/* Bộ lọc gọn cho Mobile */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <select
          aria-label="Lọc theo thành viên"
          value={assigneeId}
          onChange={(e) => setAssigneeId(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
        >
          <option value="">Tất cả thành viên</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Lọc theo thanh toán"
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
        >
          <option value="">Mọi thanh toán</option>
          <option value="TRANSFER">Đã chuyển khoản</option>
          <option value="COD">Thu COD</option>
        </select>

        <select
          aria-label="Lọc theo trạng thái"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
        >
          <option value="">Mọi trạng thái</option>
          <option value="PENDING">Chưa giao</option>
          <option value="DELIVERED">Đã giao</option>
          <option value="CANCELLED">Đã hủy</option>
        </select>

        <select
          aria-label="Lọc theo kênh bán"
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
        >
          <option value="">Tất cả kênh</option>
          <option value="FACEBOOK">Facebook</option>
          <option value="TIKTOK">TikTok</option>
          <option value="ZALO">Zalo</option>
          <option value="DIRECT">Chào trực tiếp</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          aria-label="Từ ngày"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
        />
        <span className="text-xs text-slate-400">→</span>
        <input
          type="date"
          aria-label="Đến ngày"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
        />
        {q || assigneeId || paymentMethod || status || channel || dateFrom || dateTo ? (
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-100 px-3 text-xs font-semibold text-slate-700"
          >
            Xóa lọc
          </button>
        ) : null}
      </div>

      <p className="text-xs font-medium text-slate-500">Tìm thấy {orders.length} đơn hàng</p>

      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Đang tải danh sách đơn...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Không có đơn hàng nào khớp bộ lọc.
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
