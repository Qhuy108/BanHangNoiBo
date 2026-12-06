/* Lucian UX/UI Prompt #003 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#003 */
'use client';

import { useCallback, useEffect, useRef } from 'react';
import './lucian-003.css';

interface HoldToDeleteButtonProps {
  onConfirmDelete: () => Promise<void> | void;
  disabled?: boolean;
  busy?: boolean;
  label?: string;
}

const HOLD_DURATION_MS = 1200;

export function HoldToDeleteButton({
  onConfirmDelete,
  disabled = false,
  busy = false,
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
  const blockedRef = useRef(disabled || busy);

  useEffect(() => {
    callbackRef.current = onConfirmDelete;
  }, [onConfirmDelete]);

  useEffect(() => {
    blockedRef.current = disabled || busy;
  }, [disabled, busy]);

  const setProgress = useCallback((value: number) => {
    stateRef.current.p = value;
    btnRef.current?.style.setProperty('--p', value.toFixed(4));
  }, []);

  const tick = useCallback(
    (now: number) => {
      const btn = btnRef.current;
      const state = stateRef.current;
      if (!btn || !btn.isConnected) {
        state.raf = 0;
        return;
      }

      if (blockedRef.current || document.hidden) {
        state.holding = false;
        btn.classList.remove('is-holding');
      }

      const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const dt = Math.min(64, Math.max(0, now - (state.last || now)));
      state.last = now;

      if (state.holding) {
        setProgress(Math.min(1, state.p + dt / HOLD_DURATION_MS));
      } else {
        setProgress(Math.max(0, state.p - dt / (HOLD_DURATION_MS / 2.4)));
      }

      btn.style.setProperty(
        '--shake',
        state.holding && state.p > 0.55 && !rm ? 'running' : 'paused',
      );

      if (state.p >= 1 && state.holding && !blockedRef.current) {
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
    },
    [setProgress],
  );

  const stopHold = useCallback(() => {
    stateRef.current.holding = false;
    btnRef.current?.classList.remove('is-holding');
    if (!stateRef.current.raf && stateRef.current.p > 0) {
      stateRef.current.raf = window.requestAnimationFrame(tick);
    }
  }, [tick]);

  useEffect(() => {
    if (disabled || busy) {
      stopHold();
    }
  }, [disabled, busy, stopHold]);

  useEffect(() => {
    const onBlurOrHide = () => stopHold();
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onBlurOrHide);
    const state = stateRef.current;
    return () => {
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onBlurOrHide);
      if (state.raf) {
        window.cancelAnimationFrame(state.raf);
        state.raf = 0;
      }
      state.holding = false;
      state.finished = false;
      state.last = 0;
      state.p = 0;
    };
  }, [stopHold]);

  function startHold() {
    if (blockedRef.current || stateRef.current.finished || document.hidden) return;
    stateRef.current.holding = true;
    btnRef.current?.classList.add('is-holding');
    if (!stateRef.current.raf) {
      stateRef.current.last = 0;
      stateRef.current.raf = window.requestAnimationFrame(tick);
    }
  }

  const isDisabled = disabled || busy;
  const displayLabel = busy ? 'Đang xóa...' : label;

  return (
    <div className="ux u003-row">
      <button
        ref={btnRef}
        type="button"
        disabled={isDisabled}
        aria-label={displayLabel}
        onPointerDown={(e) => {
          if (e.button !== 0 || isDisabled) return;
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
          {displayLabel}
        </span>
        <span className="u003-lab u003-fill" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4.5 7h15M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7" />
          </svg>
          {displayLabel}
        </span>
      </button>
    </div>
  );
}
