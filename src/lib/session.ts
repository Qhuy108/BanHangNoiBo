import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE_NAME = 'session_token';
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export type UserRole = 'LEADER' | 'MEMBER';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET phải được cấu hình với ít nhất 16 ký tự');
  }
  return new TextEncoder().encode(secret);
}

/** Ký JWT HS256 (Edge-safe, chỉ dùng jose). */
export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());
}

/** Xác thực JWT HS256 và trả về SessionUser hoặc null nếu không hợp lệ. */
export async function verifySessionToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token) {
    return null;
  }
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ['HS256'],
    });
    const id = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    const name = typeof payload.name === 'string' ? payload.name : '';
    const role = payload.role === 'LEADER' || payload.role === 'MEMBER' ? payload.role : null;

    if (!id || !email || !name || !role) {
      return null;
    }
    return { id, email, name, role };
  } catch {
    return null;
  }
}
