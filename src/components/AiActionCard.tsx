'use client';

import { useRef, useState } from 'react';
import { Check, PackageCheck, PlusCircle, X } from 'lucide-react';
import type { PendingAiAction } from '@/lib/ai';
import { formatVnd } from '@/lib/pricing';
import { useAppSession } from './AppShell';

interface AiActionCardProps {
  action: PendingAiAction;
  onConfirmed?: () => void;
}

const CHANNEL_LABELS: Record<string, string> = {
  FACEBOOK: 'Facebook',
  TIKTOK: 'TikTok',
  ZALO: 'Zalo',
  DIRECT: 'Bán trực tiếp',
};

export function AiActionCard({ action, onConfirmed }: AiActionCardProps) {
  const { trackOrderMutation } = useAppSession();
  const [status, setStatus] = useState<'idle' | 'submitting' | 'confirmed' | 'dismissed'>('idle');
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  async function handleConfirm() {
    if (submittingRef.current || status !== 'idle') {
      return;
    }
    submittingRef.current = true;
    setStatus('submitting');
    setError(null);

    try {
      const response = await trackOrderMutation(
        action.type === 'CREATE_ORDER'
          ? fetch('/api/orders', {
              method: 'POST',
              keepalive: true,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(action.payload),
            })
          : fetch(`/api/orders/${encodeURIComponent(action.orderId)}`, {
              method: 'PATCH',
              keepalive: true,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'DELIVERED' }),
            }),
      );

      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(data?.error ?? 'Không thể lưu thao tác. Vui lòng thử lại.');
        submittingRef.current = false;
        setStatus('idle');
        return;
      }

      setStatus('confirmed');
      onConfirmed?.();
    } catch {
      setError('Lỗi kết nối mạng. Vui lòng thử lại.');
      submittingRef.current = false;
      setStatus('idle');
    }
  }

  function handleDismiss() {
    if (submittingRef.current || status !== 'idle') {
      return;
    }
    submittingRef.current = true;
    setError(null);
    setStatus('dismissed');
  }

  const isCreate = action.type === 'CREATE_ORDER';
  const summary = action.summary;

  return (
    <div className="mt-2.5 rounded-[20px] border border-[#4F6EF7]/20 bg-white p-4 shadow-[0_10px_24px_-16px_rgba(79,110,247,0.35)]">
      <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#4F6EF7] uppercase">
        {isCreate ? (
          <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <PackageCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{isCreate ? 'Đề xuất tạo đơn hàng' : 'Đề xuất chốt đã giao'}</span>
      </div>

      <dl className="mt-2.5 space-y-1.5 text-sm text-slate-700">
        <div className="flex justify-between gap-2">
          <dt className="shrink-0 text-slate-500">Khách hàng</dt>
          <dd className="min-w-0 text-right font-semibold break-words text-slate-900 [overflow-wrap:anywhere]">
            {summary.customerName}
            {summary.customerPhone ? ` (${summary.customerPhone})` : ''}
          </dd>
        </div>

        <div className="flex justify-between gap-2">
          <dt className="shrink-0 text-slate-500">Số lượng &amp; tiền</dt>
          <dd className="min-w-0 text-right font-semibold break-words text-slate-900">
            {summary.quantity} món · {formatVnd(summary.totalAmount)} (
            {summary.paymentMethod === 'COD' ? 'COD' : 'Đã CK'})
          </dd>
        </div>

        {isCreate && (
          <div className="flex justify-between gap-2">
            <dt className="shrink-0 text-slate-500">Hình thức</dt>
            <dd className="min-w-0 text-right font-medium break-words text-slate-800">
              {action.summary.mode === 'DIRECT'
                ? 'Bán trực tiếp'
                : `Giao hẹn · ${CHANNEL_LABELS[action.summary.channel] ?? action.summary.channel}`}
            </dd>
          </div>
        )}

        {summary.deliveryAddress && (
          <div className="flex justify-between gap-2">
            <dt className="shrink-0 text-slate-500">Địa chỉ</dt>
            <dd className="min-w-0 text-right break-words text-slate-800 [overflow-wrap:anywhere]">
              {summary.deliveryAddress}
            </dd>
          </div>
        )}

        {summary.scheduledAtText && (
          <div className="flex justify-between gap-2">
            <dt className="shrink-0 text-slate-500">Giờ hẹn</dt>
            <dd className="min-w-0 text-right font-medium text-slate-800">
              {summary.scheduledAtText}
            </dd>
          </div>
        )}

        {isCreate && action.summary.note && (
          <div className="flex justify-between gap-2">
            <dt className="shrink-0 text-slate-500">Ghi chú</dt>
            <dd className="min-w-0 text-right break-words text-slate-800 [overflow-wrap:anywhere]">
              {action.summary.note}
            </dd>
          </div>
        )}

        <div className="flex justify-between gap-2">
          <dt className="shrink-0 text-slate-500">Phụ trách</dt>
          <dd className="min-w-0 text-right font-medium break-words text-slate-800 [overflow-wrap:anywhere]">
            {summary.assigneeName}
          </dd>
        </div>
      </dl>

      {error && (
        <p role="alert" className="mt-2.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      {status === 'confirmed' ? (
        <div className="mt-3 flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-50 px-3 text-sm font-bold text-emerald-700">
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>{isCreate ? 'Đã lưu đơn hàng mới' : 'Đã đánh dấu Đã giao'}</span>
        </div>
      ) : status === 'dismissed' ? (
        <div className="mt-3 flex min-h-[44px] items-center justify-center rounded-2xl bg-slate-100 px-3 text-xs font-semibold text-slate-500">
          Đã bỏ qua đề xuất này
        </div>
      ) : (
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDismiss}
            disabled={status === 'submitting'}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-slate-100 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 active:scale-[0.98] disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Bỏ qua</span>
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={status === 'submitting'}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[#4F6EF7] px-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#415ee0] active:scale-[0.98] disabled:opacity-60"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{status === 'submitting' ? 'Đang lưu...' : 'Xác nhận lưu'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
