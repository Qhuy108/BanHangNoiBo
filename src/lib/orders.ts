import type { OrderStatus, PaymentMethod, Prisma, SalesChannel } from '@prisma/client';
import { resolveOrderAssigneeId } from './permissions';
import { calculateOrderTotal } from './pricing';
import type { SessionUser } from './session';
import type { OrderItem, OrderAssignee } from './types';
import { getVnDateRangeBounds, getVnDayBounds, parseVnDateTimeLocal } from './time';

export class OrderValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderValidationError';
  }
}

export interface OrderFilterParams {
  assigneeId?: string;
  paymentMethod?: string;
  status?: string;
  channel?: string;
  dateFrom?: string;
  dateTo?: string;
  q?: string;
  scope?: string;
}

const VALID_CHANNELS = new Set<SalesChannel>(['FACEBOOK', 'TIKTOK', 'ZALO', 'DIRECT']);
const VALID_PAYMENTS = new Set<PaymentMethod>(['TRANSFER', 'COD']);
const VALID_STATUSES = new Set<OrderStatus>(['PENDING', 'DELIVERED', 'CANCELLED']);
const MAX_QUANTITY = 100_000;
const MAX_PG_INT = 2_147_483_647;

function parseEnum<T extends string>(value: unknown, allowed: Set<T>, label: string): T {
  if (typeof value !== 'string' || !allowed.has(value as T)) {
    throw new OrderValidationError(`${label} không hợp lệ.`);
  }
  return value as T;
}

function parseOptionalString(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new OrderValidationError('Giá trị văn bản không hợp lệ.');
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function parseStrictNonNegativeInt(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      return Number.isSafeInteger(num) ? num : null;
    }
  }
  return null;
}

function parsePositiveInt(value: unknown, label: string): number {
  const num = parseStrictNonNegativeInt(value);
  if (num === null || num < 1 || num > MAX_QUANTITY) {
    throw new OrderValidationError(`${label} phải là số nguyên từ 1 đến ${MAX_QUANTITY}.`);
  }
  return num;
}

function parseExplicitTotalAmount(value: unknown): number {
  const num = parseStrictNonNegativeInt(value);
  if (num === null || num > MAX_PG_INT) {
    throw new OrderValidationError(
      `Tổng tiền phải là số nguyên từ 0 đến ${MAX_PG_INT.toLocaleString('en-US')}.`,
    );
  }
  return num;
}

function parseTotalAmount(value: unknown, quantity: number): number {
  if (value === undefined || value === null || value === '') {
    return calculateOrderTotal(quantity);
  }
  return parseExplicitTotalAmount(value);
}

function parseScheduledDateInput(value: unknown): Date {
  if (typeof value !== 'string' || !value.trim()) {
    throw new OrderValidationError('Vui lòng chọn giờ hẹn giao hàng.');
  }
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(trimmed)) {
    try {
      return parseVnDateTimeLocal(trimmed);
    } catch {
      throw new OrderValidationError('Giờ hẹn giao hàng không hợp lệ.');
    }
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new OrderValidationError('Giờ hẹn giao hàng không hợp lệ.');
  }
  return parsed;
}

export function validateCreateOrderInput(
  raw: unknown,
  user: SessionUser,
  now: Date = new Date(),
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new OrderValidationError('Dữ liệu đơn hàng không hợp lệ.');
  }
  const body = raw as Record<string, unknown>;
  if (body.mode !== undefined && body.mode !== 'DIRECT' && body.mode !== 'SCHEDULED') {
    throw new OrderValidationError('Chế độ tạo đơn không hợp lệ.');
  }
  const mode = body.mode === 'DIRECT' ? 'DIRECT' : 'SCHEDULED';
  const quantity = parsePositiveInt(body.quantity, 'Số lượng');
  const totalAmount = parseTotalAmount(body.totalAmount, quantity);
  const paymentMethod = parseEnum(body.paymentMethod, VALID_PAYMENTS, 'Phương thức thanh toán');
  const customerPhone = parseOptionalString(body.customerPhone);
  const note = parseOptionalString(body.note);
  const assigneeId = resolveOrderAssigneeId(
    user,
    typeof body.assigneeId === 'string' ? body.assigneeId : undefined,
  );

  if (mode === 'DIRECT') {
    const rawName = parseOptionalString(body.customerName);
    return {
      assigneeId,
      customerName: rawName ?? 'Khách lẻ',
      customerPhone,
      channel: 'DIRECT' as SalesChannel,
      deliveryAddress: null,
      scheduledAt: null,
      quantity,
      totalAmount,
      paymentMethod,
      status: 'DELIVERED' as OrderStatus,
      note,
      deliveredAt: now,
    };
  }

  const customerName = parseOptionalString(body.customerName);
  if (!customerName) {
    throw new OrderValidationError('Vui lòng nhập tên khách hàng.');
  }
  const deliveryAddress = parseOptionalString(body.deliveryAddress);
  if (!deliveryAddress) {
    throw new OrderValidationError('Vui lòng nhập địa điểm hẹn giao.');
  }
  const scheduledAt = parseScheduledDateInput(body.scheduledAt);
  const channel = body.channel
    ? parseEnum(body.channel, VALID_CHANNELS, 'Kênh bán')
    : ('FACEBOOK' as SalesChannel);

  return {
    assigneeId,
    customerName,
    customerPhone,
    channel,
    deliveryAddress,
    scheduledAt,
    quantity,
    totalAmount,
    paymentMethod,
    status: 'PENDING' as OrderStatus,
    note,
    deliveredAt: null,
  };
}

