import { describe, expect, it } from 'vitest';
import { calculateOrderTotal, formatVnd } from '@/lib/pricing';
import {
  VN_OFFSET_MS,
  classifyDeliveryUrgency,
  formatVnDateGroupLabel,
  formatVnDateTime,
  formatVnTime,
  getVnDateKey,
  getVnDateRangeBounds,
  getVnDayBounds,
  isVnMorningDigestWindow,
  parseVnDateTimeLocal,
  toVnDateTimeLocalInput,
} from '@/lib/time';

describe('calculateOrderTotal', () => {
  it('calculates 15,000 VND for 1 item and 10,000 VND per item for 2+ items', () => {
    expect(calculateOrderTotal(1)).toBe(15000);
    expect(calculateOrderTotal(2)).toBe(20000);
    expect(calculateOrderTotal(3)).toBe(30000);
    expect(calculateOrderTotal(5)).toBe(50000);
  });

  it('throws on invalid quantities', () => {
    expect(() => calculateOrderTotal(0)).toThrow();
    expect(() => calculateOrderTotal(-2)).toThrow();
    expect(() => calculateOrderTotal(1.5)).toThrow();
    expect(() => calculateOrderTotal(Number.NaN)).toThrow();
  });
});

describe('formatVnd', () => {
  it('formats Vietnamese currency consistently', () => {
    expect(formatVnd(15000)).toBe('15.000đ');
    expect(formatVnd(0)).toBe('0đ');
    expect(formatVnd(120000)).toBe('120.000đ');
    expect(formatVnd(1500000)).toBe('1.500.000đ');
  });
});

describe('Vietnam timezone (UTC+7) helpers', () => {
  it('uses UTC+7 offset constant', () => {
    expect(VN_OFFSET_MS).toBe(7 * 60 * 60 * 1000);
  });

  it('computes VN date key across UTC midnight boundary', () => {
    expect(getVnDateKey(new Date('2026-12-06T16:59:59.000Z'))).toBe('2026-12-06');
    expect(getVnDateKey(new Date('2026-12-06T17:30:00.000Z'))).toBe('2026-12-07');
  });

  it('computes exact VN day bounds in UTC', () => {
    const { start, end } = getVnDayBounds(new Date('2026-12-06T17:30:00.000Z'));
    expect(start.toISOString()).toBe('2026-12-06T17:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-07T16:59:59.999Z');
  });

  it('computes VN date range bounds from YYYY-MM-DD strings', () => {
    const { start, end } = getVnDateRangeBounds('2026-12-06', '2026-12-07');
    expect(start?.toISOString()).toBe('2026-12-05T17:00:00.000Z');
    expect(end?.toISOString()).toBe('2026-12-07T16:59:59.999Z');
  });

  it('parses datetime-local string as Vietnam time', () => {
    const parsed = parseVnDateTimeLocal('2026-12-06T14:30');
    expect(parsed.toISOString()).toBe('2026-12-06T07:30:00.000Z');
    expect(() => parseVnDateTimeLocal('invalid-date')).toThrow();
  });

  it('formats time and datetime explicitly in Asia/Ho_Chi_Minh regardless of server TZ', () => {
    const utcDate = new Date('2026-12-06T07:30:00.000Z');
    expect(formatVnTime(utcDate)).toBe('14:30');
    expect(formatVnDateTime(utcDate)).toBe('14:30 06/12/2026');
    expect(toVnDateTimeLocalInput(utcDate)).toBe('2026-12-06T14:30');
    const now = new Date('2026-12-06T08:00:00.000Z');
    expect(formatVnDateGroupLabel(new Date('2026-12-06T01:00:00.000Z'), now)).toBe('Hôm nay');
    expect(formatVnDateGroupLabel(new Date('2026-12-05T16:59:00.000Z'), now)).toBe('Hôm qua');
    expect(formatVnDateGroupLabel(new Date('2026-12-04T10:00:00.000Z'), now)).toBe('04/12/2026');
  });

  it('classifies delivery urgency accurately', () => {
    const now = new Date('2026-12-06T07:00:00.000Z');
    expect(classifyDeliveryUrgency(null, now)).toBe('NORMAL');
    expect(classifyDeliveryUrgency(new Date('2026-12-06T07:00:00.000Z'), now)).toBe('OVERDUE');
    expect(classifyDeliveryUrgency(new Date('2026-12-06T06:55:00.000Z'), now)).toBe('OVERDUE');
    expect(classifyDeliveryUrgency(new Date('2026-12-06T07:01:00.000Z'), now)).toBe('UPCOMING');
    expect(classifyDeliveryUrgency(new Date('2026-12-06T07:30:00.000Z'), now)).toBe('UPCOMING');
    expect(classifyDeliveryUrgency(new Date('2026-12-06T07:31:00.000Z'), now)).toBe('NORMAL');
  });

  it('detects 08:00-08:30 VN morning digest window', () => {
    expect(isVnMorningDigestWindow(new Date('2026-12-06T00:59:59.000Z'))).toBe(false); // 07:59:59 VN
    expect(isVnMorningDigestWindow(new Date('2026-12-06T01:00:00.000Z'))).toBe(true); // 08:00:00 VN
    expect(isVnMorningDigestWindow(new Date('2026-12-06T01:05:00.000Z'))).toBe(true); // 08:05:00 VN
    expect(isVnMorningDigestWindow(new Date('2026-12-06T01:30:00.000Z'))).toBe(true); // 08:30:00 VN
    expect(isVnMorningDigestWindow(new Date('2026-12-06T01:31:00.000Z'))).toBe(false); // 08:31:00 VN
  });
});
