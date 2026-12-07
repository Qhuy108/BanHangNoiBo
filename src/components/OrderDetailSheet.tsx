'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { canDeleteOrder, canModifyOrder } from '@/lib/permissions';
import { calculateOrderTotal, formatVnd } from '@/lib/pricing';
import { formatVnDateTime, toVnDateTimeLocalInput } from '@/lib/time';
import {
  CHANNEL_LABELS,
  STATUS_LABELS,
  type MemberItem,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type SalesChannel,
} from '@/lib/types';
import { useAppSession } from './AppShell';
import { BottomSheet } from './BottomSheet';
import { HoldToDeleteButton } from './lucian/HoldToDeleteButton';
import { useToast } from './lucian/ToastProvider';

interface OrderDetailSheetProps {
  order: OrderItem | null;
  currentUser: MemberItem;
  onClose: () => void;
  onUpdated: (updatedOrder?: OrderItem) => void;
  onDeleted?: (deletedId: string) => void;
}

export function OrderDetailSheet({
  order,
  currentUser,
  onClose,
  onUpdated,
  onDeleted,
}: OrderDetailSheetProps) {
  const { trackOrderMutation } = useAppSession();
  const { showToast } = useToast();
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [channel, setChannel] = useState<SalesChannel>('FACEBOOK');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [quantityText, setQuantityText] = useState('1');
  const [totalAmount, setTotalAmount] = useState(15000);
  const [totalAmountText, setTotalAmountText] = useState('15000');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [status, setStatus] = useState<OrderStatus>('PENDING');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const busyRef = useRef(false);
  const openSessionRef = useRef(0);

  useEffect(() => {
    openSessionRef.current += 1;
    busyRef.current = false;
    setSaving(false);
    setDeleting(false);
    if (order) {
      setCustomerName(order.customerName);
      setCustomerPhone(order.customerPhone ?? '');
      setChannel(order.channel);
      setDeliveryAddress(order.deliveryAddress ?? '');
      setScheduledAt(order.scheduledAt ? toVnDateTimeLocalInput(new Date(order.scheduledAt)) : '');
      setQuantity(order.quantity);
      setQuantityText(String(order.quantity));
      setTotalAmount(order.totalAmount);
      setTotalAmountText(String(order.totalAmount));
      setPaymentMethod(order.paymentMethod);
      setStatus(order.status);
      setNote(order.note ?? '');
      setError('');
    }
  }, [order]);

  const editable = order ? canModifyOrder(currentUser, order) : false;
  const deletable = canDeleteOrder(currentUser);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (busyRef.current || !order || !editable) return;
    const session = openSessionRef.current;
    busyRef.current = true;
    setError('');
    setSaving(true);
    try {
      const res = await trackOrderMutation(
        fetch(`/api/orders/${order.id}`, {
          method: 'PATCH',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName,
            customerPhone: customerPhone.trim() || null,
            channel,
            deliveryAddress: deliveryAddress.trim() || null,
            scheduledAt: scheduledAt || null,
            quantity,
            totalAmount,
            paymentMethod,
            status,
            note: note.trim() || null,
          }),
        }),
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (openSessionRef.current === session) {
          setError(data.error || 'Không thể cập nhật đơn hàng.');
        }
        return;
      }
      showToast('Đã cập nhật đơn hàng');
      onUpdated(data.order as OrderItem | undefined);
      if (openSessionRef.current === session) {
        onClose();
      }
    } catch {
      if (openSessionRef.current === session) {
        setError('Lỗi kết nối máy chủ.');
      }
    } finally {
      if (openSessionRef.current === session) {
        busyRef.current = false;
        setSaving(false);
      }
    }
  }

  async function handleDelete() {
    if (busyRef.current || !order || !deletable) return;
    const session = openSessionRef.current;
    busyRef.current = true;
    setDeleting(true);
    setError('');
    try {
      const res = await trackOrderMutation(
        fetch(`/api/orders/${order.id}`, { method: 'DELETE', keepalive: true }),
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (openSessionRef.current === session) {
          setError(data.error || 'Không thể xóa đơn hàng.');
        }
        return;
      }
      showToast('Đã xóa đơn hàng');
      if (onDeleted) {
        onDeleted(order.id);
      } else {
        onUpdated();
      }
      if (openSessionRef.current === session) {
        onClose();
      }
    } catch {
      if (openSessionRef.current === session) {
        setError('Lỗi kết nối máy chủ.');
      }
    } finally {
      if (openSessionRef.current === session) {
        busyRef.current = false;
        setDeleting(false);
      }
    }
  }

  return (
    <BottomSheet open={Boolean(order)} title="Chi tiết đơn hàng" onClose={onClose}>
      {order ? (
        <>
          <div className="mb-4 rounded-2xl bg-[#F5F7FB] p-3.5 text-xs text-slate-600 ring-1 ring-slate-900/5 space-y-1">
            <p>
              Phụ trách: <strong className="text-slate-900">{order.assignee.name}</strong> · Tạo lúc:{' '}
              {formatVnDateTime(new Date(order.createdAt))}
            </p>
            {order.deliveredAt ? (
              <p className="font-medium text-emerald-700">
                Giao thành công lúc: <strong>{formatVnDateTime(new Date(order.deliveredAt))}</strong>
              </p>
            ) : null}
            {!editable ? (
              <p className="font-semibold text-amber-700">
                Chỉ xem — bạn chỉ sửa được đơn do mình phụ trách.
              </p>
            ) : null}
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Trạng thái</label>
              <div className="grid grid-cols-3 gap-2">
                {(['PENDING', 'DELIVERED', 'CANCELLED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={!editable}
                    onClick={() => setStatus(st)}
                    className={`min-h-[44px] rounded-full text-xs font-bold transition disabled:opacity-60 ${
                      status === st
                        ? st === 'DELIVERED'
                          ? 'bg-emerald-600 text-white'
                          : st === 'CANCELLED'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-white'
                        : 'bg-[#F5F7FB] text-slate-700 ring-1 ring-slate-900/5'
                    }`}
                  >
                    {STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!editable}
                onClick={() => setPaymentMethod('COD')}
                className={`min-h-[44px] rounded-full text-xs font-bold transition disabled:opacity-60 ${
                  paymentMethod === 'COD'
                    ? 'bg-orange-600 text-white'
                    : 'bg-[#F5F7FB] text-slate-700 ring-1 ring-slate-900/5'
                }`}
              >
                Thu COD
              </button>
              <button
                type="button"
                disabled={!editable}
                onClick={() => setPaymentMethod('TRANSFER')}
                className={`min-h-[44px] rounded-full text-xs font-bold transition disabled:opacity-60 ${
                  paymentMethod === 'TRANSFER'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#F5F7FB] text-slate-700 ring-1 ring-slate-900/5'
                }`}
              >
                Đã chuyển khoản
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Tên khách hàng</label>
              <input
                type="text"
                disabled={!editable}
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm disabled:opacity-70"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">SĐT</label>
                <input
                  type="tel"
                  disabled={!editable}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm disabled:opacity-70"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Kênh bán</label>
                <select
                  disabled={!editable}
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as SalesChannel)}
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm disabled:opacity-70"
                >
                  {Object.entries(CHANNEL_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Số lượng</label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={!editable}
                  value={quantityText}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    setQuantityText(digits);
                    if (digits) {
                      const next = Math.max(1, Math.min(100000, Number(digits)));
                      setQuantity(next);
                      const nextTotal = calculateOrderTotal(next);
                      setTotalAmount(nextTotal);
                      setTotalAmountText(String(nextTotal));
                    }
                  }}
                  onBlur={() => {
                    const safeQty = quantityText
                      ? Math.max(1, Math.min(100000, Number(quantityText)))
                      : 1;
                    setQuantity(safeQty);
                    setQuantityText(String(safeQty));
                  }}
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm font-bold disabled:opacity-70"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Tổng tiền ({formatVnd(totalAmount)})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={!editable}
                  value={totalAmountText}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    setTotalAmountText(digits);
                    if (digits) {
                      setTotalAmount(Math.min(2_147_483_647, Number(digits)));
                    }
                  }}
                  onBlur={() => {
                    const safeTotal = totalAmountText
                      ? Math.min(2_147_483_647, Number(totalAmountText))
                      : 0;
                    setTotalAmount(safeTotal);
                    setTotalAmountText(String(safeTotal));
                  }}
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm font-bold text-slate-900 disabled:opacity-70"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Địa điểm hẹn giao</label>
              <input
                type="text"
                disabled={!editable}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm disabled:opacity-70"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Giờ hẹn giao (VN)</label>
              <input
                type="datetime-local"
                disabled={!editable}
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm disabled:opacity-70"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Ghi chú</label>
              <input
                type="text"
                disabled={!editable}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm disabled:opacity-70"
              />
            </div>

            {error ? (
              <p role="alert" className="rounded-2xl bg-rose-50 px-3.5 py-2 text-sm text-rose-700">
                {error}
              </p>
            ) : null}

            {editable ? (
              <button
                type="submit"
                disabled={saving || deleting}
                className="min-h-[50px] w-full rounded-full bg-slate-900 px-4 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : 'Lưu cập nhật'}
              </button>
            ) : null}

            {deletable ? (
              <div className="pt-1">
                <HoldToDeleteButton
                  key={order.id}
                  disabled={saving}
                  busy={deleting}
                  onConfirmDelete={handleDelete}
                  label="Nhấn giữ 1.2s để xóa vĩnh viễn"
                />
              </div>
            ) : null}
          </form>
        </>
      ) : null}
    </BottomSheet>
  );
}
