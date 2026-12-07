import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-server';
import { prisma } from '@/lib/db';
import {
  buildOrderWhereClause,
  OrderValidationError,
  validateCreateOrderInput,
} from '@/lib/orders';

export const dynamic = 'force-dynamic';

const ORDER_INCLUDE = {
  assignee: {
    select: {
      id: true,
      name: true,
      role: true,
      telegramUsername: true,
    },
  },
} as const;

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
    scope: url.searchParams.get('scope') ?? undefined,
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

  const countOnly = url.searchParams.get('countOnly') === '1';
  if (countOnly) {
    const count = await prisma.order.count({ where });
    return NextResponse.json({ count }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const orderBy =
    filters.scope === 'today'
      ? [{ scheduledAt: 'asc' as const }, { createdAt: 'asc' as const }]
      : [{ createdAt: 'desc' as const }];

  const orders = await prisma.order.findMany({
    where,
    include: ORDER_INCLUDE,
    orderBy,
  });

  return NextResponse.json({ orders }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  let data;
  try {
    data = validateCreateOrderInput(body, user);
  } catch (err) {
    if (err instanceof OrderValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  if (data.assigneeId !== user.id) {
    const targetUser = await prisma.user.findUnique({
      where: { id: data.assigneeId },
      select: { id: true },
    });
    if (!targetUser) {
      return NextResponse.json({ error: 'Thành viên phụ trách không tồn tại.' }, { status: 400 });
    }
  }

  const order = await prisma.order.create({
    data,
    include: ORDER_INCLUDE,
  });

  for (const path of ['/', '/orders', '/dashboard', '/chat']) {
    revalidatePath(path);
  }

  return NextResponse.json({ order }, { status: 201 });
}
