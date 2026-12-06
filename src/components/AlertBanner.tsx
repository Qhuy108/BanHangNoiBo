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
      className="flex items-start gap-3 rounded-[22px] bg-rose-50 px-4 py-3 text-rose-900 ring-1 ring-rose-200/80"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="text-sm">
        <p className="font-bold">Cảnh báo giao hàng</p>
        <p className="mt-0.5 text-xs font-medium text-rose-800">
          {overdueCount > 0 ? `${overdueCount} đơn đã quá giờ hẹn. ` : ''}
          {upcomingCount > 0 ? `${upcomingCount} đơn sắp tới giờ giao (trong 30 phút).` : ''}
        </p>
      </div>
    </div>
  );
}
