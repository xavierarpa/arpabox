/** Telegram channel — send message via Bot API. */

import type { TelegramChannel, AlertEvent } from '../types.js';

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const SEVERITY_PREFIX: Record<string, string> = {
  debug: '🔧',
  info: 'ℹ️',
  success: '✅',
  warning: '⚠️',
  error: '🚨',
};

function formatMessage(event: AlertEvent): string {
  const prefix = SEVERITY_PREFIX[event.severity] ?? '•';
  const lines = [
    `${prefix} <b>${escapeHtml(event.title)}</b>`,
    escapeHtml(event.message),
    `<i>${escapeHtml(event.eventDefId)} · ${event.severity}</i>`,
  ];
  return lines.filter(Boolean).join('\n');
}

export async function sendTelegram(
  channel: TelegramChannel,
  event: AlertEvent,
): Promise<void> {
  const url = `https://api.telegram.org/bot${channel.config.botToken}/sendMessage`;
  const body = {
    chat_id: channel.config.chatId,
    text: formatMessage(event),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json().catch(() => ({})) as { ok?: boolean; description?: string };
  if (!res.ok || json.ok !== true) {
    throw new Error(`Telegram HTTP ${res.status}: ${json.description?.slice(0, 200) ?? 'Delivery was not confirmed'}`);
  }
}

export interface DetectedChat {
  id: string;
  title: string;
  type: string;
}

interface TgChat {
  id?: number;
  title?: string;
  first_name?: string;
  last_name?: string;
  username?: string;
  type?: string;
}

export interface BotIdentity {
  username: string;
  firstName: string;
}

/**
 * Calls Telegram getMe to validate token and return the bot username.
 * Throws on invalid token.
 */
export async function getBotIdentity(botToken: string): Promise<BotIdentity> {
  const url = `https://api.telegram.org/bot${botToken}/getMe`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  const json = await res.json().catch(() => ({})) as { ok?: boolean; description?: string; result?: { username?: string; first_name?: string } };
  if (!res.ok || !json.ok || !json.result) {
    throw new Error(json.description ?? `HTTP ${res.status}`);
  }
  return {
    username: json.result.username ?? '',
    firstName: json.result.first_name ?? '',
  };
}

/**
 * Calls Telegram getUpdates to discover chats that have messaged the bot recently.
 * Returns deduped list of chats by id.
 */
export async function detectChats(botToken: string): Promise<DetectedChat[]> {
  const url = `https://api.telegram.org/bot${botToken}/getUpdates`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  const json = await res.json().catch(() => ({})) as {
    ok?: boolean;
    description?: string;
    result?: Array<{
      message?: { chat?: TgChat };
      channel_post?: { chat?: TgChat };
      my_chat_member?: { chat?: TgChat };
    }>;
  };
  if (!res.ok || !json.ok) {
    throw new Error(json.description ?? `HTTP ${res.status}`);
  }
  const map = new Map<string, DetectedChat>();
  for (const upd of json.result ?? []) {
    const chat = upd.message?.chat ?? upd.channel_post?.chat ?? upd.my_chat_member?.chat;
    if (!chat?.id) continue;
    const id = String(chat.id);
    const title = chat.title
      ?? [chat.first_name, chat.last_name].filter(Boolean).join(' ').trim()
      ?? chat.username
      ?? id;
    map.set(id, { id, title: title || id, type: chat.type ?? 'unknown' });
  }
  return Array.from(map.values());
}

export async function testTelegram(channel: TelegramChannel): Promise<void> {
  const probe: AlertEvent = {
    id: 'test',
    eventDefId: 'system.test',
    severity: 'info',
    category: 'System',
    title: 'ArpaBox test message',
    message: 'If you see this, the Telegram channel is wired correctly.',
    createdAt: new Date().toISOString(),
  };
  await sendTelegram(channel, probe);
}
