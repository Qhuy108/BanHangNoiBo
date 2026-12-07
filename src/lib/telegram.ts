const TELEGRAM_USERNAME_RE = /^[A-Za-z0-9_]{3,64}$/;
const DEFAULT_TELEGRAM_TIMEOUT_MS = 10_000;

/** Escape HTML special characters for Telegram HTML parse_mode. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Mention assignee by @telegramUsername when valid, otherwise fall back to bold escaped name. */
export function formatAssigneeMention(assignee: {
  name: string;
  telegramUsername?: string | null;
}): string {
  const cleaned = assignee.telegramUsername?.trim().replace(/^@+/, '') ?? '';
  if (TELEGRAM_USERNAME_RE.test(cleaned)) {
    return `@${cleaned}`;
  }
  return `<b>${escapeHtml(assignee.name)}</b>`;
}

export interface SendTelegramOptions {
  botToken?: string;
  chatId?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** Send an HTML-formatted message to the configured Telegram group chat. */
export async function sendTelegramMessage(
  htmlText: string,
  options: SendTelegramOptions = {},
): Promise<boolean> {
  const botToken = (options.botToken ?? process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
  const chatId = (options.chatId ?? process.env.TELEGRAM_CHAT_ID ?? '').trim();

  if (!botToken || !chatId) {
    return false;
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TELEGRAM_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: htmlText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.error(`[telegram] HTTP ${response.status} while sending message`);
      return false;
    }

    const payload = (await response.json()) as { ok?: boolean; description?: string };
    if (payload?.ok !== true) {
      console.error('[telegram] API returned ok=false:', payload?.description ?? 'unknown');
      return false;
    }

    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[telegram] Network/timeout error while sending message:', message);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
