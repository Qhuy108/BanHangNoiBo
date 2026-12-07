import type { OrderStatus, PaymentMethod, SalesChannel } from '@prisma/client';
import { computeDashboardStats } from '@/lib/analytics';
import { prisma } from '@/lib/db';
import { OrderValidationError, validateCreateOrderInput } from '@/lib/orders';
import { canModifyOrder, resolveOrderAssigneeId } from '@/lib/permissions';
import { formatVnd } from '@/lib/pricing';
import type { SessionUser } from '@/lib/session';
import {
  classifyDeliveryUrgency,
  formatVnDateTime,
  formatVnTime,
  getVnDateKey,
  getVnDateRangeBounds,
  getVnDayBounds,
  toVnDateTimeLocalInput,
} from '@/lib/time';

const DEFAULT_AI_BASE_URL = 'https://api.deploy.com/api/v1';
const DEFAULT_AI_MODEL = 'deepseek-ai/deepseek-v4.1-flash-1017';
const DEFAULT_MAX_TOKENS = 2048;
const DEFAULT_AI_TIMEOUT_MS = 35_000;
const MAX_CHAT_HISTORY = 10;
const MAX_CHAT_MESSAGE_CHARS = 2000;
const MAX_TOOL_ROUNDS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AiUserRecord {
  id: string;
  name: string;
}

export interface AiOrderRecord {
  id: string;
  assigneeId: string;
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
  assignee: {
    id: string;
    name: string;
  };
}

export interface AiOrderWhere {
  status?: OrderStatus;
  paymentMethod?: PaymentMethod;
  channel?: SalesChannel;
  assigneeId?: string;
  deliveredAt?: { gte?: Date; lte?: Date };
  OR?: Array<{
    customerName?: { contains: string; mode: 'insensitive' };
    customerPhone?: { contains: string; mode: 'insensitive' };
    deliveryAddress?: { contains: string; mode: 'insensitive' };
    note?: { contains: string; mode: 'insensitive' };
  }>;
}

export interface AiDb {
  user: {
    findMany(args?: {
      orderBy?: Array<{ role?: 'asc' | 'desc'; createdAt?: 'asc' | 'desc' }>;
      select?: { id: true; name: true };
    }): Promise<AiUserRecord[]>;
  };
  order: {
    findMany(args?: {
      where?: AiOrderWhere;
      include?: { assignee: { select: { id: true; name: true } } };
      orderBy?: Array<{ scheduledAt?: 'asc' | 'desc'; createdAt?: 'asc' | 'desc' }>;
      take?: number;
    }): Promise<AiOrderRecord[]>;
    findUnique(args: {
      where: { id: string };
      include?: { assignee: { select: { id: true; name: true } } };
    }): Promise<AiOrderRecord | null>;
  };
}

export interface PendingCreateOrderAction {
  type: 'CREATE_ORDER';
  payload: {
    mode: 'DIRECT' | 'SCHEDULED';
    customerName: string;
    customerPhone: string | null;
    channel: SalesChannel;
    deliveryAddress: string | null;
    scheduledAt: string | null;
    quantity: number;
    totalAmount: number;
    paymentMethod: PaymentMethod;
    note: string | null;
    assigneeId: string;
  };
  summary: {
    mode: 'DIRECT' | 'SCHEDULED';
    customerName: string;
    customerPhone: string | null;
    channel: SalesChannel;
    deliveryAddress: string | null;
    scheduledAtText: string | null;
    quantity: number;
    totalAmount: number;
    paymentMethod: PaymentMethod;
    assigneeName: string;
    note: string | null;
  };
}

export interface PendingMarkDeliveredAction {
  type: 'MARK_DELIVERED';
  orderId: string;
  summary: {
    customerName: string;
    customerPhone: string | null;
    quantity: number;
    totalAmount: number;
    paymentMethod: PaymentMethod;
    deliveryAddress: string | null;
    scheduledAtText: string | null;
    assigneeName: string;
  };
}

export type PendingAiAction = PendingCreateOrderAction | PendingMarkDeliveredAction;

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface TodayChatSummary {
  dateKey: string;
  deliveredOrders: number;
  totalRevenue: number;
  pendingOrders: number;
  overdueOrders: number;
}

export interface AiToolExecutionResult {
  ok: boolean;
  data?: unknown;
  error?: string;
  pendingAction: PendingAiAction | null;
}

