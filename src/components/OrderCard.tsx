'use client';

import { CheckCircle2, Clock, MapPin, Phone, User } from 'lucide-react';
import { canModifyOrder } from '@/lib/permissions';
import { formatVnd } from '@/lib/pricing';
import { classifyDeliveryUrgency, formatVnDateTime, formatVnTime } from '@/lib/time';
import {
  CHANNEL_LABELS,
  PAYMENT_LABELS,
  STATUS_LABELS,
  type MemberItem,
  type OrderItem,
} from '@/lib/types';

function sanitizeTelHref(phone: string | null): string | null {
  if (!phone) return null;
  const cleaned = phone.trim().replace(/[^\d+]/g, '');
  if (!/\d{3,}/.test(cleaned)) return null;
  return `tel:${cleaned}`;
}

interface OrderCardProps {
  order: OrderItem;
  currentUser: MemberItem;
  nowMs: number;
  markingId: string | null;
  onMarkDelivered: (order: OrderItem) => void;
  onSelect: (order: OrderItem) => void;
}

export function OrderCard({
  order,
  currentUser,
  nowMs,
  markingId,
  onMarkDelivered,
  onSelect,
}: OrderCardProps) {
  const scheduledDate = order.scheduledAt ? new Date(order.scheduledAt) : null;
  const urgency =
    order.status === 'PENDING' ? classifyDeliveryUrgency(scheduledDate, new Date(nowMs)) : 'NORMAL';

  const borderClass =
    urgency === 'OVERDUE'
      ? 'border-rose-400 bg-rose-50/40'
      : urgency === 'UPCOMING'
        ? 'border-amber-400 bg-amber-50/40'
        : 'border-slate-200 bg-white';

  const telHref = sanitizeTelHref(order.customerPhone);
  const canEdit = canModifyOrder(currentUser, order);
  const mapsUrl = order.deliveryAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.deliveryAddress)}`
    : null;

  return (
    <article className={`rounded-2xl border p-3.5 shadow-xs transition ${borderClass}`}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(order)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(order);
          }
        }}
        className="cursor-pointer space-y-2 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {scheduledDate ? (
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${
                  urgency === 'OVERDUE'
                    ? 'bg-rose-600 text-white'
                    : urgency === 'UPCOMING'
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-800'
                }`}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {urgency === 'OVERDUE' ? 'Quá hạn ' : urgency === 'UPCOMING' ? 'Sắp giao ' : ''}
                {formatVnTime(scheduledDate)}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                {formatVnDateTime(new Date(order.createdAt))}
              </span>
            )}

            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
              {CHANNEL_LABELS[order.channel]}
            </span>

            {order.status !== 'PENDING' ? (
              <span
                className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${
                  order.status === 'DELIVERED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {STATUS_LABELS[order.status]}
              </span>
            ) : null}
          </div>

          <span
            className={`rounded-lg px-2 py-0.5 text-xs font-bold ${
              order.paymentMethod === 'TRANSFER'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-orange-100 text-orange-800'
            }`}
          >
            {PAYMENT_LABELS[order.paymentMethod]}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">{order.customerName}</h3>
          <p className="shrink-0 text-base font-extrabold text-emerald-700">
            {order.quantity} món · {formatVnd(order.totalAmount)}
          </p>
        </div>

        {order.deliveryAddress ? (
          <p className="flex items-start gap-1.5 text-sm text-slate-700">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span>{order.deliveryAddress}</span>
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            Phụ trách: <strong className="text-slate-700">{order.assignee.name}</strong>
          </span>
          {order.note ? <span className="text-slate-600">Ghi chú: {order.note}</span> : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5">
        {telHref ? (
          <a
            href={telHref}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Phone className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            {order.customerPhone}
          </a>
        ) : null}

        {mapsUrl ? (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <MapPin className="h-4 w-4 text-sky-600" aria-hidden="true" />
            Chỉ đường
          </a>
        ) : null}

        {order.status === 'PENDING' && canEdit ? (
          <button
            type="button"
            disabled={markingId === order.id}
            onClick={() => onMarkDelivered(order)}
            className="ml-auto inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-xs transition active:scale-[0.98] disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {markingId === order.id ? 'Đang lưu...' : 'Đã giao'}
          </button>
        ) : null}
      </div>
    </article>
  );
}
