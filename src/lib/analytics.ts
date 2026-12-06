import type { OrderStatus, PaymentMethod, SalesChannel } from '@prisma/client';

export interface AnalyticsUser {
  id: string;
  name: string;
}

export interface AnalyticsOrder {
  assigneeId: string;
  channel: SalesChannel;
  quantity: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
}

export interface MemberLeaderboardRow {
  userId: string;
  name: string;
  deliveredOrders: number;
  totalQuantity: number;
  totalRevenue: number;
  codCollected: number;
}

export interface ChannelStatsRow {
  channel: SalesChannel;
  deliveredOrders: number;
  totalQuantity: number;
  totalRevenue: number;
}

export interface DashboardStats {
  totals: {
    deliveredOrders: number;
    totalQuantity: number;
    totalRevenue: number;
    codCollected: number;
  };
  leaderboard: MemberLeaderboardRow[];
  byChannel: ChannelStatsRow[];
}

const CHANNEL_ORDER: readonly SalesChannel[] = ['FACEBOOK', 'TIKTOK', 'ZALO', 'DIRECT'];

/** Tính KPI nhóm, xếp hạng 4 thành viên và thống kê kênh bán từ danh sách đơn. */
export function computeDashboardStats(
  users: readonly AnalyticsUser[],
  orders: readonly AnalyticsOrder[],
): DashboardStats {
  const memberMap = new Map<string, MemberLeaderboardRow>();
  for (const user of users) {
    memberMap.set(user.id, {
      userId: user.id,
      name: user.name,
      deliveredOrders: 0,
      totalQuantity: 0,
      totalRevenue: 0,
      codCollected: 0,
    });
  }

  const channelMap = new Map<SalesChannel, ChannelStatsRow>();
  for (const channel of CHANNEL_ORDER) {
    channelMap.set(channel, {
      channel,
      deliveredOrders: 0,
      totalQuantity: 0,
      totalRevenue: 0,
    });
  }

  const totals = {
    deliveredOrders: 0,
    totalQuantity: 0,
    totalRevenue: 0,
    codCollected: 0,
  };

  for (const order of orders) {
    if (order.status !== 'DELIVERED') {
      continue;
    }

    totals.deliveredOrders += 1;
    totals.totalQuantity += order.quantity;
    totals.totalRevenue += order.totalAmount;
    if (order.paymentMethod === 'COD') {
      totals.codCollected += order.totalAmount;
    }

    const memberRow = memberMap.get(order.assigneeId);
    if (memberRow) {
      memberRow.deliveredOrders += 1;
      memberRow.totalQuantity += order.quantity;
      memberRow.totalRevenue += order.totalAmount;
      if (order.paymentMethod === 'COD') {
        memberRow.codCollected += order.totalAmount;
      }
    }

    const channelRow = channelMap.get(order.channel);
    if (channelRow) {
      channelRow.deliveredOrders += 1;
      channelRow.totalQuantity += order.quantity;
      channelRow.totalRevenue += order.totalAmount;
    }
  }

  const leaderboard = Array.from(memberMap.values()).sort(
    (a, b) => b.totalRevenue - a.totalRevenue || b.deliveredOrders - a.deliveredOrders,
  );
  const byChannel = CHANNEL_ORDER.map((ch) => channelMap.get(ch)!);

  return { totals, leaderboard, byChannel };
}
