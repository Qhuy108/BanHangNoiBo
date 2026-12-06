/* Lucian UX/UI Prompt #047 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#047 */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { formatVnd } from '@/lib/pricing';
import './lucian-047.css';

export interface PeriodOption<T extends string> {
  value: T;
  label: string;
}

interface PeriodSegmentedControlProps<T extends string> {
  options: ReadonlyArray<PeriodOption<T>>;
  value: T | null;
  onChange: (next: T) => void;
  revenue: number;
  subtitle: string;
  loading?: boolean;
}

export function PeriodSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  revenue,
  subtitle,
  loading = false,
}: PeriodSegmentedControlProps<T>) {
  const segRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  const optRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const prevIdxRef = useRef<number | null>(null);
  const shownValRef = useRef(revenue);
  const rafRef = useRef(0);
  const [displayRevenue, setDisplayRevenue] = useState(revenue);

  const activeIdx = value === null ? -1 : options.findIndex((o) => o.value === value);

  const placeKnob = useCallback((idx: number, dir: number) => {
    const seg = segRef.current;
    const knob = knobRef.current;
    const opt = idx >= 0 ? optRefs.current[idx] : null;
    if (!seg || !knob || !opt) return;

    seg.classList.toggle('go-r', dir > 0);
    seg.classList.toggle('go-l', dir < 0);
    knob.style.setProperty('--l', `${opt.offsetLeft}px`);
    knob.style.setProperty('--r', `${Math.max(4, seg.clientWidth - opt.offsetLeft - opt.offsetWidth)}px`);
  }, []);

  useEffect(() => {
    const prevIdx = prevIdxRef.current;
    const dir =
      prevIdx === null || prevIdx < 0 || activeIdx < 0
        ? 0
        : activeIdx > prevIdx
          ? 1
          : activeIdx < prevIdx
            ? -1
            : 0;
    prevIdxRef.current = activeIdx;
    placeKnob(activeIdx, dir);
  }, [activeIdx, placeKnob]);

  useEffect(() => {
    const seg = segRef.current;
    if (!seg || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => placeKnob(activeIdx, 0));
    observer.observe(seg);
    return () => observer.disconnect();
  }, [activeIdx, placeKnob]);

  useEffect(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }

    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (rm) {
      shownValRef.current = revenue;
      setDisplayRevenue(revenue);
      return;
    }

    const from = shownValRef.current;
    const to = revenue;
    if (from === to) {
      setDisplayRevenue(to);
      return;
    }

    let t0 = 0;
    const dur = 750;
    const step = (now: number) => {
      if (!t0) t0 = now;
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 4);
      const current = Math.round(from + (to - from) * e);
      shownValRef.current = current;
      setDisplayRevenue(current);
      if (k < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = 0;
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [revenue]);

  return (
    <div className="ux u047-card">
      <div ref={segRef} className="u047-seg" role="radiogroup" aria-label="Khoảng thời gian thống kê">
        <span
          ref={knobRef}
          className={`u047-knob ${activeIdx < 0 ? 'is-hidden' : ''}`}
          aria-hidden="true"
        />
        {options.map((opt, idx) => {
          const checked = opt.value === value;
          const isFocusable = checked || (activeIdx < 0 && idx === 0);
          return (
            <button
              key={opt.value}
              ref={(el) => {
                optRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={isFocusable ? 0 : -1}
              onClick={() => onChange(opt.value)}
              onKeyDown={(e) => {
                const d =
                  e.key === 'ArrowRight' || e.key === 'ArrowDown'
                    ? 1
                    : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                      ? -1
                      : 0;
                if (!d) return;
                e.preventDefault();
                const nextIdx = (idx + d + options.length) % options.length;
                onChange(options[nextIdx].value);
                optRefs.current[nextIdx]?.focus();
              }}
              className="u047-opt"
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="u047-lab">{subtitle}</div>
      <div className="u047-row" aria-live="polite">
        <span className="u047-num">{loading ? '...' : formatVnd(displayRevenue)}</span>
      </div>
    </div>
  );
}
