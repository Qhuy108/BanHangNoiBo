/* Lucian UX/UI Prompt #039 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#039 */
'use client';

import { useCallback, useEffect, useRef } from 'react';
import './lucian-039.css';

export interface PillTabOption<T extends string> {
  value: T;
  label: string;
}

interface SlidingPillTabsProps<T extends string> {
  options: ReadonlyArray<PillTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}

export function SlidingPillTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SlidingPillTabsProps<T>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const firstMeasureRef = useRef(true);
  const initRafRef = useRef(0);

  const syncPill = useCallback(
    (animate: boolean) => {
      const root = rootRef.current;
      const pill = pillRef.current;
      const activeIdx = options.findIndex((o) => o.value === value);
      const tab = tabRefs.current[activeIdx];
      if (!root || !pill || !tab) return;

      // Đọc layout trước khi ghi style để tránh forced synchronous reflow.
      const left = tab.offsetLeft;
      const width = tab.offsetWidth;

      if (!animate) {
        if (initRafRef.current) {
          window.cancelAnimationFrame(initRafRef.current);
        }
        root.classList.add('is-init');
      }
      pill.style.setProperty('--x', `${left}px`);
      pill.style.setProperty('--w', `${width}px`);
      if (!animate) {
        initRafRef.current = window.requestAnimationFrame(() => {
          root.classList.remove('is-init');
          initRafRef.current = 0;
        });
      }
    },
    [options, value],
  );

  useEffect(() => {
    const animate = !firstMeasureRef.current;
    firstMeasureRef.current = false;
    syncPill(animate);
  }, [syncPill]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === 'undefined') {
      return () => {
        firstMeasureRef.current = true;
      };
    }
    const observer = new ResizeObserver(() => syncPill(false));
    observer.observe(root);
    return () => {
      observer.disconnect();
      if (initRafRef.current) {
        window.cancelAnimationFrame(initRafRef.current);
        initRafRef.current = 0;
      }
      firstMeasureRef.current = true;
    };
  }, [syncPill]);

  return (
    <div ref={rootRef} className="ux u039-tabs" role="tablist" aria-label={ariaLabel}>
      <span ref={pillRef} className="u039-pill" aria-hidden="true" />
      {options.map((opt, idx) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => {
              const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
              if (!dir) return;
              e.preventDefault();
              const nextIdx = (idx + dir + options.length) % options.length;
              onChange(options[nextIdx].value);
              tabRefs.current[nextIdx]?.focus();
            }}
            className="u039-tab"
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
