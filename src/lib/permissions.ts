import type { SessionUser } from './session';

/** Thành viên chỉ được sửa đơn của mình; Trưởng nhóm sửa được mọi đơn. */
export function canModifyOrder(user: SessionUser, order: { assigneeId: string }): boolean {
  if (user.role === 'LEADER') {
    return true;
  }
  return order.assigneeId === user.id;
}

/** Chỉ Trưởng nhóm mới được xóa vĩnh viễn đơn hàng. */
export function canDeleteOrder(user: SessionUser): boolean {
  return user.role === 'LEADER';
}

/** Chỉ Trưởng nhóm mới được đổi thông tin / đặt lại mật khẩu 4 thành viên. */
export function canManageUsers(user: SessionUser): boolean {
  return user.role === 'LEADER';
}

/** Ép assigneeId về chính user.id nếu là MEMBER; LEADER được phép chỉ định thành viên khác. */
export function resolveOrderAssigneeId(
  user: SessionUser,
  requestedAssigneeId?: string | null,
): string {
  const trimmed = requestedAssigneeId?.trim();
  if (user.role === 'LEADER' && trimmed) {
    return trimmed;
  }
  return user.id;
}