export interface ValidatedOrderUpdate {
  customerName?: string;
  customerPhone?: string | null;
  channel?: SalesChannel;
  deliveryAddress?: string | null;
  scheduledAt?: Date | null;
  quantity?: number;
  totalAmount?: number;
  paymentMethod?: PaymentMethod;
  status?: OrderStatus;
  note?: string | null;
  deliveredAt?: Date | null;
  remindedUpcomingAt?: Date | null;
  remindedOverdueAt?: Date | null;
}

export function validateUpdateOrderInput(
  raw: unknown,
  existing: {
    channel?: SalesChannel;
    deliveryAddress?: string | null;
    scheduledAt: Date | null;
    status: OrderStatus;
    deliveredAt: Date | null;
  },
  now: Date = new Date(),
): ValidatedOrderUpdate {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new OrderValidationError('Dữ liệu cập nhật không hợp lệ.');
  }
  const body = raw as Record<string, unknown>;
  const updateData: ValidatedOrderUpdate = {};

  if (body.customerName !== undefined) {
    const name = parseOptionalString(body.customerName);
    if (!name) {
      throw new OrderValidationError('Tên khách hàng không được để trống.');
    }
    updateData.customerName = name;
  }

  if (body.customerPhone !== undefined) {
    updateData.customerPhone = parseOptionalString(body.customerPhone);
  }

  if (body.channel !== undefined) {
    updateData.channel = parseEnum(body.channel, VALID_CHANNELS, 'Kênh bán');
  }

  if (body.deliveryAddress !== undefined) {
    updateData.deliveryAddress = parseOptionalString(body.deliveryAddress);
  }

  if (body.quantity !== undefined) {
    const quantity = parsePositiveInt(body.quantity, 'Số lượng');
    updateData.quantity = quantity;
    if (body.totalAmount === undefined) {
      updateData.totalAmount = calculateOrderTotal(quantity);
    }
  }

  if (body.totalAmount !== undefined) {
    updateData.totalAmount = parseExplicitTotalAmount(body.totalAmount);
  }

  if (body.paymentMethod !== undefined) {
    updateData.paymentMethod = parseEnum(body.paymentMethod, VALID_PAYMENTS, 'Phương thức thanh toán');
  }

  if (body.note !== undefined) {
    updateData.note = parseOptionalString(body.note);
  }

  if (body.scheduledAt !== undefined) {
    if (body.scheduledAt === null || body.scheduledAt === '') {
      if (existing.scheduledAt !== null) {
        updateData.scheduledAt = null;
        updateData.remindedUpcomingAt = null;
        updateData.remindedOverdueAt = null;
      }
    } else {
      const nextScheduledAt = parseScheduledDateInput(body.scheduledAt);
      if (existing.scheduledAt?.getTime() !== nextScheduledAt.getTime()) {
        updateData.scheduledAt = nextScheduledAt;
        updateData.remindedUpcomingAt = null;
        updateData.remindedOverdueAt = null;
      }
    }
  }

  if (body.status !== undefined) {
    const nextStatus = parseEnum(body.status, VALID_STATUSES, 'Trạng thái đơn');
    updateData.status = nextStatus;
    if (nextStatus === 'DELIVERED') {
      updateData.deliveredAt = existing.deliveredAt ?? now;
    } else {
      updateData.deliveredAt = null;
    }
  }

  const effectiveStatus = updateData.status ?? existing.status;
  const effectiveChannel = updateData.channel ?? existing.channel;
  const effectiveAddress =
    updateData.deliveryAddress !== undefined ? updateData.deliveryAddress : existing.deliveryAddress;
  const effectiveScheduledAt =
    updateData.scheduledAt !== undefined ? updateData.scheduledAt : existing.scheduledAt;

  if (effectiveStatus === 'PENDING' && effectiveChannel !== 'DIRECT') {
    if (!effectiveAddress) {
      throw new OrderValidationError('Đơn chờ giao phải có địa điểm hẹn giao.');
    }
    if (!effectiveScheduledAt) {
      throw new OrderValidationError('Đơn chờ giao phải có giờ hẹn giao.');
    }
  }

  return updateData;
}

