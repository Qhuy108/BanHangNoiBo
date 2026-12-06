'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, Bot, CalendarClock, ClipboardList, ShoppingBag, UserCircle2 } from 'lucide-react';
import type { MemberItem } from '@/lib/types';
import { ProfileTeamSheet } from './ProfileTeamSheet';

interface AppSessionContextValue {
  user: MemberItem;
  members: MemberItem[];
}

const AppSessionContext = createContext<AppSessionContextValue | null>(null);

export function useAppSession(): AppSessionContextValue {
  const ctx = useContext(AppSessionContext);
  if (!ctx) {
    throw new Error('useAppSession phải dùng bên trong AppShell');
  }
  return ctx;
}

const NAV_ITEMS = [
  { href: '/', label: 'Hôm nay', icon: CalendarClock },
  { href: '/orders', label: 'Đơn hàng', icon: ClipboardList },
  { href: '/dashboard', label: 'Hiệu suất', icon: BarChart3 },
  { href: '/chat', label: 'Trợ lý AI', icon: Bot },
] as const;

interface AppShellProps {
  initialUser: MemberItem;
  initialMembers: MemberItem[];
  children: ReactNode;
}

export function AppShell({ initialUser, initialMembers, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <AppSessionContext.Provider value={{ user: initialUser, members: initialMembers }}>
      <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col bg-slate-50">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur">
          <Link href="/" className="flex min-h-[44px] items-center gap-2 pr-1">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-base font-bold text-slate-900">Bán Hàng Nội Bộ</span>
          </Link>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100"
          >
            <UserCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span className="max-w-[120px] truncate">{initialUser.name}</span>
          </button>
        </header>

        <main className="flex-1 px-3 pt-3 pb-[calc(9rem+env(safe-area-inset-bottom,0px))] sm:px-4">
          {children}
        </main>

        <nav
          aria-label="Điều hướng chính"
          style={{ paddingBottom: 'max(0.4rem, env(safe-area-inset-bottom, 0px))' }}
          className="fixed inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-3xl flex-wrap border-t border-slate-200 bg-white/95 px-1 pt-1 backdrop-blur"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-semibold transition ${
                  active ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${active ? 'text-emerald-600' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <ProfileTeamSheet
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          user={initialUser}
          members={initialMembers}
          onUpdated={() => router.refresh()}
        />
      </div>
    </AppSessionContext.Provider>
  );
}
