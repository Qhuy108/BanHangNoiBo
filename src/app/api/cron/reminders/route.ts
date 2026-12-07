import { NextResponse, type NextRequest } from 'next/server';
import { runReminderCycle, verifyCronSecret } from '@/lib/reminders';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret) {
    return NextResponse.json({ error: 'CRON_SECRET chưa được cấu hình' }, { status: 503 });
  }

  const providedSecret = request.headers.get('x-cron-secret');
  if (!verifyCronSecret(providedSecret, expectedSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runReminderCycle();
    return NextResponse.json(result);
  } catch (error) {
    console.error('[cron/reminders] Failed:', error instanceof Error ? error.message : 'Unknown error');
    return NextResponse.json({ error: 'Lỗi chạy nhắc lịch Telegram' }, { status: 500 });
  }
}
