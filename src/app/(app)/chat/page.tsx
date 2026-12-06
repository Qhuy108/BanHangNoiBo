import { Bot } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function ChatPlaceholderPage() {
  return (
    <div className="rounded-[24px] bg-white p-7 text-center shadow-[0_12px_30px_-20px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5">
      <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF2FA] text-[#4F6EF7]">
        <Bot className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="text-base font-bold text-slate-900">Trợ lý AI bán hàng</h2>
      <p className="mt-1.5 text-sm text-slate-500">
        Tính năng trợ lý AI (deploy.com) sẽ được kích hoạt ở <strong>Giai đoạn 6</strong> sau khi
        nhóm đưa bản web chính lên Azure ổn định.
      </p>
    </div>
  );
}
