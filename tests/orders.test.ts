import { describe, expect, it } from 'vitest';
import {
  belongsInTodayQueue,
  buildOrderWhereClause,
  OrderValidationError,
  reconcileTodayOrders,
  serializeOrderItem,
  sortTodayOrders,
  validateCreateOrderInput,
  validateUpdateOrderInput,
} from '@/lib/orders';
import type { SessionUser } from '@/lib/session';

const leader: SessionUser = {
  id: 'u_leader',
  email: 'leader@nhom.local',
  name: 'Trưởng nhóm',
  role: 'LEADER',
};

const member: SessionUser = {
  id: 'u_member',
  email: 'tv2@nhom.local',
  name: 'Thành viên 2',
  role: 'MEMBER',
};

describe('validateCreateOrderInput', () => {
  const now = new Date('2026-12-06T08:00:00.000Z');

  it('creates a DIRECT order with defaults, DELIVERED status, and tiered pricing', () => {
    const result = validateCreateOrderInput(
      {
        mode: 'DIRECT',
        quantity: 2,
        paymentMethod: 'COD',
      },
      member,
      now,
    );

    expect(result.customerName).toBe('Khách lẻ');
    expect(result.customerPhone).toBeNull();
    expect(result.channel).toBe('DIRECT');
    expect(result.deliveryAddress).toBeNull();
    expect(result.scheduledAt).toBeNull();
    expect(result.quantity).toBe(2);
    expect(result.totalAmount).toBe(20000);
    expect(result.status).toBe('DELIVERED');
    expect(result.deliveredAt).toEqual(now);
    expect(result.assigneeId).toBe(member.id);
  });

  it('allows overriding totalAmount manually when provided', () => {
    const result = validateCreateOrderInput(
      {
        mode: 'DIRECT',
        customerName: 'Anh Nam',
        quantity: 3,
        totalAmount: 25000,
        paymentMethod: 'TRANSFER',
      },
      member,
      now,
    );

    expect(result.totalAmount).toBe(25000);
    expect(result.paymentMethod).toBe('TRANSFER');
  });

  it('rejects SCHEDULED orders missing deliveryAddress or scheduledAt', () => {
    expect(() =>
      validateCreateOrderInput(
        {
          mode: 'SCHEDULED',
          customerName: 'Chị Lan',
          channel: 'FACEBOOK',
          quantity: 1,
          paymentMethod: 'COD',
        },
        member,
        now,
      ),
    ).toThrow(OrderValidationError);
  });

  it('parses SCHEDULED datetime-local as Vietnam UTC+7 and enforces RBAC on assigneeId', () => {
    const byMember = validateCreateOrderInput(
      {
        mode: 'SCHEDULED',
        customerName: 'Chị Lan',
        customerPhone: '0901234567',
        channel: 'FACEBOOK',
        deliveryAddress: 'Cổng B KTX',
        scheduledAt: '2026-12-06T14:30',
        quantity: 1,
        paymentMethod: 'TRANSFER',
        assigneeId: 'u_other',
      },
      member,
      now,
    );

    expect(byMember.assigneeId).toBe(member.id);
    expect(byMember.status).toBe('PENDING');
    expect(byMember.deliveredAt).toBeNull();
    expect(byMember.totalAmount).toBe(15000);
    expect(byMember.scheduledAt?.toISOString()).toBe('2026-12-06T07:30:00.000Z');

    const byLeader = validateCreateOrderInput(
      {
        mode: 'SCHEDULED',
        customerName: 'Chị Lan',
        channel: 'ZALO',
        deliveryAddress: 'Cổng A',
        scheduledAt: '2026-12-06T15:00',
        quantity: 2,
        paymentMethod: 'COD',
        assigneeId: 'u_member',
      },
      leader,
      now,
    );

    expect(byLeader.assigneeId).toBe('u_member');
  });

  it('rejects invalid quantity <= 0, booleans, or INT4 overflow', () => {
    expect(() =>
      validateCreateOrderInput({ mode: 'DIRECT', quantity: 0, paymentMethod: 'COD' }, member, now),
    ).toThrow(OrderValidationError);
    expect(() =>
      validateCreateOrderInput(
        { mode: 'DIRECT', quantity: true, paymentMethod: 'COD' },
        member,
        now,
      ),
    ).toThrow(OrderValidationError);
    expect(() =>
      validateCreateOrderInput(
        { mode: 'DIRECT', quantity: 300000, paymentMethod: 'COD' },
        member,
        now,
      ),
    ).toThrow(OrderValidationError);
    expect(() =>
      validateCreateOrderInput(
        { mode: 'DIRECT', quantity: 1, totalAmount: 3_000_000_000, paymentMethod: 'COD' },
        member,
        now,
      ),
    ).toThrow(OrderValidationError);
    expect(() =>
      validateCreateOrderInput(
        { mode: 'UNKNOWN_MODE', quantity: 1, paymentMethod: 'COD' },
        member,
        now,
      ),
    ).toThrow(OrderValidationError);
  });
});

