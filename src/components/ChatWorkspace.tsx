'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Bot, Send, Sparkles } from 'lucide-react';
import type { PendingAiAction, TodayChatSummary } from '@/lib/ai';
import { formatVnd } from '@/lib/pricing';
import { AiActionCard } from './AiActionCard';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  pendingAction?: PendingAiAction | null;
}

interface ChatWorkspaceProps {
  initialSummary: TodayChatSummary;
  currentUserName: string;
}

const SUGGESTED_PROMPTS = [
  'Hôm nay nhóm bán được bao nhiêu?',
  'Xếp hạng 4 thành viên tháng này',
  'Các đơn chưa giao hôm nay',
  'Tạo đơn trực tiếp 2 món COD khách lẻ',
] as const;

export function ChatWorkspace({ initialSummary, currentUserName }: ChatWorkspaceProps) {
  const router = useRouter();
  const [summary, setSummary] = useState<TodayChatSummary>(initialSummary);
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Chào ${currentUserName}! Anh cần tra cứu doanh thu, kiểm tra đơn hẹn hay tạo nhanh đơn hàng nào?`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    setSummary(initialSummary);
  }, [initialSummary]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  async function sendPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || inFlightRef.current) {
      return;
    }

    inFlightRef.current = true;
    setLoading(true);
    setError(null);

    const userMsg: ChatMessageItem = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);

    const apiMessages = nextHistory
      .filter((m) => m.id !== 'welcome')
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages }),
      });

      const data = (await response.json().catch(() => null)) as {
        reply?: string;
        pendingAction?: PendingAiAction | null;
        error?: string;
      } | null;

      if (!response.ok || !data?.reply) {
        setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
        if (!input.trim()) {
          setInput(trimmed);
        }
        setError(data?.error ?? 'Không nhận được phản hồi từ Trợ lý AI.');
        return;
      }

      setInput('');
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.reply!,
          pendingAction: data.pendingAction ?? null,
        },
      ]);
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      if (!input.trim()) {
        setInput(trimmed);
      }
      setError('Lỗi kết nối mạng khi gọi Trợ lý AI.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void sendPrompt(input);
  }

  return (
    <div className="space-y-3.5">
      <section
        aria-label="Tóm tắt hôm nay"
        className="rounded-[24px] bg-white p-4 shadow-[0_12px_30px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EEF2FA] text-[#4F6EF7]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Tóm tắt hôm nay</h2>
              <p className="text-[11px] font-medium text-slate-500">Dữ liệu thực thời gian VN</p>
            </div>
          </div>
          {summary.overdueOrders > 0 && (
            <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
              {summary.overdueOrders} quá hạn
            </span>
          )}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="min-w-0 rounded-2xl bg-[#F5F7FC] p-2.5">
            <p className="text-[11px] font-medium text-slate-500">Đã giao</p>
            <p className="mt-0.5 text-sm font-extrabold text-slate-900 sm:text-base">
              {summary.deliveredOrders} đơn
            </p>
          </div>
          <div className="min-w-0 rounded-2xl bg-[#F5F7FC] p-2.5">
            <p className="text-[11px] font-medium text-slate-500">Doanh thu</p>
            <p className="mt-0.5 truncate text-sm font-extrabold text-[#4F6EF7] sm:text-base">
              {formatVnd(summary.totalRevenue)}
            </p>
          </div>
          <div className="min-w-0 rounded-2xl bg-[#F5F7FC] p-2.5">
            <p className="text-[11px] font-medium text-slate-500">Chờ giao</p>
            <p className="mt-0.5 text-sm font-extrabold text-slate-900 sm:text-base">
              {summary.pendingOrders} đơn
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2" aria-label="Câu hỏi gợi ý">
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => void sendPrompt(prompt)}
            className="min-h-[44px] rounded-full bg-white px-3.5 py-2 text-left text-xs font-semibold text-slate-700 shadow-[0_4px_14px_-8px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/5 transition hover:bg-[#EEF2FA] hover:text-[#4F6EF7] active:scale-95 disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      <section
        aria-label="Hội thoại Trợ lý AI"
        className="space-y-3 rounded-[24px] bg-white/80 p-3.5 shadow-[0_12px_30px_-20px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5"
      >
        <div className="space-y-3">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={isUser ? 'flex justify-end' : 'flex justify-start'}>
                <div className={isUser ? 'min-w-0 max-w-[85%]' : 'min-w-0 max-w-[92%]'}>
                  <div
                    className={
                      isUser
                        ? 'rounded-[20px] rounded-br-md bg-[#4F6EF7] px-3.5 py-2.5 text-sm break-words whitespace-pre-wrap text-white shadow-sm [overflow-wrap:anywhere]'
                        : 'rounded-[20px] rounded-bl-md bg-[#F2F5FC] px-3.5 py-2.5 text-sm break-words whitespace-pre-wrap text-slate-800 [overflow-wrap:anywhere]'
                    }
                  >
                    {!isUser && (
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-[#4F6EF7]">
                        <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Trợ lý AI</span>
                      </div>
                    )}
                    {msg.content}
                  </div>
                  {!isUser && msg.pendingAction && (
                    <AiActionCard
                      action={msg.pendingAction}
                      onConfirmed={() => router.refresh()}
                    />
                  )}
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-[20px] rounded-bl-md bg-[#F2F5FC] px-3.5 py-2.5 text-sm text-slate-500">
                Đang tra cứu dữ liệu &amp; suy nghĩ...
              </div>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </p>
          )}

          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-100 pt-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi doanh thu, tìm đơn, tạo đơn..."
            aria-label="Nhập câu hỏi cho Trợ lý AI"
            maxLength={2000}
            className="min-h-[44px] min-w-0 flex-1 rounded-2xl bg-[#F5F7FC] px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-[#4F6EF7]/40 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Gửi tin nhắn"
            className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#4F6EF7] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#415ee0] active:scale-95 disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Gửi</span>
          </button>
        </form>
      </section>
    </div>
  );
}
