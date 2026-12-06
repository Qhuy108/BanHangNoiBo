export type UserRole = 'LEADER' | 'MEMBER';
export type SalesChannel = 'FACEBOOK' | 'TIKTOK' | 'ZALO' | 'DIRECT';
export type PaymentMethod = 'TRANSFER' | 'COD';
export type OrderStatus = 'PENDING' | 'DELIVERED' | 'CANCELLED';

export interface MemberItem {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  telegramUsername: string | null;
}

export interface OrderAssignee {
  id: string;
  name: string;
  role: UserRole;
  telegramUsername: string | null;
}

export interface OrderItem {
  id: string;
  assigneeId: string;
  assignee: OrderAssignee;
  customerName: string;
  customerPhone: string | null;
  channel: SalesChannel;
  deliveryAddress: string | null;
  scheduledAt: string | null;
  quantity: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  note: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardData {
  totals: {
    deliveredOrders: number;
    totalQuantity: number;
    totalRevenue: number;
    codCollected: number;
  };
  leaderboard: Array<{
    userId: string;
    name: string;
    deliveredOrders: number;
    totalQuantity: number;
    totalRevenue: number;
    codCollected: number;
  }>;
  byChannel: Array<{
    channel: SalesChannel;
    deliveredOrders: number;
    totalQuantity: number;
    totalRevenue: number;
  }>;
}

export const CHANNEL_LABELS: Record<SalesChannel, string> = {
  FACEBOOK: 'Facebook',
  TIKTOK: 'TikTok',
  ZALO: 'Zalo',
  DIRECT: 'Chào trực tiếp',
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  TRANSFER: 'Đã CK',
  COD: 'Thu COD',
};

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Chưa giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
};
