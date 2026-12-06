export const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const UPCOMING_WINDOW_MS = 30 * 60 * 1000;

export type DeliveryUrgency = 'OVERDUE' | 'UPCOMING' | 'NORMAL';

function toVnShiftedDate(date: Date): Date {
  return new Date(date.getTime() + VN_OFFSET_MS);
}

/** Trả về chuỗi ngày YYYY-MM-DD theo múi giờ Việt Nam (UTC+7). */
export function getVnDateKey(date: Date = new Date()): string {
  const shifted = toVnShiftedDate(date);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Trả về mốc đầu ngày (00:00:00.000 VN) và cuối ngày (23:59:59.999 VN) dưới dạng UTC Date. */
export function getVnDayBounds(date: Date = new Date()): { start: Date; end: Date } {
  const shifted = toVnShiftedDate(date);
  const startUtcMs =
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0, 0, 0) -
    VN_OFFSET_MS;
  return {
    start: new Date(startUtcMs),
    end: new Date(startUtcMs + DAY_MS - 1),
  };
}

function parseDateKeyToUtcStart(dateKey: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) {
    throw new Error(`Định dạng ngày không hợp lệ (cần YYYY-MM-DD): ${dateKey}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0) - VN_OFFSET_MS;
  const check = toVnShiftedDate(new Date(utcMs));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Ngày không tồn tại: ${dateKey}`);
  }
  return new Date(utcMs);
}

/** Chuyển khoảng ngày YYYY-MM-DD (giờ VN) thành biên UTC để truy vấn DB. */
export function getVnDateRangeBounds(
  dateFrom?: string,
  dateTo?: string,
): { start?: Date; end?: Date } {
  const start = dateFrom ? parseDateKeyToUtcStart(dateFrom) : undefined;
  const end = dateTo
    ? new Date(parseDateKeyToUtcStart(dateTo).getTime() + DAY_MS - 1)
    : undefined;
  return { start, end };
}

/** Phân tích giá trị từ input <input type="datetime-local"> theo múi giờ Việt Nam (UTC+7). */
export function parseVnDateTimeLocal(input: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(input.trim());
  if (!match) {
    throw new Error(`Định dạng ngày giờ không hợp lệ: ${input}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    throw new Error(`Giá trị ngày giờ không hợp lệ: ${input}`);
  }

  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0) - VN_OFFSET_MS;
  const parsed = new Date(utcMs);
  const check = toVnShiftedDate(parsed);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Ngày không tồn tại: ${input}`);
  }
  return parsed;
}

/** Hiển thị giờ:phút theo múi giờ Asia/Ho_Chi_Minh (VD: 14:30). */
export function formatVnTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

/** Hiển thị đầy đủ giờ và ngày theo múi giờ Asia/Ho_Chi_Minh (VD: 14:30 06/12/2026). */
export function formatVnDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';

  return `${get('hour')}:${get('minute')} ${get('day')}/${get('month')}/${get('year')}`;
}

/** Định dạng Date thành chuỗi YYYY-MM-DDTHH:mm theo giờ VN để gắn vào input datetime-local. */
export function toVnDateTimeLocalInput(date: Date): string {
  const shifted = toVnShiftedDate(date);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hour = String(shifted.getUTCHours()).padStart(2, '0');
  const minute = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/** Trả về nhãn nhóm ngày tiếng Việt ('Hôm nay', 'Hôm qua', hoặc 'DD/MM/YYYY') theo UTC+7. */
export function formatVnDateGroupLabel(date: Date, now: Date = new Date()): string {
  const dateKey = getVnDateKey(date);
  const todayKey = getVnDateKey(now);
  if (dateKey === todayKey) {
    return 'Hôm nay';
  }
  const yesterdayKey = getVnDateKey(new Date(now.getTime() - DAY_MS));
  if (dateKey === yesterdayKey) {
    return 'Hôm qua';
  }
  const [year, month, day] = dateKey.split('-');
  return `${day}/${month}/${year}`;
}

/** Phân loại mức độ gấp của đơn PENDING dựa theo giờ hẹn giao. */
export function classifyDeliveryUrgency(
  scheduledAt: Date | null,
  now: Date = new Date(),
): DeliveryUrgency {
  if (!scheduledAt) {
    return 'NORMAL';
  }
  const diffMs = scheduledAt.getTime() - now.getTime();
  if (diffMs <= 0) {
    return 'OVERDUE';
  }
  if (diffMs <= UPCOMING_WINDOW_MS) {
    return 'UPCOMING';
  }
  return 'NORMAL';
}

/** Kiểm tra thời điểm hiện tại có nằm trong khung gửi tóm tắt sáng 08:00-08:30 giờ VN không. */
export function isVnMorningDigestWindow(now: Date = new Date()): boolean {
  const shifted = toVnShiftedDate(now);
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  return hour === 8 && minute >= 0 && minute <= 30;
}
