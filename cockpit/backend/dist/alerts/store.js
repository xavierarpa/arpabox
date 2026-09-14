/** Persistent storage for alerts config (channels + subscriptions).
 *
 * For simplicity v1 keeps everything in a single JSON file at the workspace
 * root: `arpabox.alerts.json`. This file contains both metadata and secrets
 * and is gitignored. The future split into TOML + credentials.toml (per the
 * design doc) can layer on top of this without changing the public API.
 */
import { existsSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { getSettings } from '../config.js';
import { EVENT_CATALOG } from './events.js';
import { INAPP_CHANNEL_ID, } from './types.js';
const FILE_NAME = 'arpabox.alerts.json';
function configPath() {
    return resolve(getSettings().workspaceRoot, FILE_NAME);
}
function defaultConfig() {
    const subs = EVENT_CATALOG.map(e => ({
        eventId: e.id,
        channelId: INAPP_CHANNEL_ID,
        enabled: e.defaultEnabled,
    }));
    return {
        channels: [
            {
                id: INAPP_CHANNEL_ID,
                type: 'inapp',
                name: 'In-app feed',
                enabled: true,
                status: 'ok',
                failureCount: 0,
            },
        ],
        subscriptions: subs,
    };
}
let cache = null;
export function loadConfig() {
    if (cache)
        return cache;
    const path = configPath();
    if (!existsSync(path)) {
        const cfg = defaultConfig();
        saveConfig(cfg);
        return cfg;
    }
    try {
        const parsed = JSON.parse(readFileSync(path, 'utf-8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)
            || (parsed.channels !== undefined && !Array.isArray(parsed.channels))
            || (parsed.subscriptions !== undefined && !Array.isArray(parsed.subscriptions))) {
            throw new Error('Invalid alerts configuration structure');
        }
        // Ensure inapp channel always exists.
        if (!parsed.channels?.some(c => c.id === INAPP_CHANNEL_ID)) {
            parsed.channels = [
                {
                    id: INAPP_CHANNEL_ID,
                    type: 'inapp',
                    name: 'In-app feed',
                    enabled: true,
                    status: 'ok',
                    failureCount: 0,
                },
                ...(parsed.channels ?? []),
            ];
        }
        if (!parsed.subscriptions)
            parsed.subscriptions = [];
        // Add missing subscriptions for new events with default state for inapp.
        for (const ev of EVENT_CATALOG) {
            const exists = parsed.subscriptions.some(s => s.eventId === ev.id && s.channelId === INAPP_CHANNEL_ID);
            if (!exists) {
                parsed.subscriptions.push({
                    eventId: ev.id,
                    channelId: INAPP_CHANNEL_ID,
                    enabled: ev.defaultEnabled,
                });
            }
        }
        cache = parsed;
        return cache;
    }
    catch (err) {
        throw new Error('Alerts configuration could not be read. Repair the file before changing delivery settings.', { cause: err });
    }
}
export function saveConfig(cfg) {
    const path = configPath();
    const pending = `${path}.pending`;
    try {
        writeFileSync(pending, JSON.stringify(cfg, null, 2), { encoding: 'utf-8', mode: 0o600 });
        renameSync(pending, path);
        cache = cfg;
    }
    finally {
        rmSync(pending, { force: true });
    }
}
export function listChannels() {
    return loadConfig().channels;
}
export function getChannel(id) {
    return listChannels().find(c => c.id === id);
}
export function maskChannel(c) {
    const base = {
        id: c.id,
        type: c.type,
        name: c.name,
        enabled: c.enabled,
        status: c.status,
        lastDeliveryAt: c.lastDeliveryAt,
        lastError: c.lastError,
        failureCount: c.failureCount,
    };
    if (c.type === 'telegram') {
        const tail = c.config.botToken.slice(-4);
        base.config = { masked: `bot***${tail} → chat ${c.config.chatId}` };
    }
    else if (c.type === 'discord') {
        const url = c.config.webhookUrl;
        base.config = { masked: url.slice(0, 32) + '…' };
    }
    return base;
}
export function upsertChannel(channel) {
    const cfg = loadConfig();
    const idx = cfg.channels.findIndex(c => c.id === channel.id);
    const channels = [...cfg.channels];
    if (idx >= 0)
        channels[idx] = channel;
    else
        channels.push(channel);
    saveConfig({ ...cfg, channels });
}
export function deleteChannel(id) {
    if (id === INAPP_CHANNEL_ID)
        return false;
    const cfg = loadConfig();
    const channels = cfg.channels.filter(c => c.id !== id);
    if (channels.length === cfg.channels.length)
        return false;
    saveConfig({ ...cfg, channels, subscriptions: cfg.subscriptions.filter(s => s.channelId !== id) });
    return true;
}
export function listSubscriptions() {
    return loadConfig().subscriptions;
}
export function replaceSubscriptions(subs) {
    const cfg = loadConfig();
    saveConfig({ ...cfg, subscriptions: subs });
}
export function isSubscribed(eventId, channelId) {
    return loadConfig().subscriptions.some(s => s.eventId === eventId && s.channelId === channelId && s.enabled);
}
export function recordChannelDelivery(channelId, ok, error) {
    const cfg = loadConfig();
    const existing = cfg.channels.find(c => c.id === channelId);
    if (!existing)
        return;
    const ch = { ...existing };
    if (ok) {
        ch.lastDeliveryAt = new Date().toISOString();
        ch.status = 'ok';
        ch.failureCount = 0;
        ch.lastError = undefined;
    }
    else {
        ch.failureCount += 1;
        ch.status = 'failing';
        ch.lastError = error;
        if (ch.failureCount >= 5) {
            ch.enabled = false;
        }
    }
    upsertChannel(ch);
}
export function resetCache() {
    cache = null;
}