export interface AiChatTurnResult {
  reply: string;
  pendingAction: PendingAiAction | null;
  toolsUsed: string[];
}

export interface AiRuntimeConfig {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
}

const ASSIGNEE_INCLUDE = {
  assignee: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

export const AI_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_today_summary',
      description:
        'Lấy tóm tắt doanh thu, số đơn đã giao trong hôm nay và danh sách đơn PENDING đang chờ giao / quá hạn.',
      parameters: {
        type: 'object',
        properties: {
          scope: {
            type: 'string',
            enum: ['today', 'week', 'month'],
            description: 'Khoảng thời gian thống kê đơn đã giao (mặc định today).',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_orders',
      description: 'Tìm kiếm đơn hàng theo tên khách, địa chỉ, ghi chú, trạng thái, kênh hoặc thành viên.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Từ khóa tên khách, địa chỉ hoặc ghi chú' },
          status: { type: 'string', enum: ['PENDING', 'DELIVERED', 'CANCELLED'] },
          paymentMethod: { type: 'string', enum: ['TRANSFER', 'COD'] },
          channel: { type: 'string', enum: ['FACEBOOK', 'TIKTOK', 'ZALO', 'DIRECT'] },
          assigneeName: { type: 'string', description: 'Tên thành viên phụ trách' },
          limit: { type: 'integer', description: 'Số lượng tối đa (1-20, mặc định 10)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_team_kpi',
      description: 'Xem bảng xếp hạng 4 thành viên và thống kê theo kênh bán (theo ngày giao thành công).',
      parameters: {
        type: 'object',
        properties: {
          period: {
            type: 'string',
            enum: ['today', 'week', 'month', 'all'],
            description: 'Kỳ thống kê: today, week, month hoặc all (mặc định month).',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_create_order',
      description:
        'Đề xuất thẻ xác nhận tạo đơn hàng mới (CHƯA lưu DB). Giá mặc định: 1 món = 15.000đ, >=2 món = 10.000đ/món.',
      parameters: {
        type: 'object',
        properties: {
          mode: {
            type: 'string',
            enum: ['DIRECT', 'SCHEDULED'],
            description: 'DIRECT = bán trực tiếp giao ngay; SCHEDULED = giao hẹn giờ/địa chỉ.',
          },
          customerName: { type: 'string', description: 'Tên khách hàng (DIRECT có thể bỏ trống)' },
          customerPhone: { type: 'string', description: 'SĐT khách (không bắt buộc)' },
          channel: { type: 'string', enum: ['FACEBOOK', 'TIKTOK', 'ZALO', 'DIRECT'] },
          deliveryAddress: { type: 'string', description: 'Bắt buộc khi mode = SCHEDULED' },
          scheduledAt: {
            type: 'string',
            description: 'Giờ hẹn theo giờ VN dạng YYYY-MM-DDTHH:mm (bắt buộc khi mode = SCHEDULED)',
          },
          quantity: { type: 'integer', description: 'Số lượng >= 1' },
          totalAmount: {
            type: 'integer',
            description: 'Tổng tiền VNĐ nếu khác giá mặc định (bỏ trống để tự tính 15k/10k)',
          },
          paymentMethod: {
            type: 'string',
            enum: ['COD', 'TRANSFER'],
            description: 'COD = thu tiền mặt khi giao; TRANSFER = đã chuyển khoản',
          },
          note: { type: 'string' },
          assigneeName: {
            type: 'string',
            description: 'Tên thành viên phụ trách (chỉ có hiệu lực nếu user là LEADER)',
          },
        },
        required: ['mode', 'quantity', 'paymentMethod'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_mark_delivered',
      description:
        'Đề xuất thẻ xác nhận đánh dấu 1 đơn PENDING là Đã giao (CHƯA lưu DB, luôn kiểm tra RBAC).',
      parameters: {
        type: 'object',
        properties: {
          orderId: { type: 'string', description: 'ID chính xác của đơn hàng nếu biết' },
          customerName: { type: 'string', description: 'Tên khách hàng của đơn PENDING cần chốt' },
        },
      },
    },
  },
] as const;

/** Che SĐT chỉ giữ tối đa 3 số cuối (VD 0901234567 -> ***567). */
export function maskPhone(phone: string | null | undefined): string | null {
  const trimmed = phone?.trim() ?? '';
  if (!trimmed) {
    return null;
  }
  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length <= 3) {
    return '***';
  }
  return `***${compact.slice(-3)}`;
}

function getVnPeriodBounds(period: string, now: Date): { start?: Date; end?: Date } {
  if (period === 'all') {
    return {};
  }
  const today = getVnDayBounds(now);
  if (period === 'week') {
    return {
      start: new Date(today.start.getTime() - 6 * DAY_MS),
      end: today.end,
    };
  }
  if (period === 'month') {
    const todayKey = getVnDateKey(now);
    const [year, month] = todayKey.split('-');
    return getVnDateRangeBounds(`${year}-${month}-01`, todayKey);
  }
  return today;
}

function serializeOrderForAi(order: AiOrderRecord, now: Date) {
  return {
    id: order.id,
    customerName: order.customerName,
    customerPhone: maskPhone(order.customerPhone),
    channel: order.channel,
    deliveryAddress: order.deliveryAddress,
    scheduledAt: order.scheduledAt ? formatVnDateTime(order.scheduledAt) : null,
    scheduledTime: order.scheduledAt ? formatVnTime(order.scheduledAt) : null,
    urgency:
      order.status === 'PENDING' ? classifyDeliveryUrgency(order.scheduledAt, now) : undefined,
    quantity: order.quantity,
    totalAmount: order.totalAmount,
    totalFormatted: formatVnd(order.totalAmount),
    paymentMethod: order.paymentMethod,
    status: order.status,
    assigneeName: order.assignee.name,
    note: order.note,
  };
}

function matchUserByName(
  users: readonly AiUserRecord[],
  name?: unknown,
): { match: AiUserRecord | null; ambiguous: boolean } {
  if (typeof name !== 'string' || !name.trim()) {
    return { match: null, ambiguous: false };
  }
  const q = name.trim().toLowerCase();
  const exact = users.find((u) => u.name.toLowerCase() === q);
  if (exact) {
    return { match: exact, ambiguous: false };
  }
  const partial = users.filter((u) => u.name.toLowerCase().includes(q));
  if (partial.length === 1) {
    return { match: partial[0], ambiguous: false };
  }
  return { match: null, ambiguous: partial.length > 1 };
}

/** Tổng hợp nhanh tình hình bán hàng hôm nay (dùng cho cả đầu trang /chat và AI tool). */
export async function getTodayChatSummary(
  db: AiDb = prisma as unknown as AiDb,
  now: Date = new Date(),
): Promise<TodayChatSummary> {
  const { start, end } = getVnDayBounds(now);
  const [deliveredToday, pendingOrders] = await Promise.all([
    db.order.findMany({
      where: { status: 'DELIVERED', deliveredAt: { gte: start, lte: end } },
      include: ASSIGNEE_INCLUDE,
    }),
    db.order.findMany({
      where: { status: 'PENDING' },
      include: ASSIGNEE_INCLUDE,
      orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'asc' }],
    }),
  ]);

  let totalRevenue = 0;
  for (const order of deliveredToday) {
    totalRevenue += order.totalAmount;
  }

  let overdueOrders = 0;
  for (const order of pendingOrders) {
    if (classifyDeliveryUrgency(order.scheduledAt, now) === 'OVERDUE') {
      overdueOrders += 1;
    }
  }

  return {
    dateKey: getVnDateKey(now),
    deliveredOrders: deliveredToday.length,
    totalRevenue,
    pendingOrders: pendingOrders.length,
    overdueOrders,
  };
}

/** Thực thi một tool AI trong ngữ cảnh user hiện tại (chỉ đọc hoặc đề xuất action có xác nhận). */
export async function executeAiToolCall(params: {
  name: string;
  args: Record<string, unknown>;
  user: SessionUser;
  db?: AiDb;
  now?: Date;
}): Promise<AiToolExecutionResult> {
  const { name, args, user, now = new Date() } = params;
  const db = params.db ?? (prisma as unknown as AiDb);

  if (name === 'get_today_summary') {
    const scope =
      args.scope === 'week' || args.scope === 'month' || args.scope === 'today'
        ? args.scope
        : 'today';
    const bounds = getVnPeriodBounds(scope, now);
    const [deliveredOrders, pendingOrders, users] = await Promise.all([
      db.order.findMany({
        where: {
          status: 'DELIVERED',
          deliveredAt: bounds.start || bounds.end ? { gte: bounds.start, lte: bounds.end } : undefined,
        },
        include: ASSIGNEE_INCLUDE,
      }),
      db.order.findMany({
        where: { status: 'PENDING' },
        include: ASSIGNEE_INCLUDE,
        orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'asc' }],
      }),
      db.user.findMany({ orderBy: [{ role: 'asc' }, { createdAt: 'asc' }], select: { id: true, name: true } }),
    ]);

    const stats = computeDashboardStats(users, deliveredOrders);
    const overdueCount = pendingOrders.filter(
      (o) => classifyDeliveryUrgency(o.scheduledAt, now) === 'OVERDUE',
    ).length;

    return {
      ok: true,
      pendingAction: null,
      data: {
        scope,
        dateVn: getVnDateKey(now),
        totals: stats.totals,
        pendingCount: pendingOrders.length,
        overdueCount,
        pendingOrders: pendingOrders.slice(0, 10).map((o) => serializeOrderForAi(o, now)),
      },
    };
  }

  if (name === 'search_orders') {
    const where: AiOrderWhere = {};
    if (args.status === 'PENDING' || args.status === 'DELIVERED' || args.status === 'CANCELLED') {
      where.status = args.status;
    }
    if (args.paymentMethod === 'COD' || args.paymentMethod === 'TRANSFER') {
      where.paymentMethod = args.paymentMethod;
    }
    if (
      args.channel === 'FACEBOOK' ||
      args.channel === 'TIKTOK' ||
      args.channel === 'ZALO' ||
      args.channel === 'DIRECT'
    ) {
      where.channel = args.channel;
    }
    if (typeof args.assigneeName === 'string' && args.assigneeName.trim()) {
      const users = await db.user.findMany({ select: { id: true, name: true } });
      const { match, ambiguous } = matchUserByName(users, args.assigneeName);
      if (match) {
        where.assigneeId = match.id;
      } else {
        return {
          ok: true,
          pendingAction: null,
          data: {
            orders: [],
            note: ambiguous
              ? 'Có nhiều thành viên khớp từ khóa, hãy nêu rõ họ tên đầy đủ.'
              : 'Không tìm thấy thành viên khớp tên.',
          },
        };
      }
    }
    if (typeof args.query === 'string' && args.query.trim()) {
      const q = args.query.trim();
      where.OR = [
        { customerName: { contains: q, mode: 'insensitive' } },
        { deliveryAddress: { contains: q, mode: 'insensitive' } },
        { note: { contains: q, mode: 'insensitive' } },
      ];
    }

    const rawLimit = typeof args.limit === 'number' ? Math.trunc(args.limit) : 10;
    const take = Math.max(1, Math.min(20, rawLimit));
    const orders = await db.order.findMany({
      where,
      include: ASSIGNEE_INCLUDE,
      orderBy: [{ createdAt: 'desc' }],
      take,
    });

    return {
      ok: true,
      pendingAction: null,
      data: {
        count: orders.length,
        orders: orders.map((o) => serializeOrderForAi(o, now)),
      },
    };
  }

  if (name === 'get_team_kpi') {
    const period =
      args.period === 'today' ||
      args.period === 'week' ||
      args.period === 'month' ||
      args.period === 'all'
        ? args.period
        : 'month';
    const bounds = getVnPeriodBounds(period, now);
    const [users, deliveredOrders] = await Promise.all([
      db.user.findMany({
        orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
        select: { id: true, name: true },
      }),
      db.order.findMany({
        where: {
          status: 'DELIVERED',
          deliveredAt: bounds.start || bounds.end ? { gte: bounds.start, lte: bounds.end } : undefined,
        },
        include: ASSIGNEE_INCLUDE,
      }),
    ]);

    const stats = computeDashboardStats(users, deliveredOrders);
    return {
      ok: true,
      pendingAction: null,
      data: {
        period,
        ...stats,
      },
    };
  }

  if (name === 'propose_create_order') {
    const users = await db.user.findMany({ select: { id: true, name: true } });
    const requestedName = typeof args.assigneeName === 'string' ? args.assigneeName.trim() : '';
    const { match: requestedMember, ambiguous } = matchUserByName(users, requestedName);
    if (user.role === 'LEADER' && requestedName && !requestedMember) {
      const memberNames = users.map((u) => u.name).join(', ');
      return {
        ok: false,
        pendingAction: null,
        error: ambiguous
          ? `Tên "${requestedName}" khớp nhiều thành viên (${memberNames}). Vui lòng nêu rõ tên.`
          : `Không tìm thấy thành viên "${requestedName}". Danh sách hiện tại: ${memberNames}.`,
      };
    }
    const finalAssigneeId = resolveOrderAssigneeId(user, requestedMember?.id);
    const finalAssigneeName =
      users.find((u) => u.id === finalAssigneeId)?.name ?? user.name;

    const rawInput = {
      mode: args.mode === 'DIRECT' ? 'DIRECT' : 'SCHEDULED',
      customerName: args.customerName,
      customerPhone: args.customerPhone,
      channel: args.channel,
      deliveryAddress: args.deliveryAddress,
      scheduledAt: args.scheduledAt,
      quantity: args.quantity,
      totalAmount: args.totalAmount,
      paymentMethod: args.paymentMethod,
      note: args.note,
      assigneeId: finalAssigneeId,
    };

    try {
      const validated = validateCreateOrderInput(rawInput, user, now);
      const scheduledAtIso = validated.scheduledAt ? validated.scheduledAt.toISOString() : null;
      const scheduledAtText = validated.scheduledAt ? formatVnDateTime(validated.scheduledAt) : null;
      const mode = rawInput.mode === 'DIRECT' ? 'DIRECT' : 'SCHEDULED';

      const pendingAction: PendingCreateOrderAction = {
        type: 'CREATE_ORDER',
        payload: {
          mode,
          customerName: validated.customerName,
          customerPhone: validated.customerPhone,
          channel: validated.channel,
          deliveryAddress: validated.deliveryAddress,
          scheduledAt: scheduledAtIso,
          quantity: validated.quantity,
          totalAmount: validated.totalAmount,
          paymentMethod: validated.paymentMethod,
          note: validated.note,
          assigneeId: validated.assigneeId,
        },
        summary: {
          mode,
          customerName: validated.customerName,
          customerPhone: maskPhone(validated.customerPhone),
          channel: validated.channel,
          deliveryAddress: validated.deliveryAddress,
          scheduledAtText,
          quantity: validated.quantity,
          totalAmount: validated.totalAmount,
          paymentMethod: validated.paymentMethod,
          assigneeName: finalAssigneeName,
          note: validated.note,
        },
      };

      return {
        ok: true,
        pendingAction,
        data: {
          status: 'PENDING_CONFIRMATION',
          summary: pendingAction.summary,
        },
      };
    } catch (err) {
      return {
        ok: false,
        pendingAction: null,
        error: err instanceof OrderValidationError ? err.message : 'Thông tin đơn chưa hợp lệ.',
      };
    }
  }

  if (name === 'propose_mark_delivered') {
    let target: AiOrderRecord | null = null;
    if (typeof args.orderId === 'string' && args.orderId.trim()) {
      target = await db.order.findUnique({
        where: { id: args.orderId.trim() },
        include: ASSIGNEE_INCLUDE,
      });
    } else if (typeof args.customerName === 'string' && args.customerName.trim()) {
      const candidates = await db.order.findMany({
        where: {
          status: 'PENDING',
          assigneeId: user.role === 'MEMBER' ? user.id : undefined,
          OR: [{ customerName: { contains: args.customerName.trim(), mode: 'insensitive' } }],
        },
        include: ASSIGNEE_INCLUDE,
        orderBy: [{ scheduledAt: 'asc' }],
        take: 5,
      });
      if (candidates.length > 1) {
        return {
          ok: false,
          pendingAction: null,
          error: 'Có nhiều đơn PENDING trùng tên khách, hãy hỏi người dùng chọn rõ đơn nào.',
          data: { matches: candidates.map((o) => serializeOrderForAi(o, now)) },
        };
      }
      target = candidates[0] ?? null;
    }

    if (!target) {
      return {
        ok: false,
        pendingAction: null,
        error: 'Không tìm thấy đơn PENDING phù hợp để đánh dấu Đã giao.',
      };
    }

    if (target.status !== 'PENDING') {
      return {
        ok: false,
        pendingAction: null,
        error: `Đơn của ${target.customerName} hiện không ở trạng thái Chưa giao.`,
      };
    }

    if (!canModifyOrder(user, target)) {
      return {
        ok: false,
        pendingAction: null,
        error: `Bạn chỉ có thể chốt đơn của chính mình (đơn này do ${target.assignee.name} phụ trách).`,
      };
    }

    const pendingAction: PendingMarkDeliveredAction = {
      type: 'MARK_DELIVERED',
      orderId: target.id,
      summary: {
        customerName: target.customerName,
        customerPhone: maskPhone(target.customerPhone),
        quantity: target.quantity,
        totalAmount: target.totalAmount,
        paymentMethod: target.paymentMethod,
        deliveryAddress: target.deliveryAddress,
        scheduledAtText: target.scheduledAt ? formatVnDateTime(target.scheduledAt) : null,
        assigneeName: target.assignee.name,
      },
    };

    return {
      ok: true,
      pendingAction,
      data: {
        status: 'PENDING_CONFIRMATION',
        orderId: target.id,
        summary: pendingAction.summary,
      },
    };
  }

  return {
    ok: false,
    pendingAction: null,
    error: `Tool không được hỗ trợ: ${name}`,
  };
}

function buildSystemPrompt(user: SessionUser, now: Date): string {
  return [
    'Bạn là Trợ lý AI bán hàng nội bộ của nhóm 4 thành viên (bán 1 sản phẩm: 1 món = 15.000đ, >= 2 món = 10.000đ/món).',
    `Người đang trò chuyện: ${user.name} (vai trò: ${user.role}).`,
    `Thời điểm hiện tại (giờ Việt Nam UTC+7): ${formatVnDateTime(now)} (${toVnDateTimeLocalInput(now)}).`,
    'Nguyên tắc bắt buộc:',
    '- Trả lời tiếng Việt ngắn gọn, rõ ràng, thực tế, không bịa số liệu.',
    '- Trình bày bằng gạch đầu dòng ngắn phù hợp màn hình điện thoại; KHÔNG dùng bảng Markdown (|---|), KHÔNG dùng dấu ** hoặc tiêu đề # vì giao diện hiển thị văn bản thuần.',
    '- Luôn gọi tool để lấy số liệu thật khi được hỏi doanh thu, đơn hàng, lịch giao hoặc KPI.',
    '- Số điện thoại khách hàng luôn được che dạng ***123; tuyệt đối không cố suy đoán SĐT đầy đủ.',
    '- Khi người dùng muốn TẠO ĐƠN hoặc ĐÁNH DẤU ĐÃ GIAO: gọi tối đa 1 lần propose_create_order hoặc propose_mark_delivered để tạo thẻ xác nhận (không tự tuyên bố đã lưu DB; nhắc người dùng bấm nút "Xác nhận lưu" ở thẻ bên dưới).',
    '- Nếu thiếu thông tin bắt buộc (VD thiếu phương thức thanh toán COD/TRANSFER hoặc giờ hẹn cho đơn giao hẹn), hỏi lại ngắn gọn trước khi gọi propose_create_order.',
  ].join('\n');
}

function sanitizeClientMessages(messages: readonly unknown[]): AiChatMessage[] {
  const recent = messages.slice(-MAX_CHAT_HISTORY * 2);
  const cleaned: AiChatMessage[] = [];
  for (const item of recent) {
    if (!item || typeof item !== 'object') continue;
    const msg = item as { role?: unknown; content?: unknown };
    if (msg.role !== 'user' && msg.role !== 'assistant') continue;
    if (typeof msg.content !== 'string') continue;
    const text = msg.content.trim().slice(0, MAX_CHAT_MESSAGE_CHARS);
    if (!text) continue;
    cleaned.push({ role: msg.role, content: text });
  }
  return cleaned.slice(-MAX_CHAT_HISTORY);
}

interface UpstreamToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

interface UpstreamChoiceMessage {
  role?: string;
  content?: string | null;
  reasoning_content?: string | null;
  tool_calls?: UpstreamToolCall[];
}

/** Thực hiện 1 lượt hội thoại AI kèm vòng lặp function calling tối đa 3 lượt. */
export async function runAiChatTurn(params: {
  user: SessionUser;
  messages: readonly unknown[];
  db?: AiDb;
  now?: Date;
  fetchImpl?: typeof fetch;
  config?: AiRuntimeConfig;
}): Promise<AiChatTurnResult> {
  const { user, now = new Date(), fetchImpl = fetch, config = {} } = params;
  const db = params.db ?? (prisma as unknown as AiDb);

  const baseUrl = (config.baseUrl ?? process.env.AI_BASE_URL ?? DEFAULT_AI_BASE_URL)
    .trim()
    .replace(/\/+$/, '');
  const apiKey = (config.apiKey ?? process.env.AI_API_KEY ?? '').trim();
  const model = (config.model ?? process.env.AI_MODEL ?? DEFAULT_AI_MODEL).trim();
  const timeoutMs = config.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;

  if (!apiKey) {
    throw new Error('AI_API_KEY chưa được cấu hình.');
  }

  const sanitized = sanitizeClientMessages(params.messages);
  if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== 'user') {
    throw new Error('Tin nhắn cuối phải thuộc về người dùng.');
  }

  const conversation: Array<Record<string, unknown>> = [
    { role: 'system', content: buildSystemPrompt(user, now) },
    ...sanitized,
  ];

  let latestPendingAction: PendingAiAction | null = null;
  const toolsUsed: string[] = [];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
    const allowTools = round < MAX_TOOL_ROUNDS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let data: { choices?: Array<{ message?: UpstreamChoiceMessage }> };
    try {
      const requestBody: Record<string, unknown> = {
        model,
        messages: conversation,
        temperature: 0.2,
        max_tokens: DEFAULT_MAX_TOKENS,
      };
      if (allowTools) {
        requestBody.tools = AI_TOOLS;
        requestBody.tool_choice = 'auto';
      }

      const response = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`AI upstream HTTP ${response.status}`);
      }
      data = (await response.json()) as { choices?: Array<{ message?: UpstreamChoiceMessage }> };
    } finally {
      clearTimeout(timer);
    }

    const msg = data.choices?.[0]?.message;
    if (!msg) {
      throw new Error('AI không trả về lựa chọn hợp lệ.');
    }

    const toolCalls = allowTools && Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (toolCalls.length === 0) {
      const replyText = (msg.content ?? '').trim();
      return {
        reply:
          replyText ||
          (latestPendingAction
            ? 'Em đã chuẩn bị sẵn thẻ thao tác bên dưới, anh kiểm tra và bấm "Xác nhận lưu" nhé.'
            : 'Em chưa nhận được câu trả lời rõ ràng từ AI, anh thử hỏi lại nhé.'),
        pendingAction: latestPendingAction,
        toolsUsed,
      };
    }

    // Bảo toàn reasoning_content (nếu model DeepSeek trả về) trong cuộc gọi tiếp theo; không trả về client.
    const assistantHistoryEntry: Record<string, unknown> = {
      role: 'assistant',
      content: msg.content ?? '',
      tool_calls: toolCalls,
    };
    if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.length > 0) {
      assistantHistoryEntry.reasoning_content = msg.reasoning_content;
    }
    conversation.push(assistantHistoryEntry);

    for (const call of toolCalls) {
      const fnName = call.function?.name ?? '';
      toolsUsed.push(fnName);
      let parsedArgs: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(call.function?.arguments || '{}');
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          parsedArgs = parsed as Record<string, unknown>;
        }
      } catch {
        parsedArgs = {};
      }

      const toolResult = await executeAiToolCall({
        name: fnName,
        args: parsedArgs,
        user,
        db,
        now,
      });
      if (toolResult.pendingAction) {
        latestPendingAction = toolResult.pendingAction;
      }

      conversation.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(
          toolResult.ok
            ? { ok: true, data: toolResult.data }
            : { ok: false, error: toolResult.error, data: toolResult.data },
        ),
      });
    }
  }

  return {
    reply: latestPendingAction
      ? 'Em đã chuẩn bị sẵn thẻ thao tác bên dưới, anh kiểm tra và bấm "Xác nhận lưu" nhé.'
      : 'Em đã tra cứu xong nhưng chưa tổng hợp kịp câu trả lời, anh thử hỏi ngắn gọn hơn nhé.',
    pendingAction: latestPendingAction,
    toolsUsed,
  };
}
