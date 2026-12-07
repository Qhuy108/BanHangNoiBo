import { createHash, timingSafeEqual } from 'node:crypto';
import { prisma } from '@/lib/db';
import { formatVnd } from '@/lib/pricing';
import { escapeHtml, formatAssigneeMention, sendTelegramMessage } from '@/lib/telegram';
import {
  formatVnDateTime,
  formatVnTime,
  getVnDateKey,
  getVnDayBounds,
  isVnMorningDigestWindow,
} from '@/lib/time';

export const UPCOMING_WINDOW_MS = 30 * 60 * 1000;
export const DAILY_DIGEST_KEY_PREFIX = 'daily_digest:';

export interface ReminderOrderRecord {
  id: string;
  assigneeId: string;
  customerName: string;
  customerPhone: string | null;
  channel: string;
  deliveryAddress: string | null;
  scheduledAt: Date | null;
  quantity: number;
  totalAmount: number;
  paymentMethod: string;
  status: string;
  note: string | null;
  remindedUpcomingAt: Date | null;
  remindedOverdueAt: Date | null;
  assignee: {
    id: string;
    name: string;
    telegramUsername: string | null;
  };
}

export interface ReminderOrderWhere {
  status?: 'PENDING' | 'DELIVERED' | 'CANCELLED';
  remindedUpcomingAt?: null;
  remindedOverdueAt?: null;
  scheduledAt?: {
    gt?: Date;
    gte?: Date;
    lte?: Date;
  };
}

export interface ReminderDb {
  order: {
    findMany(args: {
      where: ReminderOrderWhere;
      include: {
        assignee: {
          select: {
            id: true;
            name: true;
            telegramUsername: true;
          };
        };
      };
      orderBy: { scheduledAt: 'asc' };
    }): Promise<ReminderOrderRecord[]>;
    updateMany(args: {
      where: {
        id: string;
        status?: 'PENDING';
        remindedUpcomingAt?: Date | null;
        remindedOverdueAt?: Date | null;
      };
      data: {
        remindedUpcomingAt?: Date | null;
        remindedOverdueAt?: Date | null;
      };
    }): Promise<{ count: number }>;
  };
  notificationLog: {
    create(args: { data: { key: string; sentAt: Date } }): Promise<unknown>;
    deleteMany(args: { where: { key: string } }): Promise<{ count: number }>;
  };
}

export interface ReminderCycleResult {
  upcomingSent: number;
  overdueSent: number;
  morningDigestSent: boolean;
  failedCount: number;
}

const ASSIGNEE_INCLUDE = {
  assignee: {
    select: {
      id: true,
      name: true,
      telegramUsername: true,
    },
  },
} as const;

/** Verify x-cron-secret against configured CRON_SECRET in constant time. */
export function verifyCronSecret(
  provided: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  const cleanExpected = expected?.trim() ?? '';
  const cleanProvided = provided?.trim() ?? '';
  if (!cleanExpected || !cleanProvided) {
    return false;
  }
  const expectedDigest = createHash('sha256').update(cleanExpected).digest();
  const providedDigest = createHash('sha256').update(cleanProvided).digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return (error as { code?: unknown }).code === 'P2002';
  }
  if (error instanceof Error) {
    return /unique/i.test(error.message);
  }
  return false;
}

function formatPaymentLabel(method: string): string {
  return method === 'COD' ? 'Thu COD' : 'Đã CK';
}

function formatOrderReminderHtml(
  kind: 'upcoming' | 'overdue',
  order: ReminderOrderRecord,
): string {
  const header =
    kind === 'upcoming'
      ? '⏰ <b>SẮP ĐẾN GIỜ GIAO (TRONG 30 PHÚT)</b>'
      : '🚨 <b>QUÁ HẠN GIỜ GIAO HÀNG</b>';
  const scheduledText = order.scheduledAt ? formatVnDateTime(order.scheduledAt) : 'Chưa rõ giờ';
  const lines = [
    header,
    `• Người giao: ${formatAssigneeMention(order.assignee)}`,
    `• Giờ hẹn: <b>${escapeHtml(scheduledText)}</b>`,
    `• Khách hàng: ${escapeHtml(order.customerName)}${order.customerPhone ? ` (${escapeHtml(order.customerPhone)})` : ''}`,
    `• Địa chỉ: ${escapeHtml(order.deliveryAddress ?? 'Không có')}`,
    `• Số lượng: ${order.quantity} món — <b>${formatVnd(order.totalAmount)}</b> (${formatPaymentLabel(order.paymentMethod)})`,
  ];
  if (order.note?.trim()) {
    lines.push(`• Ghi chú: ${escapeHtml(order.note.trim())}`);
  }
  return lines.join('\n');
}

function formatMorningDigestHtml(dateKey: string, orders: ReminderOrderRecord[]): string {
  const [year, month, day] = dateKey.split('-');
  const vnDate = `${day}/${month}/${year}`;
  const totalQty = orders.reduce((sum, o) => sum + o.quantity, 0);
  const totalCod = orders
    .filter((o) => o.paymentMethod === 'COD')
    .reduce((sum, o) => sum + o.totalAmount, 0);

  if (orders.length === 0) {
    return `☀️ <b>TÓM TẮT LỊCH GIAO SÁNG ${vnDate}</b>\nHiện chưa có đơn giao hẹn nào trong hôm nay.`;
  }

  const lines = [
    `☀️ <b>TÓM TẮT LỊCH GIAO SÁNG ${vnDate}</b>`,
    `Tổng: <b>${orders.length}</b> đơn (${totalQty} món) · COD dự kiến thu: <b>${formatVnd(totalCod)}</b>`,
    '',
  ];

  for (const order of orders) {
    const time = order.scheduledAt ? formatVnTime(order.scheduledAt) : '--:--';
    lines.push(
      `• <b>${time}</b> — ${formatAssigneeMention(order.assignee)}: ${escapeHtml(order.customerName)} (${order.quantity} món · ${formatVnd(order.totalAmount)} · ${formatPaymentLabel(order.paymentMethod)})`,
    );
  }

  return lines.join('\n');
}

