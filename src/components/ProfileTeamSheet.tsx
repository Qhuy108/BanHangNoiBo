'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, ShieldCheck, UserCog } from 'lucide-react';
import type { MemberItem } from '@/lib/types';
import { BottomSheet } from './BottomSheet';
import { SlidingPillTabs } from './lucian/SlidingPillTabs';
import { useToast } from './lucian/ToastProvider';

interface ProfileTeamSheetProps {
  open: boolean;
  onClose: () => void;
  user: MemberItem;
  members: MemberItem[];
  onUpdated: () => void;
}

export function ProfileTeamSheet({
  open,
  onClose,
  user,
  members,
  onUpdated,
}: ProfileTeamSheetProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'me' | 'team'>('me');

  // Cá nhân
  const [telegramUsername, setTelegramUsername] = useState(user.telegramUsername ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [meMessage, setMeMessage] = useState('');
  const [meError, setMeError] = useState('');
  const [savingMe, setSavingMe] = useState(false);

  // Quản lý thành viên (chỉ LEADER)
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberTelegram, setMemberTelegram] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [teamMessage, setTeamMessage] = useState('');
  const [teamError, setTeamError] = useState('');
  const [savingTeam, setSavingTeam] = useState(false);

  useEffect(() => {
    if (open) {
      setTelegramUsername(user.telegramUsername ?? '');
      setCurrentPassword('');
      setNewPassword('');
      setMeMessage('');
      setMeError('');
      setEditingMemberId(null);
      setMemberPassword('');
      setTeamMessage('');
      setTeamError('');
      if (user.role !== 'LEADER') {
        setActiveTab('me');
      }
    }
  }, [open, user.telegramUsername, user.role]);

  function startEditMember(m: MemberItem) {
    setEditingMemberId(m.id);
    setMemberName(m.name);
    setMemberEmail(m.email);
    setMemberTelegram(m.telegramUsername ?? '');
    setMemberPassword('');
    setTeamError('');
    setTeamMessage('');
  }

  async function handleSaveMe(e: FormEvent) {
    e.preventDefault();
    setMeError('');
    setMeMessage('');
    setSavingMe(true);
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telegramUsername,
          ...(currentPassword || newPassword ? { currentPassword, newPassword } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMeError(data.error || 'Không thể cập nhật thông tin.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setMeMessage('Đã lưu thông tin cá nhân.');
      showToast('Đã cập nhật thông tin tài khoản');
      onUpdated();
    } catch {
      setMeError('Lỗi kết nối máy chủ.');
    } finally {
      setSavingMe(false);
    }
  }

  async function handleSaveMember(e: FormEvent) {
    e.preventDefault();
    if (!editingMemberId) return;
    setTeamError('');
    setTeamMessage('');
    setSavingTeam(true);
    try {
      const res = await fetch(`/api/users/${editingMemberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: memberName,
          email: memberEmail,
          telegramUsername: memberTelegram,
          ...(memberPassword ? { newPassword: memberPassword } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTeamError(data.error || 'Không thể cập nhật thành viên.');
        return;
      }
      const updatedName = data.member?.name ?? memberName;
      setTeamMessage(`Đã cập nhật thông tin cho ${updatedName}.`);
      showToast(`Đã lưu thành viên ${updatedName}`);
      setEditingMemberId(null);
      setMemberPassword('');
      onUpdated();
    } catch {
      setTeamError('Lỗi kết nối máy chủ.');
    } finally {
      setSavingTeam(false);
    }
  }

  async function handleLogout() {
    setMeError('');
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) {
        setMeError('Không thể đăng xuất lúc này.');
        return;
      }
      onClose();
      router.push('/login');
      router.refresh();
    } catch {
      setMeError('Lỗi kết nối khi đăng xuất.');
    }
  }

  return (
    <BottomSheet open={open} title="Tài khoản & Nhóm" onClose={onClose}>
      {user.role === 'LEADER' ? (
        <div className="mb-4">
          <SlidingPillTabs
            ariaLabel="Chuyển mục tài khoản hoặc thành viên"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'me', label: 'Cá nhân' },
              { value: 'team', label: `Thành viên (${members.length})` },
            ]}
          />
        </div>
      ) : null}

      {activeTab === 'me' ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#F5F7FB] p-3.5 text-sm ring-1 ring-slate-900/5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">{user.name}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {user.role === 'LEADER' ? 'Trưởng nhóm' : 'Thành viên'}
              </span>
            </div>
            <p className="mt-1 text-slate-500">{user.email}</p>
          </div>

          <form onSubmit={handleSaveMe} className="space-y-3">
            <div>
              <label htmlFor="me-telegram" className="mb-1 block text-xs font-bold text-slate-600">
                Username Telegram (nhận tag nhắc đơn)
              </label>
              <input
                id="me-telegram"
                type="text"
                value={telegramUsername}
                onChange={(e) => setTelegramUsername(e.target.value)}
                placeholder="vd: quanghuy (không bắt buộc @)"
                className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm font-medium outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                Đổi mật khẩu (để trống nếu không đổi)
              </p>
              <div className="space-y-2.5">
                <input
                  type="password"
                  autoComplete="current-password"
                  aria-label="Mật khẩu hiện tại"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Mật khẩu hiện tại"
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm outline-none focus:border-slate-900 focus:bg-white"
                />
                <input
                  type="password"
                  autoComplete="new-password"
                  aria-label="Mật khẩu mới"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-3.5 text-sm outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
            </div>

            {meError ? (
              <p role="alert" className="rounded-2xl bg-rose-50 px-3.5 py-2 text-sm text-rose-700">
                {meError}
              </p>
            ) : null}
            {meMessage ? (
              <p className="rounded-2xl bg-emerald-50 px-3.5 py-2 text-sm text-emerald-700">
                {meMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={savingMe}
              className="min-h-[48px] w-full rounded-full bg-slate-900 px-4 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-60"
            >
              {savingMe ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </form>

          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-rose-50 px-4 text-sm font-bold text-rose-700 transition hover:bg-rose-100"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Đăng xuất
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {teamMessage ? (
            <p className="rounded-2xl bg-emerald-50 px-3.5 py-2 text-sm text-emerald-700">
              {teamMessage}
            </p>
          ) : null}

          {members.map((m) => (
            <div key={m.id} className="rounded-2xl bg-[#F5F7FB] p-3.5 ring-1 ring-slate-900/5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {m.name}{' '}
                    <span className="text-xs font-medium text-slate-500">
                      ({m.role === 'LEADER' ? 'Trưởng nhóm' : 'Thành viên'})
                    </span>
                  </p>
                  <p className="truncate text-xs text-slate-500">{m.email}</p>
                  {m.telegramUsername ? (
                    <p className="text-xs font-medium text-indigo-600">@{m.telegramUsername}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => startEditMember(m)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-bold text-slate-800 shadow-xs ring-1 ring-slate-900/10 hover:bg-slate-50"
                >
                  <UserCog className="h-4 w-4" aria-hidden="true" />
                  Sửa
                </button>
              </div>

              {editingMemberId === m.id ? (
                <form onSubmit={handleSaveMember} className="mt-3 space-y-2.5 border-t border-slate-200/80 pt-3">
                  <input
                    type="text"
                    required
                    aria-label="Tên thành viên"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Tên thành viên"
                    className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-slate-900"
                  />
                  <input
                    type="email"
                    required
                    aria-label="Email thành viên"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="Email đăng nhập"
                    className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-slate-900"
                  />
                  <input
                    type="text"
                    aria-label="Username Telegram thành viên"
                    value={memberTelegram}
                    onChange={(e) => setMemberTelegram(e.target.value)}
                    placeholder="Telegram username (vd: minh_sale)"
                    className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-slate-900"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    aria-label="Mật khẩu mới của thành viên"
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    placeholder="Đặt lại mật khẩu mới (để trống nếu giữ nguyên)"
                    className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-slate-900"
                  />

                  {teamError ? (
                    <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {teamError}
                    </p>
                  ) : null}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMemberId(null)}
                      className="min-h-[44px] flex-1 rounded-full bg-white px-3 text-sm font-bold text-slate-700 ring-1 ring-slate-900/10"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={savingTeam}
                      className="min-h-[44px] flex-1 rounded-full bg-slate-900 px-3 text-sm font-bold text-white disabled:opacity-60"
                    >
                      {savingTeam ? 'Đang lưu...' : 'Lưu'}
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </BottomSheet>
  );
}
