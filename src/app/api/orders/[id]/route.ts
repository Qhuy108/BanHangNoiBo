import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-server';
import { prisma } from '@/lib/db';
import { OrderValidationError, validateUpdateOrderInput } from '@/lib/orders';
import { canDeleteOrder, canModifyOrder } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

function revalidateOrderPages() {
  for (const path of ['/', '/orders', '/dashboard', '/chat']) {
    revalidatePath(path);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      assigneeId: true,
      channel: true,
      deliveryAddress: true,
      scheduledAt: true,
      status: true,
      deliveredAt: true,
    },
  });

  if (!existing) {
    return NextResponse.json({ error: 'Không tìm thấy đơn hàng.' }, { status: 404 });
  }

  if (!canModifyOrder(user, existing)) {
    return NextResponse.json(
      { error: 'Bạn chỉ được phép sửa đơn hàng của chính mình.' },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  let updateData;
  try {
    updateData = validateUpdateOrderInput(body, existing);
  } catch (err) {
    if (err instanceof OrderValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json({ error: 'Không có trường nào cần cập nhật.' }, { status: 400 });
  }

  try {
    const updated = await prisma.order.update({
      where: { id },
      data: updateData,
      include: {
        assignee: {
          select: {
            id: true,
            name: true,
            role: true,
            telegramUsername: true,
          },
        },
      },
    });
    revalidateOrderPages();
    return NextResponse.json({ order: updated });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return NextResponse.json({ error: 'Không tìm thấy đơn hàng.' }, { status: 404 });
    }
    throw err;
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  if (!canDeleteOrder(user)) {
    return NextResponse.json(
      { error: 'Chỉ Trưởng nhóm mới có quyền xóa vĩnh viễn đơn hàng.' },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  try {
    await prisma.order.delete({ where: { id } });
    revalidateOrderPages();
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return NextResponse.json({ error: 'Không tìm thấy đơn hàng.' }, { status: 404 });
    }
    throw err;
  }
}
