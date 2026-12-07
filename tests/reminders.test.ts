import { describe, expect, it, vi } from 'vitest';
import { escapeHtml, formatAssigneeMention, sendTelegramMessage } from '@/lib/telegram';
import {
  DAILY_DIGEST_KEY_PREFIX,
  UPCOMING_WINDOW_MS,
  runReminderCycle,
  verifyCronSecret,
  type ReminderDb,
  type ReminderOrderRecord,
} from '@/lib/reminders';

function createOrder(overrides: Partial<ReminderOrderRecord> = {}): ReminderOrderRecord {
  return {
    id: 'ord_1',
    assigneeId: 'user_1',
    customerName: 'Nguyễn Văn A',
    customerPhone: '0901234567',
    channel: 'FACEBOOK',
    deliveryAddress: '123 Lê Lợi, Q1',
    scheduledAt: new Date('2026-12-07T01:15:00.000Z'),
    quantity: 2,
    totalAmount: 20000,
    paymentMethod: 'COD',
    status: 'PENDING',
    note: null,
    remindedUpcomingAt: null,
    remindedOverdueAt: null,
    assignee: {
      id: 'user_1',
      name: 'Trần Quang Huy',
      telegramUsername: 'huy_sales',
    },
    ...overrides,
  };
}

function createMockDb(initialOrders: ReminderOrderRecord[], initialLogs: string[] = []): {
  db: ReminderDb;
  orders: ReminderOrderRecord[];
  logs: Set<string>;
} {
  const orders = initialOrders.map((o) => ({ ...o, assignee: { ...o.assignee } }));
  const logs = new Set(initialLogs);

  const db: ReminderDb = {
    order: {
      async findMany(args) {
        const where = args.where;
        return orders
          .filter((o) => {
            if (where.status && o.status !== where.status) return false;
            if ('remindedUpcomingAt' in where && o.remindedUpcomingAt !== where.remindedUpcomingAt) {
              return false;
            }
            if ('remindedOverdueAt' in where && o.remindedOverdueAt !== where.remindedOverdueAt) {
              return false;
            }
            if (where.scheduledAt) {
              if (!o.scheduledAt) return false;
              const t = o.scheduledAt.getTime();
              if (where.scheduledAt.gt && !(t > where.scheduledAt.gt.getTime())) return false;
              if (where.scheduledAt.gte && !(t >= where.scheduledAt.gte.getTime())) return false;
              if (where.scheduledAt.lte && !(t <= where.scheduledAt.lte.getTime())) return false;
            }
            return true;
          })
          .sort((a, b) => (a.scheduledAt?.getTime() ?? 0) - (b.scheduledAt?.getTime() ?? 0))
          .map((o) => ({ ...o, assignee: { ...o.assignee } }));
      },
      async updateMany(args) {
        let count = 0;
        for (const o of orders) {
          if (o.id !== args.where.id) continue;
          if (args.where.status && o.status !== args.where.status) continue;
          if ('remindedUpcomingAt' in args.where) {
            const expected = args.where.remindedUpcomingAt?.getTime() ?? null;
            const actual = o.remindedUpcomingAt?.getTime() ?? null;
            if (actual !== expected) continue;
          }
          if ('remindedOverdueAt' in args.where) {
            const expected = args.where.remindedOverdueAt?.getTime() ?? null;
            const actual = o.remindedOverdueAt?.getTime() ?? null;
            if (actual !== expected) continue;
          }
          if ('remindedUpcomingAt' in args.data) {
            o.remindedUpcomingAt = args.data.remindedUpcomingAt ?? null;
          }
          if ('remindedOverdueAt' in args.data) {
            o.remindedOverdueAt = args.data.remindedOverdueAt ?? null;
          }
          count += 1;
        }
        return { count };
      },
    },
    notificationLog: {
      async create(args) {
        if (logs.has(args.data.key)) {
          throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
        }
        logs.add(args.data.key);
        return { key: args.data.key };
      },
      async deleteMany(args) {
        const existed = logs.delete(args.where.key);
        return { count: existed ? 1 : 0 };
      },
    },
  };

  return { db, orders, logs };
}

