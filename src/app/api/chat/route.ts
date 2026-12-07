import { NextResponse } from 'next/server';
import { runAiChatTurn } from '@/lib/ai';
import { getCurrentUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  if (!process.env.AI_API_KEY?.trim()) {
    return NextResponse.json({ error: 'AI_API_KEY chưa được cấu hình.' }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { messages?: unknown } | null;
  if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json({ error: 'Danh sách tin nhắn không hợp lệ.' }, { status: 400 });
  }

  const last = body.messages[body.messages.length - 1] as { role?: unknown; content?: unknown } | null;
  if (!last || last.role !== 'user' || typeof last.content !== 'string' || !last.content.trim()) {
    return NextResponse.json({ error: 'Vui lòng nhập nội dung câu hỏi.' }, { status: 400 });
  }

  try {
    const result = await runAiChatTurn({
      user,
      messages: body.messages.slice(-20),
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[api/chat] AI error:', message);
    return NextResponse.json(
      { error: 'Trợ lý AI tạm thời không phản hồi, bạn thử lại sau nhé.' },
      { status: 502 },
    );
  }
}