describe('validateUpdateOrderInput', () => {
  const existing = {
    channel: 'FACEBOOK' as const,
    deliveryAddress: 'Cổng B KTX',
    scheduledAt: new Date('2026-12-06T07:30:00.000Z'),
    status: 'PENDING' as const,
    deliveredAt: null,
  };
  const now = new Date('2026-12-06T09:00:00.000Z');

  it('rejects coercing empty string, null, or boolean to 0 on totalAmount', () => {
    expect(() => validateUpdateOrderInput({ totalAmount: '' }, existing, now)).toThrow(
      OrderValidationError,
    );
    expect(() => validateUpdateOrderInput({ totalAmount: null }, existing, now)).toThrow(
      OrderValidationError,
    );
    expect(() => validateUpdateOrderInput({ totalAmount: false }, existing, now)).toThrow(
      OrderValidationError,
    );
    expect(() =>
      validateUpdateOrderInput({ deliveryAddress: '' }, existing, now),
    ).toThrow(OrderValidationError);
    expect(() =>
      validateUpdateOrderInput({ scheduledAt: null }, existing, now),
    ).toThrow(OrderValidationError);
    expect(() =>
      validateUpdateOrderInput(
        { status: 'PENDING', channel: 'FACEBOOK' },
        {
          channel: 'DIRECT',
          deliveryAddress: null,
          scheduledAt: null,
          status: 'DELIVERED',
          deliveredAt: now,
        },
        now,
      ),
    ).toThrow(OrderValidationError);
  });

  it('resets reminder flags when scheduledAt changes, and keeps them when unchanged', () => {
    const changed = validateUpdateOrderInput(
      { scheduledAt: '2026-12-06T18:00' },
      existing,
      now,
    );
    expect(changed.scheduledAt?.toISOString()).toBe('2026-12-06T11:00:00.000Z');
    expect(changed.remindedUpcomingAt).toBeNull();
    expect(changed.remindedOverdueAt).toBeNull();

    const unchanged = validateUpdateOrderInput(
      { scheduledAt: '2026-12-06T14:30', note: 'Gọi trước' },
      existing,
      now,
    );
    expect(unchanged.scheduledAt).toBeUndefined();
    expect(unchanged.remindedUpcomingAt).toBeUndefined();
    expect(unchanged.remindedOverdueAt).toBeUndefined();
    expect(unchanged.note).toBe('Gọi trước');
  });

  it('sets deliveredAt when marked DELIVERED and clears it when reverted to PENDING or CANCELLED', () => {
    const delivered = validateUpdateOrderInput({ status: 'DELIVERED' }, existing, now);
    expect(delivered.status).toBe('DELIVERED');
    expect(delivered.deliveredAt).toEqual(now);

    const reverted = validateUpdateOrderInput(
      { status: 'PENDING' },
      { ...existing, status: 'DELIVERED', deliveredAt: now },
      now,
    );
    expect(reverted.status).toBe('PENDING');
    expect(reverted.deliveredAt).toBeNull();
  });
});

