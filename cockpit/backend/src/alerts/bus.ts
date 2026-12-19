/** Alerts bus — public emit() API + dispatcher.
 *
 * Other modules call `emitAlert({ ... })`. The dispatcher:
 *   1. Resolves the event definition (severity, category) from the catalog.
 *   2. Iterates through enabled channels matching subscriptions.
 *   3. Delivers to each channel with retry/backoff.
 *   4. Always writes a feed entry, even if all external channels fail.
 *
 * Idempotency: callers can pass an `eventUid`. If already seen within the
 * dedupe window, the call is silently dropped.
 */

import { randomUUID } from 'node:crypto';
import { appendFeed } from './feed.js';
import { getEventDefinition } from './events.js';
import {
  getChannel,
  isSubscribed,
  listChannels,
  recordChannelDelivery,
} from './store.js';
import type {
  AlertEvent,
  Channel,
  FeedEntry,
  Severity,
} from './types.js';
import { sendTelegram } from './channels/telegram.js';
import { sendDiscord } from './channels/discord.js';

const DEDUPE_WINDOW_MS = 30_000;
const recentUids = new Map<string, number>();

export interface EmitInput {
  eventDefId: string;
  title: string;
  message: string;
  severity?: Severity;
  payload?: Record<string, unknown>;
  eventUid?: string;
}

function purgeDedupe(): void {
  const cutoff = Date.now() - DEDUPE_WINDOW_MS;
  for (const [k, t] of recentUids) {
    if (t < cutoff) recentUids.delete(k);
  }
}

async function deliver(channel: Channel, event: AlertEvent): Promise<void> {
  if (channel.type === 'inapp') return; // In-app delivery is the feed itself.
  if (channel.type === 'telegram') return sendTelegram(channel, event);
  if (channel.type === 'discord') return sendDiscord(channel, event);
}

async function deliverWithRetry(
  channel: Channel,
  event: AlertEvent,
): Promise<{ ok: boolean; error?: string }> {
  const attempts = 3;
  let lastError = '';
  for (let i = 0; i < attempts; i++) {
    try {
      await deliver(channel, event);
      return { ok: true };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (i < attempts - 1) {
        await new Promise(r => setTimeout(r, 500 * (i + 1)));
      }
    }
  }
  return { ok: false, error: lastError };
}

export async function emitAlert(input: EmitInput): Promise<void> {
  purgeDedupe();
  const uid = input.eventUid;
  if (uid) {
    if (recentUids.has(uid)) return;
    recentUids.set(uid, Date.now());
  }

  const def = getEventDefinition(input.eventDefId);
  const severity = input.severity ?? def?.severity ?? 'info';
  const category = def?.category ?? 'Other';

  const event: AlertEvent = {
    id: randomUUID(),
    eventDefId: input.eventDefId,
    severity,
    category,
    title: input.title,
    message: input.message,
    payload: input.payload,
    createdAt: new Date().toISOString(),
  };

  const deliveries: FeedEntry['deliveries'] = [];
  const channels = listChannels();
  for (const ch of channels) {
    if (ch.type === 'inapp') continue; // Always delivered via feed.
    if (!ch.enabled) continue;
    // Avoid feedback loop: a `system.channel_failing` for X must not target X.
    if (
      input.eventDefId === 'system.channel_failing' &&
      input.payload?.channelId === ch.id
    ) {
      continue;
    }
    if (!isSubscribed(input.eventDefId, ch.id)) continue;

    const r = await deliverWithRetry(ch, event);
    deliveries.push({
      channelId: ch.id,
      channelName: ch.name,
      channelType: ch.type,
      status: r.ok ? 'ok' : 'failed',
      error: r.error,
      at: new Date().toISOString(),
    });
    const before = getChannel(ch.id);
    recordChannelDelivery(ch.id, r.ok, r.error);
    const after = getChannel(ch.id);
    if (!r.ok && before?.status !== 'failing' && after?.status === 'failing') {
      // Re-emit a system event so other channels learn about the failure.
      void emitAlert({
        eventDefId: 'system.channel_failing',
        title: `Channel "${ch.name}" auto-disabled`,
        message: `5 consecutive delivery failures. Last error: ${r.error}`,
        payload: { channelId: ch.id },
        eventUid: `channel-failing-${ch.id}-${Date.now()}`,
      });
    }
  }

  const entry: FeedEntry = { ...event, read: false, deliveries };
  appendFeed(entry);
}
