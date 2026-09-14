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
import { appendFeed, updateFeed } from './feed.js';
import { getEventDefinition } from './events.js';
import { getChannel, isSubscribed, listChannels, recordChannelDelivery, } from './store.js';
import { sendTelegram } from './channels/telegram.js';
import { sendDiscord } from './channels/discord.js';
const DEDUPE_WINDOW_MS = 30_000;
const recentUids = new Map();
function purgeDedupe() {
    const cutoff = Date.now() - DEDUPE_WINDOW_MS;
    for (const [k, t] of recentUids) {
        if (t < cutoff)
            recentUids.delete(k);
    }
}
async function deliver(channel, event) {
    if (channel.type === 'inapp')
        return; // In-app delivery is the feed itself.
    if (channel.type === 'telegram')
        return sendTelegram(channel, event);
    if (channel.type === 'discord')
        return sendDiscord(channel, event);
}
async function deliverWithRetry(channel, event) {
    const attempts = 3;
    let lastError = '';
    for (let i = 0; i < attempts; i++) {
        try {
            await deliver(channel, event);
            return { ok: true };
        }
        catch (err) {
            lastError = err instanceof Error ? err.message : String(err);
            if (i < attempts - 1) {
                await new Promise(r => setTimeout(r, 500 * (i + 1)));
            }
        }
    }
    return { ok: false, error: lastError };
}
export function recordDeliveryResult(channelId, ok, error) {
    const wasEnabled = getChannel(channelId)?.enabled;
    recordChannelDelivery(channelId, ok, error);
    const channel = getChannel(channelId);
    if (!ok && wasEnabled && channel?.enabled === false) {
        void emitAlert({
            eventDefId: 'system.channel_failing',
            title: `Channel "${channel.name}" auto-disabled`,
            message: `5 consecutive delivery failures. Last error: ${error}`,
            payload: { channelId },
            eventUid: `channel-failing-${channelId}`,
        }).catch(err => console.error('[alerts] Failed to record channel failure:', err));
    }
}
export async function emitAlert(input) {
    purgeDedupe();
    const uid = input.eventUid;
    if (uid) {
        if (recentUids.has(uid))
            return;
        recentUids.set(uid, Date.now());
    }
    const def = getEventDefinition(input.eventDefId);
    const severity = input.severity ?? def?.severity ?? 'info';
    const category = def?.category ?? 'Other';
    const event = {
        id: randomUUID(),
        eventDefId: input.eventDefId,
        severity,
        category,
        title: input.title,
        message: input.message,
        payload: input.payload,
        createdAt: new Date().toISOString(),
    };
    const entry = { ...event, read: false, deliveries: [] };
    try {
        // Persist before touching the network. A crash must not erase the event.
        appendFeed(entry);
    }
    catch (err) {
        if (uid)
            recentUids.delete(uid);
        throw err;
    }
    try {
        const channels = listChannels().filter(ch => ch.type !== 'inapp'
            && isSubscribed(input.eventDefId, ch.id)
            && !(input.eventDefId === 'system.channel_failing' && input.payload?.channelId === ch.id));
        entry.deliveries = channels.map(ch => ({
            channelId: ch.id,
            channelName: ch.name,
            channelType: ch.type,
            status: ch.enabled ? 'pending' : 'skipped',
            error: ch.enabled ? undefined : 'Channel is disabled',
            at: new Date().toISOString(),
        }));
        updateFeed(entry);
        await Promise.all(channels.map(async (ch) => {
            if (!ch.enabled)
                return;
            const result = await deliverWithRetry(ch, event);
            const delivery = entry.deliveries.find(item => item.channelId === ch.id);
            delivery.status = result.ok ? 'ok' : 'failed';
            delivery.error = result.error;
            delivery.at = new Date().toISOString();
            try {
                recordDeliveryResult(ch.id, result.ok, result.error);
            }
            catch (err) {
                entry.dispatchError = `Delivery status could not be saved: ${err instanceof Error ? err.message : String(err)}`;
                console.error('[alerts]', entry.dispatchError);
            }
            updateFeed(entry);
        }));
        if (entry.dispatchError)
            throw new Error(entry.dispatchError);
    }
    catch (err) {
        entry.dispatchError = err instanceof Error ? err.message : String(err);
        try {
            updateFeed(entry);
        }
        catch (persistError) {
            console.error('[alerts] Failed to persist dispatch error:', persistError);
        }
        throw err;
    }
}
