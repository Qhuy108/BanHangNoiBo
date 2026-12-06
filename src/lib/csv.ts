import type { OrderStatus, PaymentMethod, SalesChannel } from '@prisma/client';
import { formatVnDateTime } from './time';

export interface CsvExportOrder {
  id: string;
  customerName: string;
  customerPhone: string | null;
  channel: SalesChannel;
  deliveryAddress: string | null;
  scheduledAt: Date | null;
  quantity: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  deliveredAt: Date | null;
  createdAt: Date;
  note: string | null;
  assignee: {
    name: string;
  };
}

const CHANNEL_LABELS: Record<SalesChannel, string> = {
  FACEBOOK: 'Facebook',
  TIKTOK: 'TikTok',
  ZALO: 'Zalo',
  DIRECT: 'Chào trực tiếp',
};

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  TRANSFER: 'Đã chuyển khoản',
  COD: 'Thu COD',
};

const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Chưa giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
};

const FORMULA_PREFIX_RE = /^[\s\u00A0]*[=+\-@]|^[\t\r\n]/;

/** Escape một ô CSV theo RFC-4180 và vô hiệu hóa công thức Excel (formula injection). */
export function escapeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) {
    return '';
  }
  let text = String(raw);
  if (FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Xuất danh sách đơn hàng thành chuỗi CSV chuẩn UTF-8 BOM cho Excel Windows. */
export function ordersToExcelCsv(orders: readonly CsvExportOrder[]): string {
  const headers = [
    'Mã đơn',
    'Thành viên phụ trách',
    'Tên khách hàng',
    'SĐT',
    'Kênh bán',
    'Địa điểm giao',
    'Giờ hẹn giao (VN)',
    'Số lượng',
    'Tổng tiền (VNĐ)',
    'Thanh toán',
    'Trạng thái',
    'Giờ giao thành công (VN)',
    'Ngày tạo đơn (VN)',
    'Ghi chú',
  ];

  const rows = [headers.map((h) => escapeCsvCell(h)).join(',')];

  for (const order of orders) {
    const row = [
      order.id,
      order.assignee.name,
      order.customerName,
      order.customerPhone ?? '',
      CHANNEL_LABELS[order.channel],
      order.deliveryAddress ?? '',
      order.scheduledAt ? formatVnDateTime(order.scheduledAt) : '',
      order.quantity,
      order.totalAmount,
      PAYMENT_LABELS[order.paymentMethod],
      STATUS_LABELS[order.status],
      order.deliveredAt ? formatVnDateTime(order.deliveredAt) : '',
      formatVnDateTime(order.createdAt),
      order.note ?? '',
    ];
    rows.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }

  return `\uFEFF${rows.join('\r\n')}`;
}
