import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { prisma } from './db';
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  type SessionUser,
  verifySessionToken,
} from './session';

export interface CurrentUser extends SessionUser {
  telegramUsername: string | null;
}

/** Lấy thông tin user đang đăng nhập từ cookie JWT và đồng bộ mới nhất từ DB. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) {
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      telegramUsername: true,
    },
  });

  if (!dbUser) {
    return null;
  }

  return dbUser;
}

function isCookieSecure(): boolean {
  const raw = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (raw === 'false') {
    return false;
  }
  if (raw === 'true') {
    return true;
  }
  return process.env.NODE_ENV === 'production';
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isCookieSecure(),
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: '/',
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isCookieSecure(),
    maxAge: 0,
    path: '/',
  });
}
