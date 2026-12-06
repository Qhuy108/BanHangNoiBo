import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-server';
import { ordersToExcelCsv } from '@/lib/csv';
import { prisma } from '@/lib/db';
import { buildOrderWhereClause, OrderValidationError } from '@/lib/orders';
import { getVnDateKey } from '@/lib/time';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const url = new URL(request.url);
  const filters = {
    assigneeId: url.searchParams.get('assigneeId') ?? undefined,
    paymentMethod: url.searchParams.get('paymentMethod') ?? undefined,
    status: url.searchParams.get('status') ?? undefined,
    channel: url.searchParams.get('channel') ?? undefined,
    dateFrom: url.searchParams.get('dateFrom') ?? undefined,
    dateTo: url.searchParams.get('dateTo') ?? undefined,
    q: url.searchParams.get('q') ?? undefined,
  };

  let where;
  try {
    where = buildOrderWhereClause(filters);
  } catch (err) {
    if (err instanceof OrderValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const orders = await prisma.order.findMany({
    where,
    include: {
      assignee: {
        select: { name: true },
      },
    },
    orderBy: [{ createdAt: 'desc' }],
  });

  const csvContent = ordersToExcelCsv(orders);
  const filename = `don-hang-${getVnDateKey(new Date())}.csv`;

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
