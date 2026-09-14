/** Alerts HTTP API. */

import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import {
  emitAlert,
  EVENT_CATALOG,
  deleteChannel,
  getChannel,
  listChannels,
  listFeed,
  listSubscriptions,
  markAllRead,
  maskChannel,
  replaceSubscriptions,
  unreadCount,
  upsertChannel,
  type Channel,
  type ChannelType,
  type Severity,
  type Subscription,
} from '../alerts/index.js';
import { testTelegram, detectChats, getBotIdentity } from '../alerts/channels/telegram.js';
import { testDiscord } from '../alerts/channels/discord.js';
import { recordDeliveryResult } from '../alerts/bus.js';

const alerts = new Hono();
const SEVERITIES = new Set(['debug', 'info', 'success', 'warning', 'error']);

alerts.onError((err, c) => {
  console.error('[alerts] Request failed:', err);
  return c.json({ error: 'Alert data could not be persisted or loaded. Check backend logs and retry.' }, 503);
});

// ── Channels ────────────────────────────────────────────────────────────────

alerts.get('/channels', (c) => {
  return c.json({ channels: listChannels().map(maskChannel) });
});

interface CreateChannelBody {
  type: ChannelType;
  name: string;
  enabled?: boolean;
  config?: { botToken?: string; chatId?: string; webhookUrl?: string };
}

function buildChannelFromBody(id: string, body: CreateChannelBody): Channel | { error: string } {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) return { error: 'Name is required' };
  if (body.enabled !== undefined && typeof body.enabled !== 'boolean') return { error: 'enabled must be a boolean' };
  const base = { id, name, enabled: body.enabled ?? true, status: 'unverified' as const, failureCount: 0 };
  if (body.type === 'telegram') {
    const botToken = typeof body.config?.botToken === 'string' ? body.config.botToken.trim() : '';
    const chatId = typeof body.config?.chatId === 'string' ? body.config.chatId.trim() : '';
    if (!botToken || !chatId) return { error: 'botToken and chatId are required' };
    return { ...base, type: 'telegram', config: { botToken, chatId } };
  }
  if (body.type === 'discord') {
    const webhookUrl = typeof body.config?.webhookUrl === 'string' ? body.config.webhookUrl.trim() : '';
    if (!webhookUrl) return { error: 'webhookUrl is required' };
    return { ...base, type: 'discord', config: { webhookUrl } };
  }
  return { error: `Unsupported channel type: ${body.type}` };
}

alerts.post('/channels', async (c) => {
  const body = await c.req.json<CreateChannelBody>().catch(() => null);
  if (!body || typeof body !== 'object') return c.json({ error: 'Invalid JSON body' }, 400);
  const id = randomUUID();
  const built = buildChannelFromBody(id, body);
  if ('error' in built) return c.json({ error: built.error }, 400);
  upsertChannel(built);
  return c.json({ channel: maskChannel(built) }, 201);
});

interface PatchChannelBody {
  name?: string;
  enabled?: boolean;
  config?: { botToken?: string; chatId?: string; webhookUrl?: string };
}

alerts.patch('/channels/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<PatchChannelBody>().catch(() => null);
  if (!body || typeof body !== 'object') return c.json({ error: 'Invalid JSON body' }, 400);
  if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim())) {
    return c.json({ error: 'Name is required' }, 400);
  }
  if (body.enabled !== undefined && typeof body.enabled !== 'boolean') {
    return c.json({ error: 'enabled must be a boolean' }, 400);
  }
  if (body.config && Object.values(body.config).some(value => typeof value !== 'string')) {
    return c.json({ error: 'Channel settings must be strings' }, 400);
  }
  const existing = getChannel(id);
  if (!existing) return c.json({ error: 'Channel not found' }, 404);
  if (existing.type === 'inapp') return c.json({ error: 'Cannot edit in-app channel' }, 400);
  const next: Channel = { ...existing };
  if (body.name !== undefined) next.name = body.name.trim();
  if (body.enabled !== undefined) {
    next.enabled = body.enabled;
    if (body.enabled && next.status === 'failing') {
      next.status = 'unverified';
      next.failureCount = 0;
      next.lastError = undefined;
    }
  }
  if (body.config) {
    if (next.type === 'telegram') {
      const cfg = { ...next.config };
      if (body.config.botToken) cfg.botToken = body.config.botToken;
      if (body.config.chatId) cfg.chatId = body.config.chatId;
      next.config = cfg;
    } else if (next.type === 'discord') {
      const cfg = { ...next.config };
      if (body.config.webhookUrl) cfg.webhookUrl = body.config.webhookUrl;
      next.config = cfg;
    }
    next.status = 'unverified';
    next.failureCount = 0;
    next.lastError = undefined;
  }
  upsertChannel(next);
  return c.json({ channel: maskChannel(next) });
});