export function buildOrderWhereClause(
  filters: OrderFilterParams,
  now: Date = new Date(),
): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};

  if (filters.assigneeId?.trim()) {
    where.assigneeId = filters.assigneeId.trim();
  }

  if (filters.paymentMethod?.trim()) {
    where.paymentMethod = parseEnum(
      filters.paymentMethod.trim(),
      VALID_PAYMENTS,
      'Phương thức thanh toán',
    );
  }

  if (filters.channel?.trim()) {
    where.channel = parseEnum(filters.channel.trim(), VALID_CHANNELS, 'Kênh bán');
  }

  if (filters.q?.trim()) {
    const keyword = filters.q.trim();
    where.OR = [
      { customerName: { contains: keyword, mode: 'insensitive' } },
      { customerPhone: { contains: keyword, mode: 'insensitive' } },
      { deliveryAddress: { contains: keyword, mode: 'insensitive' } },
    ];
  }

  if (filters.scope === 'today') {
    const { end } = getVnDayBounds(now);
    where.status = 'PENDING';
    where.scheduledAt = { lte: end };
    return where;
  }

  if (filters.status?.trim()) {
    where.status = parseEnum(filters.status.trim(), VALID_STATUSES, 'Trạng thái đơn');
  }

  if (filters.dateFrom?.trim() || filters.dateTo?.trim()) {
    try {
      const { start, end } = getVnDateRangeBounds(
        filters.dateFrom?.trim() || undefined,
        filters.dateTo?.trim() || undefined,
      );
      where.createdAt = {
        ...(start ? { gte: start } : {}),
        ...(end ? { lte: end } : {}),
      };
    } catch {
      throw new OrderValidationError('Khoảng ngày lọc không hợp lệ (cần YYYY-MM-DD).');
    }
  }

  return where;
}

export interface SerializableOrderRecord {
  id: string;
  assigneeId: string;
  assignee: OrderAssignee;
  customerName: string;
  customerPhone: string | null;
  channel: SalesChannel;
  deliveryAddress: string | null;
  scheduledAt: Date | null;
  quantity: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  note: string | null;
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Chuyển Date fields từ Prisma Order sang chuỗi ISO để truyền an toàn qua SSR → Client. */
export function serializeOrderItem(order: SerializableOrderRecord): OrderItem {
  return {
    id: order.id,
    assigneeId: order.assigneeId,
    assignee: order.assignee,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    channel: order.channel,
    deliveryAddress: order.deliveryAddress,
    scheduledAt: order.scheduledAt ? order.scheduledAt.toISOString() : null,
    quantity: order.quantity,
    totalAmount: order.totalAmount,
    paymentMethod: order.paymentMethod,
    status: order.status,
    note: order.note,
    deliveredAt: order.deliveredAt ? order.deliveredAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

/** Kiểm tra một đơn hàng có nằm trong hàng đợi Cần giao hôm nay hay không. */
export function belongsInTodayQueue(
  order: Pick<OrderItem, 'status' | 'scheduledAt'>,
  now: Date = new Date(),
): boolean {
  if (order.status !== 'PENDING' || !order.scheduledAt) {
    return false;
  }
  const { end } = getVnDayBounds(now);
  return new Date(order.scheduledAt).getTime() <= end.getTime();
}

/** Sắp xếp hàng đợi hôm nay theo giờ hẹn tăng dần, rồi theo thời điểm tạo. */
export function sortTodayOrders(list: readonly OrderItem[]): OrderItem[] {
  return [...list].sort((a, b) => {
    const sa = a.scheduledAt ? new Date(a.scheduledAt).getTime() : Number.MAX_SAFE_INTEGER;
    const sb = b.scheduledAt ? new Date(b.scheduledAt).getTime() : Number.MAX_SAFE_INTEGER;
    if (sa !== sb) return sa - sb;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

/** Loại bỏ các đơn đang chốt hoặc vừa chốt thành công để tránh stale refresh làm bật ngược lại UI. */
export function reconcileTodayOrders(
  incoming: readonly OrderItem[],
  suppressedIds: ReadonlyMap<string, 'in_flight' | 'done'>,
): OrderItem[] {
  return incoming.filter((item) => !suppressedIds.has(item.id));
}
