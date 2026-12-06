import type { OrderStatus, PaymentMethod, Prisma, SalesChannel } from '@prisma/client';
import { resolveOrderAssigneeId } from './permissions';
import { calculateOrderTotal } from './pricing';
import type { SessionUser } from './session';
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

function parsePositiveInt(value: unknown, label: string): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(num) || num < 1) {
    throw new OrderValidationError(`${label} phải là số nguyên >= 1.`);
  }
  return num;
}

function parseTotalAmount(value: unknown, quantity: number): number {
  if (value === undefined || value === null || value === '') {
    return calculateOrderTotal(quantity);
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(num) || num < 0) {
    throw new OrderValidationError('Tổng tiền phải là số nguyên >= 0.');
  }
  return num;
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
  if (!raw || typeof raw !== 'object') {
    throw new OrderValidationError('Dữ liệu đơn hàng không hợp lệ.');
  }
  const body = raw as Record<string, unknown>;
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
    scheduledAt: Date | null;
    status: OrderStatus;
    deliveredAt: Date | null;
  },
  now: Date = new Date(),
): ValidatedOrderUpdate {
  if (!raw || typeof raw !== 'object') {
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
    const num = typeof body.totalAmount === 'number' ? body.totalAmount : Number(body.totalAmount);
    if (!Number.isInteger(num) || num < 0) {
      throw new OrderValidationError('Tổng tiền phải là số nguyên >= 0.');
    }
    updateData.totalAmount = num;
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
