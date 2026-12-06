import { Bot } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function ChatPlaceholderPage() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
        <Bot className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-base font-bold text-slate-900">Trợ lý AI bán hàng</h1>
      <p className="mt-1.5 text-sm text-slate-600">
        Tính năng trợ lý AI (`deploy.com`) sẽ được kích hoạt ở <strong>Giai đoạn 6</strong> sau khi
        nhóm đưa bản web chính lên Azure ổn định.
      </p>
    </div>
  );
}
