import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-server';
import { prisma } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/password';

export const dynamic = 'force-dynamic';

function normalizeTelegramUsername(raw: unknown): string | null | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (raw === null) {
    return null;
  }
  if (typeof raw !== 'string') {
    throw new Error('telegramUsername không hợp lệ');
  }
  const cleaned = raw.trim().replace(/^@+/, '');
  return cleaned ? cleaned : null;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const members = await prisma.user.findMany({
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      telegramUsername: true,
    },
  });

  return NextResponse.json({ user, members });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  }

  let telegramUsername: string | null | undefined;
  try {
    telegramUsername = normalizeTelegramUsername(body.telegramUsername);
  } catch {
    return NextResponse.json({ error: 'Username Telegram không hợp lệ.' }, { status: 400 });
  }

  const updateData: { telegramUsername?: string | null; passwordHash?: string } = {};
  if (telegramUsername !== undefined) {
    updateData.telegramUsername = telegramUsername;
  }

  const hasPasswordChange = body.newPassword !== undefined || body.currentPassword !== undefined;
  if (hasPasswordChange) {
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (!currentPassword || newPassword.length < 6) {
      return NextResponse.json(
        { error: 'Cần nhập mật khẩu hiện tại và mật khẩu mới tối thiểu 6 ký tự.' },
        { status: 400 },
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (!dbUser || !verifyPassword(currentPassword, dbUser.passwordHash)) {
      return NextResponse.json({ error: 'Mật khẩu hiện tại không đúng.' }, { status: 400 });
    }
    updateData.passwordHash = hashPassword(newPassword);
  }

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json({ user });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: updateData,
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      telegramUsername: true,
    },
  });

  return NextResponse.json({ user: updated });
}