alerts.delete('/channels/:id', (c) => {
  const id = c.req.param('id');
  const ok = deleteChannel(id);
  if (!ok) return c.json({ error: 'Channel not found or cannot be deleted' }, 400);
  return c.json({ status: 'deleted' });
});

alerts.post('/channels/:id/test', async (c) => {
  const id = c.req.param('id');
  const ch = getChannel(id);
  if (!ch) return c.json({ error: 'Channel not found' }, 404);
  try {
    if (ch.type === 'telegram') await testTelegram(ch);
    else if (ch.type === 'discord') await testDiscord(ch);
    else return c.json({ error: `Cannot test channel type: ${ch.type}` }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    recordDeliveryResult(id, false, message);
    const refreshed = getChannel(id);
    return c.json({ error: message, channel: refreshed ? maskChannel(refreshed) : undefined }, 502);
  }
  recordDeliveryResult(id, true);
  const refreshed = getChannel(id);
  return c.json({ status: 'ok', channel: refreshed ? maskChannel(refreshed) : undefined });
});

// ── Telegram helpers ────────────────────────────────────────────────────────

alerts.post('/telegram/inspect', async (c) => {
  const body = await c.req.json<{ botToken?: string }>().catch(() => null);
  const token = typeof body?.botToken === 'string' ? body.botToken.trim() : '';
  if (!token) return c.json({ error: 'botToken required' }, 400);
  try {
    const [identity, chats] = await Promise.all([
      getBotIdentity(token),
      detectChats(token),
    ]);
    return c.json({ identity, chats });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: message }, 502);
  }
});

// ── Subscriptions ───────────────────────────────────────────────────────────

alerts.get('/events', (c) => c.json({ events: EVENT_CATALOG }));

alerts.get('/subscriptions', (c) => c.json({ subscriptions: listSubscriptions() }));

alerts.put('/subscriptions', async (c) => {
  const body = await c.req.json<{ subscriptions: Subscription[] }>().catch(() => null);
  if (!Array.isArray(body?.subscriptions)) {
    return c.json({ error: 'subscriptions array required' }, 400);
  }
  const eventIds = new Set(EVENT_CATALOG.map(event => event.id));
  const channelIds = new Set(listChannels().map(channel => channel.id));
  const pairs = new Set<string>();
  for (const sub of body.subscriptions) {
    if (!sub || typeof sub.enabled !== 'boolean' || !eventIds.has(sub.eventId) || !channelIds.has(sub.channelId)) {
      return c.json({ error: 'Each subscription must reference a known event and channel with a boolean enabled value' }, 400);
    }
    const key = JSON.stringify([sub.eventId, sub.channelId]);
    if (pairs.has(key)) return c.json({ error: 'Duplicate event/channel subscription' }, 400);
    pairs.add(key);
  }
  replaceSubscriptions(body.subscriptions);
  return c.json({ status: 'ok', count: body.subscriptions.length });
});

// ── Feed ────────────────────────────────────────────────────────────────────

alerts.get('/feed', (c) => {
  const limitParam = c.req.query('limit');
  const severity = c.req.query('severity') as Severity | undefined;
  const category = c.req.query('category') ?? undefined;
  const search = c.req.query('search') ?? undefined;
  const parsedLimit = limitParam ? Number(limitParam) : 200;
  if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || (severity && !SEVERITIES.has(severity))) {
    return c.json({ error: 'Invalid feed limit or severity' }, 400);
  }
  const limit = Math.min(1000, parsedLimit);
  const entries = listFeed({ limit, severity, category, search });
  return c.json({ entries, unread: unreadCount() });
});

alerts.get('/feed/unread', (c) => c.json({ unread: unreadCount() }));

alerts.post('/feed/mark-read', (c) => {
  const updated = markAllRead();
  return c.json({ status: 'ok', updated });
});

// ── Manual emit (debug helper) ──────────────────────────────────────────────

alerts.post('/emit', async (c) => {
  const body = await c.req.json<{
    eventDefId?: string;
    title?: string;
    message?: string;
    severity?: Severity;
  }>().catch(() => null);
  if (!body || typeof body.eventDefId !== 'string' || typeof body.title !== 'string' || typeof body.message !== 'string'
    || !body.title.trim() || !body.message.trim()) {
    return c.json({ error: 'eventDefId, title and message required' }, 400);
  }
  if (!EVENT_CATALOG.some(event => event.id === body.eventDefId) || (body.severity && !SEVERITIES.has(body.severity))) {
    return c.json({ error: 'Unknown event or severity' }, 400);
  }
  await emitAlert({
    eventDefId: body.eventDefId,
    title: body.title,
    message: body.message,
    severity: body.severity,
  });
  return c.json({ status: 'ok' });
});

export default alerts;
