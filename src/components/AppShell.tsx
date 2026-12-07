'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import type { MemberItem } from '@/lib/types';
import { FloatingPillNav } from './lucian/FloatingPillNav';
import { ToastProvider } from './lucian/ToastProvider';

const ProfileTeamSheet = dynamic(
  () => import('./ProfileTeamSheet').then((m) => m.ProfileTeamSheet),
  { ssr: false },
);

interface AppSessionContextValue {
  user: MemberItem;
  members: MemberItem[];
  trackOrderMutation: <T>(promise: Promise<T>) => Promise<T>;
  isMutationPending: () => boolean;
  hasRecentMutation: (windowMs?: number) => boolean;
  onMutationSettled: (listener: () => void) => () => void;
}

const AppSessionContext = createContext<AppSessionContextValue | null>(null);

export function useAppSession(): AppSessionContextValue {
  const ctx = useContext(AppSessionContext);
  if (!ctx) {
    throw new Error('useAppSession phải dùng bên trong AppShell');
  }
  return ctx;
}

function getHeaderMeta(pathname: string): { title: string; subtitle: string } {
  if (pathname.startsWith('/orders')) {
    return { title: 'Danh sách đơn', subtitle: 'Tra cứu & lọc theo khách hàng' };
  }
  if (pathname.startsWith('/dashboard')) {
    return { title: 'Hiệu suất nhóm', subtitle: 'Theo ngày giao thành công' };
  }
  if (pathname.startsWith('/chat')) {
    return { title: 'Trợ lý AI', subtitle: 'Hỗ trợ tra cứu & chốt đơn' };
  }
  return { title: 'Cần giao hôm nay', subtitle: 'Lịch hẹn & thao tác nhanh' };
}

function getInitialChar(name: string): string {
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] || name;
  return (last[0] || 'U').toUpperCase();
}

interface AppShellProps {
  initialUser: MemberItem;
  initialMembers: MemberItem[];
  children: ReactNode;
}

export function AppShell({ initialUser, initialMembers, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileMounted, setProfileMounted] = useState(false);
  const header = getHeaderMeta(pathname);

  const pendingCountRef = useRef(0);
  const lastMutationAtRef = useRef(0);
  const listenersRef = useRef(new Set<() => void>());

  const trackOrderMutation = useCallback(async <T,>(promise: Promise<T>): Promise<T> => {
    pendingCountRef.current += 1;
    try {
      return await promise;
    } finally {
      pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
      lastMutationAtRef.current = Date.now();
      for (const listener of listenersRef.current) {
        listener();
      }
    }
  }, []);

  const isMutationPending = useCallback(() => pendingCountRef.current > 0, []);

  const hasRecentMutation = useCallback(
    (windowMs = 1500) => Date.now() - lastMutationAtRef.current < windowMs,
    [],
  );

  const onMutationSettled = useCallback((listener: () => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const contextValue = useMemo<AppSessionContextValue>(
    () => ({
      user: initialUser,
      members: initialMembers,
      trackOrderMutation,
      isMutationPending,
      hasRecentMutation,
      onMutationSettled,
    }),
    [initialUser, initialMembers, trackOrderMutation, isMutationPending, hasRecentMutation, onMutationSettled],
  );

  return (
    <ToastProvider>
      <AppSessionContext.Provider value={contextValue}>
        <div className="app-atmosphere mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
          <header className="flex items-center justify-between gap-3 px-4 pt-5 pb-3">
            <div className="min-w-0">
              <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900">
                {header.title}
              </h1>
              <p className="text-xs font-medium text-slate-500">{header.subtitle}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                setProfileMounted(true);
                setProfileOpen(true);
              }}
              aria-label={`Tài khoản ${initialUser.name}`}
              className="inline-flex h-11 min-w-[44px] items-center gap-2 rounded-full bg-white pr-3.5 pl-1.5 text-sm font-bold text-slate-900 shadow-[0_6px_18px_-10px_rgba(15,23,42,0.28)] ring-1 ring-slate-900/5 transition active:scale-95"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white">
                {getInitialChar(initialUser.name)}
              </span>
              <span className="max-w-[96px] truncate">{initialUser.name}</span>
            </button>
          </header>

          <main className="flex-1 px-4 pt-1 pb-[calc(10rem+env(safe-area-inset-bottom,0px))]">
            {children}
          </main>

          <FloatingPillNav />

          {(profileMounted || profileOpen) && (
            <ProfileTeamSheet
              open={profileOpen}
              onClose={() => setProfileOpen(false)}
              user={initialUser}
              members={initialMembers}
              onUpdated={() => router.refresh()}
            />
          )}
        </div>
      </AppSessionContext.Provider>
    </ToastProvider>
  );
}
