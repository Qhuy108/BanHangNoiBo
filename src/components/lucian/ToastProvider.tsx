/* Lucian UX/UI Prompt #435 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#435 */
'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import './lucian-435.css';

interface ToastItem {
  id: number;
  message: string;
}

interface ToastContextValue {
  showToast: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast phải dùng bên trong ToastProvider');
  }
  return ctx;
}

const TOAST_LIFE_MS = 3200;
const MAX_TOASTS = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string) => {
      const id = nextIdRef.current++;
      setToasts((prev) => {
        if (prev.length >= MAX_TOASTS) {
          const dropped = prev.slice(0, prev.length - MAX_TOASTS + 1);
          for (const d of dropped) {
            const t = timersRef.current.get(d.id);
            if (t !== undefined) {
              window.clearTimeout(t);
              timersRef.current.delete(d.id);
            }
          }
          return [...prev.slice(prev.length - MAX_TOASTS + 1), { id, message }];
        }
        return [...prev, { id, message }];
      });
      const timer = window.setTimeout(() => dismiss(id), TOAST_LIFE_MS);
      timersRef.current.set(id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timersRef.current;
    return () => {
      map.forEach((timer) => window.clearTimeout(timer));
      map.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="ux u435-host" aria-live="polite" aria-atomic="true">
        {toasts.length > 0 ? (
          <section className="u435-rg" aria-label="Thông báo">
            {toasts.map((toast, idx) => {
              const stackIndex = toasts.length - 1 - idx;
              return (
                <div
                  key={toast.id}
                  style={
                    {
                      '--y': `${-stackIndex * 10}px`,
                      '--s': `${(1 - stackIndex * 0.05).toFixed(3)}`,
                      zIndex: 20 - stackIndex,
                    } as React.CSSProperties
                  }
                  className="u435-t is-in"
                >
                  <span className="u435-ic" aria-hidden="true">
                    <span className="ok">
                      <svg viewBox="0 0 24 24">
                        <path d="m6 12.5 4 4 8-9" />
                      </svg>
                    </span>
                  </span>
                  <span className="u435-tx">{toast.message}</span>
                  <button
                    type="button"
                    aria-label="Đóng thông báo"
                    onClick={() => dismiss(toast.id)}
                    className="u435-x"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                  <span className="u435-pb" aria-hidden="true">
                    <i />
                  </span>
                </div>
              );
            })}
          </section>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}