describe('telegram helpers', () => {
  it('escapes HTML special characters safely', () => {
    expect(escapeHtml('<script>alert("x&y")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&amp;y&quot;)&lt;/script&gt;',
    );
  });

  it('formats @username when valid and falls back to bold escaped name otherwise', () => {
    expect(formatAssigneeMention({ name: 'Huy', telegramUsername: 'huy_sales' })).toBe('@huy_sales');
    expect(formatAssigneeMention({ name: 'Huy', telegramUsername: ' @huy_sales ' })).toBe(
      '@huy_sales',
    );
    expect(formatAssigneeMention({ name: 'Bạn <A & B>', telegramUsername: null })).toBe(
      '<b>Bạn &lt;A &amp; B&gt;</b>',
    );
    expect(formatAssigneeMention({ name: 'TV 2', telegramUsername: 'bad name!' })).toBe(
      '<b>TV 2</b>',
    );
  });

  it('skips fetch when botToken or chatId is missing and returns false', async () => {
    const fetchMock = vi.fn();
    expect(
      await sendTelegramMessage('hello', {
        botToken: '',
        chatId: '-100123',
        fetchImpl: fetchMock as unknown as typeof fetch,
      }),
    ).toBe(false);
    expect(
      await sendTelegramMessage('hello', {
        botToken: '123:abc',
        chatId: '',
        fetchImpl: fetchMock as unknown as typeof fetch,
      }),
    ).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts HTML message to Telegram Bot API and handles failure statuses cleanly', async () => {
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true }),
    });
    const sent = await sendTelegramMessage('<b>Test</b>', {
      botToken: 'bot-tok',
      chatId: '-100999',
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    expect(sent).toBe(true);
    expect(okFetch).toHaveBeenCalledWith(
      'https://api.telegram.org/botbot-tok/sendMessage',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const errHttpFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ ok: false }),
    });
    expect(
      await sendTelegramMessage('hi', {
        botToken: 'bot-tok',
        chatId: '-100999',
        fetchImpl: errHttpFetch as unknown as typeof fetch,
      }),
    ).toBe(false);

    const apiFalseFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: false, description: 'Forbidden' }),
    });
    expect(
      await sendTelegramMessage('hi', {
        botToken: 'bot-tok',
        chatId: '-100999',
        fetchImpl: apiFalseFetch as unknown as typeof fetch,
      }),
    ).toBe(false);

    const networkErrFetch = vi.fn().mockRejectedValue(new Error('ETIMEDOUT'));
    expect(
      await sendTelegramMessage('hi', {
        botToken: 'bot-tok',
        chatId: '-100999',
        fetchImpl: networkErrFetch as unknown as typeof fetch,
      }),
    ).toBe(false);
  });
});

describe('verifyCronSecret', () => {
  it('verifies cron secret using constant-time comparison and rejects empty secrets', () => {
    expect(verifyCronSecret('abc', '')).toBe(false);
    expect(verifyCronSecret('abc', undefined)).toBe(false);
    expect(verifyCronSecret(undefined, 'secret-123')).toBe(false);
    expect(verifyCronSecret('wrong', 'secret-123')).toBe(false);
    expect(verifyCronSecret('secret-123', 'secret-123')).toBe(true);
  });
});

