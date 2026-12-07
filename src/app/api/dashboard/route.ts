import { NextResponse } from 'next/server';
import { computeDashboardStats } from '@/lib/analytics';
import { getCurrentUser } from '@/lib/auth-server';
import { prisma } from '@/lib/db';
import { getVnDateRangeBounds } from '@/lib/time';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const url = new URL(request.url);
  const dateFrom = url.searchParams.get('dateFrom')?.trim() || undefined;
  const dateTo = url.searchParams.get('dateTo')?.trim() || undefined;

  let range: { start?: Date; end?: Date };
  try {
    range = getVnDateRangeBounds(dateFrom, dateTo);
  } catch {
    return NextResponse.json(
      { error: 'Khoảng ngày lọc không hợp lệ (cần YYYY-MM-DD).' },
      { status: 400 },
    );
  }

  const [users, deliveredOrders] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, name: true },
    }),
    prisma.order.findMany({
      where: {
        status: 'DELIVERED',
        ...(range.start || range.end
          ? {
              deliveredAt: {
                ...(range.start ? { gte: range.start } : {}),
                ...(range.end ? { lte: range.end } : {}),
              },
            }
          : {}),
      },
      select: {
        assigneeId: true,
        channel: true,
        quantity: true,
        totalAmount: true,
        paymentMethod: true,
        status: true,
      },
    }),
  ]);

  const stats = computeDashboardStats(users, deliveredOrders);
  return NextResponse.json(stats, { headers: { 'Cache-Control': 'no-store' } });
}
