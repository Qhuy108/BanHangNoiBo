/* Lucian UX/UI Prompt #041 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#041 */
'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Bot, CalendarClock, ClipboardList } from 'lucide-react';
import './lucian-041-pill.css';

const NAV_ITEMS = [
  { href: '/', label: 'Hôm nay', icon: CalendarClock },
  { href: '/orders', label: 'Đơn hàng', icon: ClipboardList },
  { href: '/dashboard', label: 'Hiệu suất', icon: BarChart3 },
  { href: '/chat', label: 'Trợ lý AI', icon: Bot },
] as const;

export function FloatingPillNav() {
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const springRef = useRef({ x: 0, v: 0, target: 0, raf: 0, initialized: false });

  const activeIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((item) =>
      item.href === '/' ? pathname === '/' : pathname.startsWith(item.href),
    ),
  );

  useEffect(() => {
    const bar = barRef.current;
    const targetLi = itemRefs.current[activeIdx];
    if (!bar || !targetLi) return;

    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const liLeft = targetLi.offsetLeft;
    const liWidth = targetLi.offsetWidth;
    const pillWidth = Math.max(54, liWidth - 6);
    const targetX = liLeft + (liWidth - pillWidth) / 2;
    bar.style.setProperty('--w', `${pillWidth}px`);

    const state = springRef.current;
    state.target = targetX;

    if (!state.initialized || rm) {
      state.initialized = true;
      state.x = targetX;
      state.v = 0;
      bar.style.setProperty('--x', `${targetX.toFixed(2)}px`);
      return;
    }

    const step = () => {
      const a = (state.target - state.x) * 0.16 - state.v * 0.42;
      state.v += a;
      state.x += state.v;
      bar.style.setProperty('--x', `${state.x.toFixed(2)}px`);
      if (Math.abs(state.target - state.x) > 0.3 || Math.abs(state.v) > 0.3) {
        state.raf = window.requestAnimationFrame(step);
      } else {
        state.x = state.target;
        state.v = 0;
        bar.style.setProperty('--x', `${state.x.toFixed(2)}px`);
        state.raf = 0;
      }
    };

    if (!state.raf) {
      state.raf = window.requestAnimationFrame(step);
    }

    return () => {
      if (state.raf) {
        window.cancelAnimationFrame(state.raf);
        state.raf = 0;
      }
    };
  }, [activeIdx]);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const targetLi = itemRefs.current[activeIdx];
      if (!targetLi) return;
      const liLeft = targetLi.offsetLeft;
      const liWidth = targetLi.offsetWidth;
      const pillWidth = Math.max(54, liWidth - 6);
      const targetX = liLeft + (liWidth - pillWidth) / 2;
      springRef.current.x = targetX;
      springRef.current.target = targetX;
      springRef.current.v = 0;
      bar.style.setProperty('--w', `${pillWidth}px`);
      bar.style.setProperty('--x', `${targetX.toFixed(2)}px`);
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, [activeIdx]);

  return (
    <nav aria-label="Điều hướng chính" className="ux u041p-wrap">
      <div ref={barRef} className="u041p-bar">
        <span className="u041p-bub" aria-hidden="true" />
        <ul className="u041p-list">
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === activeIdx;
            return (
              <li
                key={item.href}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
              >
                <Link
                  href={item.href}
                  prefetch={true}
                  aria-current={active ? 'page' : undefined}
                  className="u041p-link"
                >
                  <Icon aria-hidden="true" />
                  <span className="u041p-lab">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
