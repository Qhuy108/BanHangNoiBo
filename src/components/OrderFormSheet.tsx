'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { calculateOrderTotal, formatVnd } from '@/lib/pricing';
import { toVnDateTimeLocalInput } from '@/lib/time';
import type { MemberItem, OrderItem, PaymentMethod, SalesChannel } from '@/lib/types';
import { BottomSheet } from './BottomSheet';
import { useAppSession } from './AppShell';
import { SlidingPillTabs } from './lucian/SlidingPillTabs';
import { useToast } from './lucian/ToastProvider';

function getDefaultScheduledInput(): string {
  const oneHourLater = new Date(Date.now() + 60 * 60 * 1000);
  const roundedMs = Math.ceil(oneHourLater.getTime() / (15 * 60 * 1000)) * (15 * 60 * 1000);
  return toVnDateTimeLocalInput(new Date(roundedMs));
}

interface OrderFormSheetProps {
  open: boolean;
  onClose: () => void;
  currentUser: MemberItem;
  members: MemberItem[];
  onCreated: (createdOrder?: OrderItem) => void;
}

export function OrderFormSheet({
  open,
  onClose,
  currentUser,
  members,
  onCreated,
}: OrderFormSheetProps) {
  const { trackOrderMutation } = useAppSession();
  const { showToast } = useToast();
  const [mode, setMode] = useState<'SCHEDULED' | 'DIRECT'>('SCHEDULED');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [channel, setChannel] = useState<Exclude<SalesChannel, 'DIRECT'>>('FACEBOOK');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [scheduledAt, setScheduledAt] = useState(getDefaultScheduledInput);
  const [quantity, setQuantity] = useState(1);
  const [quantityText, setQuantityText] = useState('1');
  const [totalAmount, setTotalAmount] = useState(15000);
  const [totalAmountText, setTotalAmountText] = useState('15000');
  const [manualPrice, setManualPrice] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [assigneeId, setAssigneeId] = useState(currentUser.id);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const openSessionRef = useRef(0);

  useEffect(() => {
    if (open) {
      openSessionRef.current += 1;
      submittingRef.current = false;
      setSubmitting(false);
      setMode('SCHEDULED');
      setCustomerName('');
      setCustomerPhone('');
      setChannel('FACEBOOK');
      setDeliveryAddress('');
      setScheduledAt(getDefaultScheduledInput());
      setQuantity(1);
      setQuantityText('1');
      setTotalAmount(15000);
      setTotalAmountText('15000');
      setManualPrice(false);
      setPaymentMethod('COD');
      setAssigneeId(currentUser.id);
      setNote('');
      setError('');
    } else {
      openSessionRef.current += 1;
    }
  }, [open, currentUser.id]);

  function updateQuantity(next: number) {
    const safeQty = Math.max(1, Math.min(100000, Math.floor(next) || 1));
    setQuantity(safeQty);
    setQuantityText(String(safeQty));
    if (!manualPrice) {
      const nextTotal = calculateOrderTotal(safeQty);
      setTotalAmount(nextTotal);
      setTotalAmountText(String(nextTotal));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submittingRef.current) {
      return;
    }
    const session = openSessionRef.current;
    submittingRef.current = true;
    setError('');
    setSubmitting(true);

    try {
      const payload =
        mode === 'DIRECT'
          ? {
              mode: 'DIRECT',
              customerName: customerName.trim() || 'Khách lẻ',
              customerPhone: customerPhone.trim() || null,
              quantity,
              totalAmount,
              paymentMethod,
              note: note.trim() || null,
              ...(currentUser.role === 'LEADER' ? { assigneeId } : {}),
            }
          : {
              mode: 'SCHEDULED',
              customerName,
              customerPhone: customerPhone.trim() || null,
              channel,
              deliveryAddress,
              scheduledAt,
              quantity,
              totalAmount,
              paymentMethod,
              note: note.trim() || null,
              ...(currentUser.role === 'LEADER' ? { assigneeId } : {}),
            };

      const res = await trackOrderMutation(
        fetch('/api/orders', {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (openSessionRef.current === session) {
          setError(data.error || 'Không thể lưu đơn hàng.');
        }
        return;
      }

      showToast(
        mode === 'DIRECT' ? 'Đã lưu đơn bán trực tiếp' : 'Đã tạo đơn hẹn giao mới',
      );
      onCreated(data.order as OrderItem | undefined);
      if (openSessionRef.current === session) {
        onClose();
      }
    } catch {
      if (openSessionRef.current === session) {
        setError('Lỗi kết nối máy chủ.');
      }
    } finally {
      if (openSessionRef.current === session) {
        submittingRef.current = false;
        setSubmitting(false);
      }
    }
  }

  return (
    <BottomSheet open={open} title="Tạo đơn hàng mới" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <SlidingPillTabs
          ariaLabel="Chọn chế độ tạo đơn"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'SCHEDULED', label: 'Giao hẹn (Social)' },
            { value: 'DIRECT', label: 'Bán trực tiếp' },
          ]}
        />

        {/* Số lượng nhanh & Tổng tiền */}
        <div className="space-y-3 rounded-2xl bg-[#F5F7FB] p-3.5 ring-1 ring-slate-900/5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-600">Số lượng nhanh</span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 5].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setManualPrice(false);
                    setQuantity(preset);
                    setQuantityText(String(preset));
                    const nextTotal = calculateOrderTotal(preset);
                    setTotalAmount(nextTotal);
                    setTotalAmountText(String(nextTotal));
                  }}
                  className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 text-sm font-bold transition ${
                    quantity === preset
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-800 ring-1 ring-slate-900/10'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Giảm số lượng"
                onClick={() => updateQuantity(quantity - 1)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-800 ring-1 ring-slate-900/10"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                type="text"
                inputMode="numeric"
                value={quantityText}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  setQuantityText(digits);
                  if (digits) {
                    const parsed = Math.max(1, Math.min(100000, Number(digits)));
                    setQuantity(parsed);
                    if (!manualPrice) {
                      const nextTotal = calculateOrderTotal(parsed);
                      setTotalAmount(nextTotal);
                      setTotalAmountText(String(nextTotal));
                    }
                  }
                }}
                onBlur={() => updateQuantity(Number(quantityText))}
                aria-label="Số lượng"
                className="min-h-[44px] w-16 rounded-2xl border border-slate-200 bg-white text-center text-base font-bold"
              />
              <button
                type="button"
                aria-label="Tăng số lượng"
                onClick={() => updateQuantity(quantity + 1)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-800 ring-1 ring-slate-900/10"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="min-w-0 flex-1 text-right">
              <label htmlFor="order-total" className="block text-[11px] font-semibold text-slate-500">
                Tổng tiền (gợi ý {formatVnd(calculateOrderTotal(quantity))})
              </label>
              <input
                id="order-total"
                type="text"
                inputMode="numeric"
                value={totalAmountText}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  setManualPrice(true);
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
                className="mt-0.5 min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3 text-right text-base font-extrabold text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Thanh toán */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPaymentMethod('COD')}
            className={`min-h-[44px] rounded-full px-3 text-xs font-bold transition ${
              paymentMethod === 'COD'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'bg-[#F5F7FB] text-slate-700 ring-1 ring-slate-900/5'
            }`}
          >
            Thu COD (Giao thu)
          </button>
          <button
            type="button"
            onClick={() => setPaymentMethod('TRANSFER')}
            className={`min-h-[44px] rounded-full px-3 text-xs font-bold transition ${
              paymentMethod === 'TRANSFER'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-[#F5F7FB] text-slate-700 ring-1 ring-slate-900/5'
            }`}
          >
            Đã chuyển khoản
          </button>
        </div>

        {/* Thông tin khách hàng */}
        <div className="space-y-3">
          <div>
            <label htmlFor="order-name" className="mb-1 block text-xs font-bold text-slate-600">
              Tên khách hàng {mode === 'DIRECT' ? '(tùy chọn)' : '*'}
            </label>
            <input
              id="order-name"
              type="text"
              required={mode === 'SCHEDULED'}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={mode === 'DIRECT' ? 'Khách lẻ' : 'VD: Chị Lan'}
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-base outline-none focus:border-slate-900 focus:bg-white"
            />
          </div>

          {mode === 'SCHEDULED' ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {(['FACEBOOK', 'TIKTOK', 'ZALO'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChannel(ch)}
                    className={`min-h-[44px] rounded-full text-xs font-bold transition ${
                      channel === ch
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-[#F5F7FB] text-slate-700 ring-1 ring-slate-900/5'
                    }`}
                  >
                    {ch === 'FACEBOOK' ? 'Facebook' : ch === 'TIKTOK' ? 'TikTok' : 'Zalo'}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="order-address" className="mb-1 block text-xs font-bold text-slate-600">
                  Địa điểm hẹn giao *
                </label>
                <input
                  id="order-address"
                  type="text"
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="VD: Cổng B KTX khu A"
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-base outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="order-time" className="mb-1 block text-xs font-bold text-slate-600">
                  Giờ hẹn giao (Giờ VN) *
                </label>
                <input
                  id="order-time"
                  type="datetime-local"
                  required
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-base outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
            </>
          ) : null}

          <div>
            <label htmlFor="order-phone" className="mb-1 block text-xs font-bold text-slate-600">
              Số điện thoại (tùy chọn)
            </label>
            <input
              id="order-phone"
              type="tel"
              inputMode="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="090xxxxxxx"
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-base outline-none focus:border-slate-900 focus:bg-white"
            />
          </div>

          {currentUser.role === 'LEADER' ? (
            <div>
              <label htmlFor="order-assignee" className="mb-1 block text-xs font-bold text-slate-600">
                Thành viên phụ trách
              </label>
              <select
                id="order-assignee"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-base outline-none focus:border-slate-900 focus:bg-white"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label htmlFor="order-note" className="mb-1 block text-xs font-bold text-slate-600">
              Ghi chú
            </label>
            <input
              id="order-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Gọi trước 10p, thối tiền..."
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-base outline-none focus:border-slate-900 focus:bg-white"
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="rounded-2xl bg-rose-50 px-3.5 py-2 text-sm font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[50px] w-full rounded-full bg-slate-900 px-4 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-60"
        >
          {submitting
            ? 'Đang lưu...'
            : mode === 'DIRECT'
              ? 'Lưu đơn bán trực tiếp'
              : 'Lưu đơn hẹn giao'}
        </button>
      </form>
    </BottomSheet>
  );
}
