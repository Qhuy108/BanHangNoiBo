import { describe, expect, it } from 'vitest';
import { computeDashboardStats } from '@/lib/analytics';
import { escapeCsvCell, ordersToExcelCsv } from '@/lib/csv';

describe('computeDashboardStats', () => {
  const users = [
    { id: 'u1', name: 'Trưởng nhóm' },
    { id: 'u2', name: 'Minh' },
    { id: 'u3', name: 'Hoa' },
    { id: 'u4', name: 'Tuấn' },
  ];

  const orders = [
    {
      assigneeId: 'u2',
      channel: 'FACEBOOK' as const,
      quantity: 3,
      totalAmount: 30000,
      paymentMethod: 'COD' as const,
      status: 'DELIVERED' as const,
    },
    {
      assigneeId: 'u2',
      channel: 'DIRECT' as const,
      quantity: 1,
      totalAmount: 15000,
      paymentMethod: 'TRANSFER' as const,
      status: 'DELIVERED' as const,
    },
    {
      assigneeId: 'u3',
      channel: 'TIKTOK' as const,
      quantity: 2,
      totalAmount: 20000,
      paymentMethod: 'COD' as const,
      status: 'DELIVERED' as const,
    },
    // PENDING & CANCELLED must be ignored
    {
      assigneeId: 'u1',
      channel: 'ZALO' as const,
      quantity: 5,
      totalAmount: 50000,
      paymentMethod: 'COD' as const,
      status: 'PENDING' as const,
    },
    {
      assigneeId: 'u4',
      channel: 'FACEBOOK' as const,
      quantity: 2,
      totalAmount: 20000,
      paymentMethod: 'TRANSFER' as const,
      status: 'CANCELLED' as const,
    },
  ];

  it('ignores PENDING/CANCELLED orders and ranks all 4 members descending by revenue', () => {
    const stats = computeDashboardStats(users, orders);

    expect(stats.totals).toEqual({
      deliveredOrders: 3,
      totalQuantity: 6,
      totalRevenue: 65000,
      codCollected: 50000,
    });

    expect(stats.leaderboard).toHaveLength(4);
    expect(stats.leaderboard[0]).toEqual({
      userId: 'u2',
      name: 'Minh',
      deliveredOrders: 2,
      totalQuantity: 4,
      totalRevenue: 45000,
      codCollected: 30000,
    });
    expect(stats.leaderboard[1]).toEqual({
      userId: 'u3',
      name: 'Hoa',
      deliveredOrders: 1,
      totalQuantity: 2,
      totalRevenue: 20000,
      codCollected: 20000,
    });
    expect(stats.leaderboard[2].totalRevenue).toBe(0);
    expect(stats.leaderboard[3].totalRevenue).toBe(0);

    expect(stats.byChannel).toEqual([
      { channel: 'FACEBOOK', deliveredOrders: 1, totalQuantity: 3, totalRevenue: 30000 },
      { channel: 'TIKTOK', deliveredOrders: 1, totalQuantity: 2, totalRevenue: 20000 },
      { channel: 'ZALO', deliveredOrders: 0, totalQuantity: 0, totalRevenue: 0 },
      { channel: 'DIRECT', deliveredOrders: 1, totalQuantity: 1, totalRevenue: 15000 },
    ]);
  });
});

describe('Excel CSV export with UTF-8 BOM & formula injection protection', () => {
  it('escapes RFC-4180 special chars and neutralizes formula prefixes', () => {
    expect(escapeCsvCell('Bình thường')).toBe('Bình thường');
    expect(escapeCsvCell('Cổng B, KTX "A"\nGọi trước')).toBe('"Cổng B, KTX ""A""\nGọi trước"');
    expect(escapeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(escapeCsvCell('+84901234567')).toBe("'+84901234567");
    expect(escapeCsvCell('-5000')).toBe("'-5000");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeCsvCell('=1+1, test')).toBe(`"'=1+1, test"`);
    expect(escapeCsvCell('  =CMD()')).toBe("'  =CMD()");
    expect(escapeCsvCell('\n=1+1')).toBe(`"'\n=1+1"`);
  });

  it('starts with UTF-8 BOM and formats timestamps in Vietnam UTC+7', () => {
    const csv = ordersToExcelCsv([
      {
        id: 'ord_1',
        customerName: '=Hack, "Lan"',
        customerPhone: '0901234567',
        channel: 'FACEBOOK',
        deliveryAddress: 'Số 1, Đường A',
        scheduledAt: new Date('2026-12-06T07:30:00.000Z'), // 14:30 VN
        quantity: 2,
        totalAmount: 20000,
        paymentMethod: 'COD',
        status: 'DELIVERED',
        deliveredAt: new Date('2026-12-06T08:00:00.000Z'), // 15:00 VN
        createdAt: new Date('2026-12-06T05:00:00.000Z'), // 12:00 VN
        note: 'Ghi chú',
        assignee: { name: 'Minh' },
      },
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(`"'=Hack, ""Lan"""`);
    expect(csv).toContain('14:30 06/12/2026');
    expect(csv).toContain('15:00 06/12/2026');
    expect(csv).toContain('12:00 06/12/2026');
  });
});
