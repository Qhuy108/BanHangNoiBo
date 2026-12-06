import { MessageCircle, Share2, Store, Video } from 'lucide-react';
import type { SalesChannel } from '@/lib/types';

const CHANNEL_STYLE: Record<SalesChannel, { bg: string; fg: string; label: string }> = {
  FACEBOOK: { bg: 'bg-blue-50', fg: 'text-blue-600', label: 'Facebook' },
  TIKTOK: { bg: 'bg-slate-100', fg: 'text-slate-900', label: 'TikTok' },
  ZALO: { bg: 'bg-sky-50', fg: 'text-sky-600', label: 'Zalo' },
  DIRECT: { bg: 'bg-emerald-50', fg: 'text-emerald-700', label: 'Chào trực tiếp' },
};

export function ChannelBadgeIcon({ channel }: { channel: SalesChannel }) {
  const style = CHANNEL_STYLE[channel];
  const Icon =
    channel === 'FACEBOOK'
      ? Share2
      : channel === 'TIKTOK'
        ? Video
        : channel === 'ZALO'
          ? MessageCircle
          : Store;

  return (
    <span
      role="img"
      aria-label={style.label}
      title={style.label}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${style.bg} ${style.fg}`}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}
