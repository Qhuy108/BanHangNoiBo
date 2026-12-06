'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, LogIn, ShoppingBag } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Đăng nhập thất bại. Vui lòng thử lại.');
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError('Không kết nối được máy chủ. Kiểm tra mạng và thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="app-atmosphere mx-auto flex min-h-dvh w-full max-w-md flex-col justify-start px-4 pt-12 pb-8">
      <div className="mb-6 flex items-center gap-3.5 px-1">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-[0_10px_24px_-12px_rgba(15,23,42,0.55)]">
          <ShoppingBag className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900">
            Bán Hàng Nội Bộ
          </h1>
          <p className="text-sm font-medium text-slate-500">Đăng nhập nhóm 4 thành viên</p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[28px] bg-white p-5 shadow-[0_18px_40px_-22px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5"
      >
        <div>
          <label htmlFor="email" className="mb-1.5 block text-xs font-bold text-slate-600">
            Email thành viên
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            enterKeyHint="next"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="leader@nhom.local"
            className="min-h-[46px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] px-4 text-base text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-xs font-bold text-slate-600">
            Mật khẩu
          </label>
          <div className="relative flex items-center">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              enterKeyHint="done"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu"
              className="min-h-[46px] w-full rounded-2xl border border-slate-200 bg-[#F5F7FB] py-2 pr-12 pl-4 text-base text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="absolute right-1 flex h-11 w-11 items-center justify-center rounded-full text-slate-500 hover:text-slate-900"
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Eye className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {error ? (
          <p role="alert" className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-bold text-white shadow-[0_10px_24px_-12px_rgba(15,23,42,0.5)] transition active:scale-[0.98] disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>
    </main>
  );
}