describe('runReminderCycle', () => {
  it('exposes expected constants', () => {
    expect(UPCOMING_WINDOW_MS).toBe(30 * 60 * 1000);
    expect(DAILY_DIGEST_KEY_PREFIX).toBe('daily_digest:');
  });

  it('sends upcoming reminder once within 30 minutes and ignores orders >30m away', async () => {
    const now = new Date('2026-12-07T02:00:00.000Z'); // 09:00 VN (outside 08:00-08:30 digest)
    const soonOrder = createOrder({
      id: 'ord_soon',
      scheduledAt: new Date(now.getTime() + 15 * 60 * 1000),
      customerName: 'Khách <VIP> & Co',
      deliveryAddress: 'Số 10 & 12 <Quận 1>',
      note: 'Gọi <trước>',
    });
    const laterOrder = createOrder({
      id: 'ord_later',
      scheduledAt: new Date(now.getTime() + 45 * 60 * 1000),
    });
    const { db, orders } = createMockDb([soonOrder, laterOrder]);
    const messages: string[] = [];

    const first = await runReminderCycle({
      now,
      db,
      sendMessage: async (html) => {
        messages.push(html);
        return true;
      },
    });

    expect(first).toEqual({
      upcomingSent: 1,
      overdueSent: 0,
      morningDigestSent: false,
      failedCount: 0,
    });
    expect(orders[0].remindedUpcomingAt?.getTime()).toBe(now.getTime());
    expect(orders[1].remindedUpcomingAt).toBeNull();
    expect(messages[0]).toContain('@huy_sales');
    expect(messages[0]).toContain('Khách &lt;VIP&gt; &amp; Co');
    expect(messages[0]).toContain('Số 10 &amp; 12 &lt;Quận 1&gt;');
    expect(messages[0]).toContain('Gọi &lt;trước&gt;');

    const second = await runReminderCycle({
      now: new Date(now.getTime() + 60 * 1000),
      db,
      sendMessage: async (html) => {
        messages.push(html);
        return true;
      },
    });
    expect(second.upcomingSent).toBe(0);
    expect(messages).toHaveLength(1);
  });

  it('sends overdue reminder once and never reminds DELIVERED or CANCELLED orders', async () => {
    const now = new Date('2026-12-07T02:00:00.000Z');
    const overdueOrder = createOrder({
      id: 'ord_late',
      scheduledAt: new Date(now.getTime() - 10 * 60 * 1000),
      assignee: { id: 'user_2', name: 'Thành viên 2', telegramUsername: null },
    });
    const deliveredOrder = createOrder({
      id: 'ord_done',
      status: 'DELIVERED',
      scheduledAt: new Date(now.getTime() - 5 * 60 * 1000),
    });
    const cancelledOrder = createOrder({
      id: 'ord_cancel',
      status: 'CANCELLED',
      scheduledAt: new Date(now.getTime() + 10 * 60 * 1000),
    });

    const { db, orders } = createMockDb([overdueOrder, deliveredOrder, cancelledOrder]);
    const messages: string[] = [];

    const res1 = await runReminderCycle({
      now,
      db,
      sendMessage: async (html) => {
        messages.push(html);
        return true;
      },
    });
    expect(res1.overdueSent).toBe(1);
    expect(res1.upcomingSent).toBe(0);
    expect(orders[0].remindedOverdueAt?.getTime()).toBe(now.getTime());
    expect(messages[0]).toContain('<b>Thành viên 2</b>');

    const res2 = await runReminderCycle({
      now: new Date(now.getTime() + 60 * 1000),
      db,
      sendMessage: async (html) => {
        messages.push(html);
        return true;
      },
    });
    expect(res2.overdueSent).toBe(0);
    expect(messages).toHaveLength(1);
  });

  it('sends morning digest once per VN day inside 08:00-08:30 UTC+7 window', async () => {
    const morningUtc = new Date('2026-12-07T01:05:00.000Z'); // 08:05 VN
    const todayPending = createOrder({
      id: 'ord_today',
      scheduledAt: new Date('2026-12-07T07:00:00.000Z'), // 14:00 VN
    });
    const todayDelivered = createOrder({
      id: 'ord_done',
      status: 'DELIVERED',
      scheduledAt: new Date('2026-12-07T04:00:00.000Z'),
    });
    const tomorrowPending = createOrder({
      id: 'ord_tmr',
      scheduledAt: new Date('2026-12-08T04:00:00.000Z'),
    });
    const { db, logs } = createMockDb([todayPending, todayDelivered, tomorrowPending]);
    const messages: string[] = [];

    const first = await runReminderCycle({
      now: morningUtc,
      db,
      sendMessage: async (html) => {
        messages.push(html);
        return true;
      },
    });
    expect(first.morningDigestSent).toBe(true);
    expect(logs.has('daily_digest:2026-12-07')).toBe(true);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('07/12/2026');
    expect(messages[0]).toContain('Nguyễn Văn A');
    expect(messages[0]).not.toContain('ord_tmr');

    const second = await runReminderCycle({
      now: new Date('2026-12-07T01:10:00.000Z'),
      db,
      sendMessage: async (html) => {
        messages.push(html);
        return true;
      },
    });
    expect(second.morningDigestSent).toBe(false);
    expect(messages).toHaveLength(1);

    const outsideWindow = await runReminderCycle({
      now: new Date('2026-12-07T02:00:00.000Z'), // 09:00 VN
      db,
      sendMessage: async (html) => {
        messages.push(html);
        return true;
      },
    });
    expect(outsideWindow.morningDigestSent).toBe(false);
  });

  it('rolls back upcoming, overdue flags and daily digest log on network error so next cycle retries', async () => {
    const now = new Date('2026-12-07T01:05:00.000Z'); // 08:05 VN
    const upcomingOrder = createOrder({
      id: 'ord_up',
      scheduledAt: new Date(now.getTime() + 15 * 60 * 1000),
    });
    const overdueOrder = createOrder({
      id: 'ord_ov',
      scheduledAt: new Date(now.getTime() - 15 * 60 * 1000),
    });
    const { db, orders, logs } = createMockDb([upcomingOrder, overdueOrder]);

    // First run fails (returns false or throws)
    let callIdx = 0;
    const failedRun = await runReminderCycle({
      now,
      db,
      sendMessage: async () => {
        callIdx += 1;
        if (callIdx === 2) {
          throw new Error('Network unreachable');
        }
        return false;
      },
    });

    expect(failedRun.upcomingSent).toBe(0);
    expect(failedRun.overdueSent).toBe(0);
    expect(failedRun.morningDigestSent).toBe(false);
    expect(failedRun.failedCount).toBe(3);
    expect(orders[0].remindedUpcomingAt).toBeNull();
    expect(orders[1].remindedOverdueAt).toBeNull();
    expect(logs.has('daily_digest:2026-12-07')).toBe(false);

    // Next cycle succeeds and delivers all 3
    const retryRun = await runReminderCycle({
      now: new Date(now.getTime() + 60 * 1000),
      db,
      sendMessage: async () => true,
    });
    expect(retryRun.upcomingSent).toBe(1);
    expect(retryRun.overdueSent).toBe(1);
    expect(retryRun.morningDigestSent).toBe(true);
    expect(retryRun.failedCount).toBe(0);
    expect(orders[0].remindedUpcomingAt).not.toBeNull();
    expect(orders[1].remindedOverdueAt).not.toBeNull();
    expect(logs.has('daily_digest:2026-12-07')).toBe(true);
  });
});
