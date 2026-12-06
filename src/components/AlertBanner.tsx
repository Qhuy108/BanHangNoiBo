import { AlertTriangle } from 'lucide-react';

interface AlertBannerProps {
  overdueCount: number;
  upcomingCount: number;
}

export function AlertBanner({ overdueCount, upcomingCount }: AlertBannerProps) {
  if (overdueCount === 0 && upcomingCount === 0) {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-rose-900 shadow-xs"
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
      <div className="text-sm">
        <p className="font-bold">Cảnh báo giao hàng</p>
        <p className="mt-0.5 text-rose-800">
          {overdueCount > 0 ? `${overdueCount} đơn đã quá giờ hẹn. ` : ''}
          {upcomingCount > 0 ? `${upcomingCount} đơn sắp tới giờ giao (trong 30 phút).` : ''}
        </p>
      </div>
    </div>
  );
}
