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
import { ChannelBadgeIcon } from './ChannelBadgeIcon';

function sanitizeTelHref(phone: string | null): string | null {
  if (!phone) return null;
  const cleaned = phone.trim().replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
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

  const ringClass =
    urgency === 'OVERDUE'
      ? 'ring-2 ring-rose-400/80 bg-white'
      : urgency === 'UPCOMING'
        ? 'ring-2 ring-amber-400/80 bg-white'
        : 'ring-1 ring-slate-900/5 bg-white';

  const telHref = sanitizeTelHref(order.customerPhone);
  const canEdit = canModifyOrder(currentUser, order);
  const mapsUrl = order.deliveryAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.deliveryAddress)}`
    : null;

  return (
    <article
      className={`rounded-[24px] p-4 shadow-[0_12px_28px_-20px_rgba(15,23,42,0.22)] transition ${ringClass}`}
    >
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
        className="flex cursor-pointer items-start gap-3 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <ChannelBadgeIcon channel={order.channel} />

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-bold text-slate-900">
                {order.customerName}
              </h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>{CHANNEL_LABELS[order.channel]}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {scheduledDate ? formatVnTime(scheduledDate) : formatVnDateTime(new Date(order.createdAt))}
                </span>
              </p>
            </div>

            <div className="shrink-0 text-right">
              <p className="text-[15px] font-extrabold text-slate-900">
                {formatVnd(order.totalAmount)}
              </p>
              <span
                className={`mt-0.5 inline-block text-[11px] font-bold ${
                  order.paymentMethod === 'TRANSFER' ? 'text-emerald-600' : 'text-orange-600'
                }`}
              >
                {PAYMENT_LABELS[order.paymentMethod]} · {order.quantity} món
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {urgency === 'OVERDUE' ? (
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                Quá giờ hẹn
              </span>
            ) : urgency === 'UPCOMING' ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                Sắp tới giờ
              </span>
            ) : order.status !== 'PENDING' ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  order.status === 'DELIVERED'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {STATUS_LABELS[order.status]}
              </span>
            ) : null}

            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <User className="h-3 w-3" aria-hidden="true" />
              {order.assignee.name}
            </span>
          </div>

          {order.deliveryAddress ? (
            <p className="flex items-start gap-1.5 text-xs font-medium text-slate-600">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span>{order.deliveryAddress}</span>
            </p>
          ) : null}

          {order.note ? (
            <p className="text-xs text-slate-500">Ghi chú: {order.note}</p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {telHref ? (
          <a
            href={telHref}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#F5F7FB] px-3.5 text-xs font-bold text-slate-800 ring-1 ring-slate-900/5 hover:bg-slate-100"
          >
            <Phone className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Gọi
          </a>
        ) : null}

        {mapsUrl ? (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#F5F7FB] px-3.5 text-xs font-bold text-slate-800 ring-1 ring-slate-900/5 hover:bg-slate-100"
          >
            <MapPin className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            Chỉ đường
          </a>
        ) : null}

        {order.status === 'PENDING' && canEdit ? (
          <button
            type="button"
            disabled={markingId === order.id}
            onClick={() => onMarkDelivered(order)}
            className="ml-auto inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-slate-900 px-4 text-xs font-bold text-white shadow-xs transition active:scale-[0.97] disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            {markingId === order.id ? 'Đang lưu...' : 'Đã giao'}
          </button>
        ) : null}
      </div>
    </article>
  );
}
