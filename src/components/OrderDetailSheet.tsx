'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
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
import { BottomSheet } from './BottomSheet';

interface OrderDetailSheetProps {
  order: OrderItem | null;
  currentUser: MemberItem;
  onClose: () => void;
  onUpdated: () => void;
}

export function OrderDetailSheet({
  order,
  currentUser,
  onClose,
  onUpdated,
}: OrderDetailSheetProps) {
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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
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
      setConfirmDelete(false);
      setError('');
    }
  }, [order]);

  const editable = order ? canModifyOrder(currentUser, order) : false;
  const deletable = canDeleteOrder(currentUser);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!order || !editable) return;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PATCH',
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
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Không thể cập nhật đơn hàng.');
        return;
      }
      onUpdated();
      onClose();
    } catch {
      setError('Lỗi kết nối máy chủ.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!order || !deletable) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/orders/${order.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Không thể xóa đơn hàng.');
        return;
      }
      onUpdated();
      onClose();
    } catch {
      setError('Lỗi kết nối máy chủ.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet open={Boolean(order)} title="Chi tiết đơn hàng" onClose={onClose}>
      {order ? (
        <>
          <div className="mb-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
        <p>
          Phụ trách: <strong className="text-slate-900">{order.assignee.name}</strong> · Tạo lúc:{' '}
          {formatVnDateTime(new Date(order.createdAt))}
        </p>
        {order.deliveredAt ? (
          <p className="text-emerald-700">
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
          <label className="mb-1 block text-xs font-semibold text-slate-600">Trạng thái</label>
          <div className="grid grid-cols-3 gap-2">
            {(['PENDING', 'DELIVERED', 'CANCELLED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                disabled={!editable}
                onClick={() => setStatus(st)}
                className={`min-h-[44px] rounded-xl border text-xs font-bold disabled:opacity-60 ${
                  status === st
                    ? st === 'DELIVERED'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : st === 'CANCELLED'
                        ? 'border-rose-500 bg-rose-50 text-rose-800'
                        : 'border-amber-500 bg-amber-50 text-amber-800'
                    : 'border-slate-300 bg-white text-slate-700'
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
            className={`min-h-[44px] rounded-xl border text-xs font-bold disabled:opacity-60 ${
              paymentMethod === 'COD'
                ? 'border-orange-500 bg-orange-50 text-orange-800'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            Thu COD
          </button>
          <button
            type="button"
            disabled={!editable}
            onClick={() => setPaymentMethod('TRANSFER')}
            className={`min-h-[44px] rounded-xl border text-xs font-bold disabled:opacity-60 ${
              paymentMethod === 'TRANSFER'
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            Đã chuyển khoản
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Tên khách hàng</label>
          <input
            type="text"
            disabled={!editable}
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm disabled:bg-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">SĐT</label>
            <input
              type="tel"
              disabled={!editable}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Kênh bán</label>
            <select
              disabled={!editable}
              value={channel}
              onChange={(e) => setChannel(e.target.value as SalesChannel)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100"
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
            <label className="mb-1 block text-xs font-semibold text-slate-600">Số lượng</label>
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
                const safeQty = quantityText ? Math.max(1, Math.min(100000, Number(quantityText))) : 1;
                setQuantity(safeQty);
                setQuantityText(String(safeQty));
              }}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm font-bold disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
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
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm font-bold text-emerald-700 disabled:bg-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Địa điểm hẹn giao</label>
          <input
            type="text"
            disabled={!editable}
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm disabled:bg-slate-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Giờ hẹn giao (VN)</label>
          <input
            type="datetime-local"
            disabled={!editable}
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm disabled:bg-slate-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Ghi chú</label>
          <input
            type="text"
            disabled={!editable}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm disabled:bg-slate-100"
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        ) : null}

        {editable ? (
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] w-full rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-60"
          >
            {saving ? 'Đang lưu...' : 'Lưu cập nhật'}
          </button>
        ) : null}

        {deletable ? (
          <button
            type="button"
            disabled={saving}
            onClick={handleDelete}
            className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-4 text-sm font-semibold ${
              confirmDelete
                ? 'border-rose-600 bg-rose-600 text-white'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {confirmDelete ? 'Bấm lần nữa để xác nhận XÓA VĨNH VIỄN' : 'Xóa đơn hàng'}
          </button>
        ) : null}
      </form>
        </>
      ) : null}
    </BottomSheet>
  );
}