async function claimAndNotifyOrder(
  db: ReminderDb,
  order: ReminderOrderRecord,
  kind: 'upcoming' | 'overdue',
  now: Date,
  sendMessage: (html: string) => Promise<boolean>,
): Promise<'sent' | 'skipped' | 'failed'> {
  const field = kind === 'upcoming' ? 'remindedUpcomingAt' : 'remindedOverdueAt';

  const claim = await db.order.updateMany({
    where: {
      id: order.id,
      status: 'PENDING',
      [field]: null,
    },
    data: {
      [field]: now,
    },
  });

  if (claim.count !== 1) {
    return 'skipped';
  }

  let sent = false;
  try {
    sent = await sendMessage(formatOrderReminderHtml(kind, order));
  } catch {
    sent = false;
  }

  if (!sent) {
    // Hoàn tác cờ để chu kỳ sau tự gửi lại khi mạng Telegram phục hồi.
    await db.order.updateMany({
      where: {
        id: order.id,
        [field]: now,
      },
      data: {
        [field]: null,
      },
    });
    return 'failed';
  }

  return 'sent';
}

async function processMorningDigest(
  db: ReminderDb,
  now: Date,
  sendMessage: (html: string) => Promise<boolean>,
): Promise<'sent' | 'skipped' | 'failed'> {
  if (!isVnMorningDigestWindow(now)) {
    return 'skipped';
  }

  const dateKey = getVnDateKey(now);
  const key = `${DAILY_DIGEST_KEY_PREFIX}${dateKey}`;

  try {
    await db.notificationLog.create({ data: { key, sentAt: now } });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return 'skipped';
    }
    throw error;
  }

  try {
    const { start, end } = getVnDayBounds(now);
    const todayOrders = await db.order.findMany({
      where: {
        status: 'PENDING',
        scheduledAt: { gte: start, lte: end },
      },
      include: ASSIGNEE_INCLUDE,
      orderBy: { scheduledAt: 'asc' },
    });

    const sent = await sendMessage(formatMorningDigestHtml(dateKey, todayOrders));
    if (!sent) {
      await db.notificationLog.deleteMany({ where: { key } });
      return 'failed';
    }
    return 'sent';
  } catch {
    await db.notificationLog.deleteMany({ where: { key } });
    return 'failed';
  }
}

/** Run one pass of upcoming, overdue, and 08:00 VN morning digest Telegram notifications. */
export async function runReminderCycle(
  options: {
    now?: Date;
    db?: ReminderDb;
    sendMessage?: (html: string) => Promise<boolean>;
  } = {},
): Promise<ReminderCycleResult> {
  const now = options.now ?? new Date();
  const db = options.db ?? (prisma as unknown as ReminderDb);
  const sendMessage = options.sendMessage ?? sendTelegramMessage;

  let upcomingSent = 0;
  let overdueSent = 0;
  let failedCount = 0;

  const upcomingUntil = new Date(now.getTime() + UPCOMING_WINDOW_MS);
  const upcomingOrders = await db.order.findMany({
    where: {
      status: 'PENDING',
      remindedUpcomingAt: null,
      scheduledAt: { gt: now, lte: upcomingUntil },
    },
    include: ASSIGNEE_INCLUDE,
    orderBy: { scheduledAt: 'asc' },
  });

  for (const order of upcomingOrders) {
    const outcome = await claimAndNotifyOrder(db, order, 'upcoming', now, sendMessage);
    if (outcome === 'sent') upcomingSent += 1;
    else if (outcome === 'failed') failedCount += 1;
  }

  const overdueOrders = await db.order.findMany({
    where: {
      status: 'PENDING',
      remindedOverdueAt: null,
      scheduledAt: { lte: now },
    },
    include: ASSIGNEE_INCLUDE,
    orderBy: { scheduledAt: 'asc' },
  });

  for (const order of overdueOrders) {
    const outcome = await claimAndNotifyOrder(db, order, 'overdue', now, sendMessage);
    if (outcome === 'sent') overdueSent += 1;
    else if (outcome === 'failed') failedCount += 1;
  }

  const digestOutcome = await processMorningDigest(db, now, sendMessage);
  if (digestOutcome === 'failed') {
    failedCount += 1;
  }

  return {
    upcomingSent,
    overdueSent,
    morningDigestSent: digestOutcome === 'sent',
    failedCount,
  };
}

const globalForScheduler = globalThis as unknown as {
  __salesReminderSchedulerStarted?: boolean;
};

/** Start singleton in-process reminder scheduler (guarded against Next.js hot-reload duplicates). */
export function startReminderScheduler(intervalMs = 60_000): void {
  if (globalForScheduler.__salesReminderSchedulerStarted) {
    return;
  }
  globalForScheduler.__salesReminderSchedulerStarted = true;

  let inFlight = false;
  const tick = async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      await runReminderCycle();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error('[reminders] Cycle error:', message);
    } finally {
      inFlight = false;
    }
  };

  const initialTimer = setTimeout(() => {
    void tick();
  }, 5_000);
  initialTimer.unref?.();

  const intervalTimer = setInterval(() => {
    void tick();
  }, intervalMs);
  intervalTimer.unref?.();
}
