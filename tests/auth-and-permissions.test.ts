import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '@/lib/password';
import {
  canDeleteOrder,
  canManageUsers,
  canModifyOrder,
  resolveOrderAssigneeId,
} from '@/lib/permissions';
import { signSessionToken, verifySessionToken, type SessionUser } from '@/lib/session';

describe('password hashing (Node scrypt)', () => {
  it('verifies matching password and rejects wrong or malformed hashes', () => {
    const hash = hashPassword('MatKhau123!');
    expect(hash).toContain(':');
    expect(verifyPassword('MatKhau123!', hash)).toBe(true);
    expect(verifyPassword('SaiMatKhau', hash)).toBe(false);
    expect(verifyPassword('MatKhau123!', 'malformed-hash')).toBe(false);
    expect(verifyPassword('MatKhau123!', '')).toBe(false);
  });
});

describe('session JWT (Edge-safe jose)', () => {
  it('round-trips session payload and rejects tampered tokens', async () => {
    process.env.JWT_SECRET = 'test-secret-key-with-at-least-32-chars';
    const user: SessionUser = {
      id: 'usr_1',
      email: 'leader@nhom.local',
      name: 'Trưởng nhóm',
      role: 'LEADER',
    };

    const token = await signSessionToken(user);
    const verified = await verifySessionToken(token);
    expect(verified).toEqual(user);

    const tampered = `${token.slice(0, -4)}abcd`;
    expect(await verifySessionToken(tampered)).toBeNull();
    expect(await verifySessionToken('not-a-jwt')).toBeNull();
  });
});

describe('RBAC permissions', () => {
  const leader: SessionUser = {
    id: 'u_leader',
    email: 'leader@nhom.local',
    name: 'Trưởng nhóm',
    role: 'LEADER',
  };
  const memberA: SessionUser = {
    id: 'u_member_a',
    email: 'tv2@nhom.local',
    name: 'Thành viên 2',
    role: 'MEMBER',
  };

  it('enforces order modification rights', () => {
    expect(canModifyOrder(memberA, { assigneeId: 'u_member_a' })).toBe(true);
    expect(canModifyOrder(memberA, { assigneeId: 'u_member_b' })).toBe(false);
    expect(canModifyOrder(leader, { assigneeId: 'u_member_b' })).toBe(true);
  });

  it('allows only LEADER to delete orders and manage users', () => {
    expect(canDeleteOrder(memberA)).toBe(false);
    expect(canDeleteOrder(leader)).toBe(true);
    expect(canManageUsers(memberA)).toBe(false);
    expect(canManageUsers(leader)).toBe(true);
  });

  it('forces MEMBER assigneeId to self while allowing LEADER to assign anyone', () => {
    expect(resolveOrderAssigneeId(memberA, 'u_member_b')).toBe('u_member_a');
    expect(resolveOrderAssigneeId(memberA)).toBe('u_member_a');
    expect(resolveOrderAssigneeId(leader, 'u_member_b')).toBe('u_member_b');
    expect(resolveOrderAssigneeId(leader)).toBe('u_leader');
  });
});
