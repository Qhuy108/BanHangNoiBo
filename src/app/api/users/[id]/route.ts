import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-server';
import { prisma } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { canManageUsers } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }
  if (!canManageUsers(user)) {
    return NextResponse.json(
      { error: 'Chỉ Trưởng nhóm mới có quyền chỉnh sửa thành viên.' },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  }

  const updateData: {
    name?: string;
    email?: string;
    telegramUsername?: string | null;
    passwordHash?: string;
  } = {};

  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return NextResponse.json({ error: 'Tên thành viên không được để trống.' }, { status: 400 });
    }
    updateData.name = name;
  }

  if (body.email !== undefined) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Email không hợp lệ.' }, { status: 400 });
    }
    updateData.email = email;
  }

  if (body.telegramUsername !== undefined) {
    if (body.telegramUsername === null) {
      updateData.telegramUsername = null;
    } else if (typeof body.telegramUsername === 'string') {
      const cleaned = body.telegramUsername.trim().replace(/^@+/, '');
      updateData.telegramUsername = cleaned || null;
    } else {
      return NextResponse.json({ error: 'Username Telegram không hợp lệ.' }, { status: 400 });
    }
  }

  if (body.newPassword !== undefined && body.newPassword !== '') {
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: 'Mật khẩu mới phải có tối thiểu 6 ký tự.' },
        { status: 400 },
      );
    }
    updateData.passwordHash = hashPassword(newPassword);
  }

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json({ error: 'Không có thông tin nào để cập nhật.' }, { status: 400 });
  }

  try {
    const updated = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        telegramUsername: true,
      },
    });
    return NextResponse.json({ member: updated });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2025') {
        return NextResponse.json({ error: 'Không tìm thấy thành viên.' }, { status: 404 });
      }
      if (err.code === 'P2002') {
        return NextResponse.json({ error: 'Email này đã được sử dụng.' }, { status: 409 });
      }
    }
    return NextResponse.json({ error: 'Không thể cập nhật thành viên.' }, { status: 500 });
  }
}
