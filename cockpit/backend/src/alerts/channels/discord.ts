/** Discord channel — send message via incoming webhook. */

import type { DiscordChannel, AlertEvent } from '../types.js';

const SEVERITY_COLOR: Record<string, number> = {
  debug: 0x6b7280,
  info: 0x3b82f6,
  success: 0x10b981,
  warning: 0xf59e0b,
  error: 0xef4444,
};

function buildEmbed(event: AlertEvent) {
  return {
    title: event.title,
    description: event.message,
    color: SEVERITY_COLOR[event.severity] ?? 0x6b7280,
    timestamp: event.createdAt,
    footer: { text: `${event.eventDefId} · ${event.severity}` },
  };
}

export async function sendDiscord(
  channel: DiscordChannel,
  event: AlertEvent,
): Promise<void> {
  const body = {
    username: 'ArpaBox',
    embeds: [buildEmbed(event)],
  };
  const res = await fetch(channel.config.webhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok && res.status !== 204) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Discord HTTP ${res.status}: ${txt.slice(0, 200)}`);
  }
}

export async function testDiscord(channel: DiscordChannel): Promise<void> {
  const probe: AlertEvent = {
    id: 'test',
    eventDefId: 'system.test',
    severity: 'info',
    category: 'System',
    title: 'ArpaBox test message',
    message: 'If you see this, the Discord channel is wired correctly.',
    createdAt: new Date().toISOString(),
  };
  await sendDiscord(channel, probe);
}
