/* Lucian UX/UI Prompt #003 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#003 */
'use client';

import { useEffect, useRef } from 'react';
import './lucian-003.css';

interface HoldToDeleteButtonProps {
  onConfirmDelete: () => Promise<void> | void;
  disabled?: boolean;
  label?: string;
}

const HOLD_DURATION_MS = 1200;

export function HoldToDeleteButton({
  onConfirmDelete,
  disabled = false,
  label = 'Giữ để xóa vĩnh viễn đơn hàng',
}: HoldToDeleteButtonProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const stateRef = useRef({
    p: 0,
    raf: 0,
    last: 0,
    holding: false,
    finished: false,
  });
  const callbackRef = useRef(onConfirmDelete);

  useEffect(() => {
    callbackRef.current = onConfirmDelete;
  }, [onConfirmDelete]);

  useEffect(() => {
    const state = stateRef.current;
    return () => {
      if (state.raf) {
        window.cancelAnimationFrame(state.raf);
        state.raf = 0;
      }
      state.holding = false;
      state.p = 0;
    };
  }, []);

  function setProgress(value: number) {
    stateRef.current.p = value;
    btnRef.current?.style.setProperty('--p', value.toFixed(4));
  }

  function tick(now: number) {
    const btn = btnRef.current;
    const state = stateRef.current;
    if (!btn || !btn.isConnected) {
      state.raf = 0;
      return;
    }

    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dt = now - (state.last || now);
    state.last = now;

    if (state.holding) {
      setProgress(Math.min(1, state.p + dt / HOLD_DURATION_MS));
    } else {
      setProgress(Math.max(0, state.p - dt / (HOLD_DURATION_MS / 2.4)));
    }

    btn.style.setProperty('--shake', state.holding && state.p > 0.55 && !rm ? 'running' : 'paused');

    if (state.p >= 1 && state.holding) {
      state.holding = false;
      state.finished = true;
      state.raf = 0;
      state.last = 0;
      btn.classList.remove('is-holding');
      Promise.resolve(callbackRef.current()).finally(() => {
        state.finished = false;
        setProgress(0);
      });
      return;
    }

    if (state.holding || state.p > 0) {
      state.raf = window.requestAnimationFrame(tick);
    } else {
      state.raf = 0;
      state.last = 0;
    }
  }

  function startHold() {
    if (disabled || stateRef.current.finished) return;
    stateRef.current.holding = true;
    btnRef.current?.classList.add('is-holding');
    if (!stateRef.current.raf) {
      stateRef.current.last = 0;
      stateRef.current.raf = window.requestAnimationFrame(tick);
    }
  }

  function stopHold() {
    stateRef.current.holding = false;
    btnRef.current?.classList.remove('is-holding');
    if (!stateRef.current.raf && stateRef.current.p > 0) {
      stateRef.current.raf = window.requestAnimationFrame(tick);
    }
  }

  return (
    <div className="ux u003-row">
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        aria-label={label}
        onPointerDown={(e) => {
          if (e.button !== 0 || disabled) return;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore on browsers lacking pointer capture
          }
          startHold();
        }}
        onPointerUp={stopHold}
        onPointerCancel={stopHold}
        onLostPointerCapture={stopHold}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            if (!e.repeat) startHold();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') stopHold();
        }}
        onBlur={stopHold}
        onClick={(e) => e.preventDefault()}
        className="u003-btn"
      >
        <span className="u003-lab">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4.5 7h15M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7" />
          </svg>
          {disabled ? 'Đang xóa...' : label}
        </span>
        <span className="u003-lab u003-fill" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4.5 7h15M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7" />
          </svg>
          {disabled ? 'Đang xóa...' : label}
        </span>
      </button>
    </div>
  );
}
