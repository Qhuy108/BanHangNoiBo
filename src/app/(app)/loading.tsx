export default function AppRouteLoading() {
  return (
    <div className="space-y-3.5" aria-busy="true" aria-label="Đang tải trang">
      <div className="h-12 rounded-full bg-white/85 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5" />
      <div className="h-32 animate-pulse rounded-[24px] bg-white/90 shadow-[0_12px_28px_-20px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5" />
      <div className="h-28 animate-pulse rounded-[24px] bg-white/80 shadow-[0_12px_28px_-20px_rgba(15,23,42,0.15)] ring-1 ring-slate-900/5" />
    </div>
  );
}
