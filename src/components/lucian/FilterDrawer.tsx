/* Lucian UX/UI Prompt #305 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#305 */
'use client';

import { useEffect, useRef } from 'react';
import type { MemberItem } from '@/lib/types';
import './lucian-305.css';

export interface OrderFilterValues {
  assigneeId: string;
  paymentMethod: string;
  status: string;
  channel: string;
  dateFrom: string;
  dateTo: string;
}

interface FilterDrawerProps {
  open: boolean;
  onClose: () => void;
  draft: OrderFilterValues;
  members: MemberItem[];
  previewCount: number | null;
  loadingCount: boolean;
  onDraftChange: (patch: Partial<OrderFilterValues>) => void;
  onReset: () => void;
  onApply: () => void;
}

export function FilterDrawer({
  open,
  onClose,
  draft,
  members,
  previewCount,
  loadingCount,
  onDraftChange,
  onReset,
  onApply,
}: FilterDrawerProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.inert = !open;
  }, [open]);

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!open || !sheet) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const getFocusables = () =>
      Array.from(
        sheet.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );

    const first = getFocusables()[0] ?? sheet;
    first.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = getFocusables();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus({ preventScroll: true });
      }
    };
  }, [open]);

  const count = previewCount ?? 0;

  return (
    <div className="ux">
      <div
        className={`u305-ov ${open ? 'is-open' : ''}`}
        aria-hidden={!open}
        onClick={onClose}
      />

      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label="Lọc danh sách đơn hàng"
        aria-hidden={!open}
        tabIndex={-1}
        className={`u305-sh ${open ? 'is-open' : ''}`}
      >
        <div className="u305-gr" aria-hidden="true" />
        <header>
          <span>Lọc đơn hàng</span>
          <button type="button" onClick={onReset} className="u305-rs">
            Đặt lại
          </button>
        </header>

        <h5 className="u305-h">Thành viên phụ trách</h5>
        <div className="u305-pills">
          <button
            type="button"
            aria-pressed={draft.assigneeId === ''}
            onClick={() => onDraftChange({ assigneeId: '' })}
            className="u305-sw"
          >
            Tất cả
          </button>
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={draft.assigneeId === m.id}
              onClick={() =>
                onDraftChange({ assigneeId: draft.assigneeId === m.id ? '' : m.id })
              }
              className="u305-sw"
            >
              {m.name}
            </button>
          ))}
        </div>

        <h5 className="u305-h">Thanh toán</h5>
        <div className="u305-pills">
          {(
            [
              ['', 'Tất cả'],
              ['TRANSFER', 'Đã chuyển khoản'],
              ['COD', 'Thu COD'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val || 'all'}
              type="button"
              aria-pressed={draft.paymentMethod === val}
              onClick={() =>
                onDraftChange({
                  paymentMethod: draft.paymentMethod === val ? '' : val,
                })
              }
              className="u305-sw"
            >
              {label}
            </button>
          ))}
        </div>

        <h5 className="u305-h">Trạng thái</h5>
        <div className="u305-pills">
          {(
            [
              ['', 'Tất cả'],
              ['PENDING', 'Chưa giao'],
              ['DELIVERED', 'Đã giao'],
              ['CANCELLED', 'Đã hủy'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val || 'all'}
              type="button"
              aria-pressed={draft.status === val}
              onClick={() =>
                onDraftChange({ status: draft.status === val ? '' : val })
              }
              className="u305-sw"
            >
              {label}
            </button>
          ))}
        </div>

        <h5 className="u305-h">Kênh bán</h5>
        <div className="u305-pills">
          {(
            [
              ['', 'Tất cả'],
              ['FACEBOOK', 'Facebook'],
              ['TIKTOK', 'TikTok'],
              ['ZALO', 'Zalo'],
              ['DIRECT', 'Chào trực tiếp'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val || 'all'}
              type="button"
              aria-pressed={draft.channel === val}
              onClick={() =>
                onDraftChange({ channel: draft.channel === val ? '' : val })
              }
              className="u305-sw"
            >
              {label}
            </button>
          ))}
        </div>

        <h5 className="u305-h">Khoảng ngày tạo đơn</h5>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <input
            type="date"
            aria-label="Từ ngày"
            value={draft.dateFrom}
            onChange={(e) => onDraftChange({ dateFrom: e.target.value })}
            className="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
          />
          <span className="text-xs text-slate-400">→</span>
          <input
            type="date"
            aria-label="Đến ngày"
            value={draft.dateTo}
            onChange={(e) => onDraftChange({ dateTo: e.target.value })}
            className="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
          />
        </div>

        <button
          type="button"
          disabled={!loadingCount && previewCount === 0}
          onClick={onApply}
          className="u305-ap"
        >
          {loadingCount ? (
            'Đang đếm đơn...'
          ) : previewCount === null ? (
            'Áp dụng bộ lọc'
          ) : count > 0 ? (
            <>
              Hiện <b key={count} className="is-roll">{count}</b> đơn hàng
            </>
          ) : (
            'Không có đơn hàng khớp'
          )}
        </button>
      </div>
    </div>
  );
}