describe('buildOrderWhereClause', () => {
  const now = new Date('2026-12-06T08:00:00.000Z'); // 15:00 VN on 2026-12-06

  it('builds filters for assignee, payment, status, channel, keyword and date range', () => {
    const where = buildOrderWhereClause(
      {
        assigneeId: 'u_member',
        paymentMethod: 'TRANSFER',
        status: 'PENDING',
        channel: 'TIKTOK',
        q: 'Lan',
        dateFrom: '2026-12-06',
        dateTo: '2026-12-06',
      },
      now,
    );

    expect(where.assigneeId).toBe('u_member');
    expect(where.paymentMethod).toBe('TRANSFER');
    expect(where.status).toBe('PENDING');
    expect(where.channel).toBe('TIKTOK');
    expect(where.OR).toBeDefined();
    expect(where.createdAt).toEqual({
      gte: new Date('2026-12-05T17:00:00.000Z'),
      lte: new Date('2026-12-06T16:59:59.999Z'),
    });
  });

  it('builds today queue scope for PENDING orders due today or overdue in VN timezone', () => {
    const where = buildOrderWhereClause({ scope: 'today', assigneeId: 'u_member' }, now);
    expect(where.assigneeId).toBe('u_member');
    expect(where.status).toBe('PENDING');
    expect(where.scheduledAt).toEqual({
      lte: new Date('2026-12-06T16:59:59.999Z'),
    });
  });

  it('serializes Date fields cleanly to ISO strings while preserving nulls', () => {
    const serialized = serializeOrderItem({
      id: 'ord_1',
      assigneeId: 'u_1',
      assignee: { id: 'u_1', name: 'Leader', role: 'LEADER', telegramUsername: null },
      customerName: 'Khách A',
      customerPhone: null,
      channel: 'DIRECT',
      deliveryAddress: null,
      scheduledAt: null,
      quantity: 1,
      totalAmount: 15000,
      paymentMethod: 'COD',
      status: 'DELIVERED',
      note: null,
      deliveredAt: new Date('2026-12-07T01:00:00.000Z'),
      createdAt: new Date('2026-12-07T00:00:00.000Z'),
      updatedAt: new Date('2026-12-07T01:00:00.000Z'),
    });

    expect(serialized.scheduledAt).toBeNull();
    expect(serialized.deliveredAt).toBe('2026-12-07T01:00:00.000Z');
    expect(serialized.createdAt).toBe('2026-12-07T00:00:00.000Z');
    expect(serialized.updatedAt).toBe('2026-12-07T01:00:00.000Z');
  });

  it('evaluates today queue membership, sorts ascending by scheduledAt, and suppresses in_flight/done orders', () => {
    const refNow = new Date('2026-12-07T07:00:00.000Z'); // 14:00 VN on 2026-12-07
    expect(
      belongsInTodayQueue({ status: 'PENDING', scheduledAt: '2026-12-07T16:59:59.999Z' }, refNow),
    ).toBe(true);
    expect(
      belongsInTodayQueue({ status: 'PENDING', scheduledAt: '2026-12-07T17:00:00.000Z' }, refNow),
    ).toBe(false);
    expect(
      belongsInTodayQueue({ status: 'DELIVERED', scheduledAt: '2026-12-07T05:00:00.000Z' }, refNow),
    ).toBe(false);
    expect(belongsInTodayQueue({ status: 'PENDING', scheduledAt: null }, refNow)).toBe(false);

    const makeItem = (id: string, scheduledAt: string, createdAt = '2026-12-07T01:00:00.000Z') =>
      serializeOrderItem({
        id,
        assigneeId: 'u_1',
        assignee: { id: 'u_1', name: 'Leader', role: 'LEADER', telegramUsername: null },
        customerName: `Khách ${id}`,
        customerPhone: null,
        channel: 'FACEBOOK',
        deliveryAddress: '123',
        scheduledAt: new Date(scheduledAt),
        quantity: 1,
        totalAmount: 15000,
        paymentMethod: 'COD',
        status: 'PENDING',
        note: null,
        deliveredAt: null,
        createdAt: new Date(createdAt),
        updatedAt: new Date(createdAt),
      });

    const a = makeItem('a', '2026-12-07T10:00:00.000Z');
    const b = makeItem('b', '2026-12-07T08:00:00.000Z');
    const c = makeItem('c', '2026-12-07T09:00:00.000Z');

    const sorted = sortTodayOrders([a, b, c]);
    expect(sorted.map((item) => item.id)).toEqual(['b', 'c', 'a']);

    const suppressed = new Map<string, 'in_flight' | 'done'>([
      ['b', 'in_flight'],
      ['c', 'done'],
    ]);
    const reconciled = reconcileTodayOrders(sorted, suppressed);
    expect(reconciled.map((item) => item.id)).toEqual(['a']);
  });
});
