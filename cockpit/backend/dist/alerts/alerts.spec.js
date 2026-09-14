import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { appendFeed, listFeed, markAllRead, unreadCount, updateFeed } from './feed.js';
import { emitAlert } from './bus.js';
import { deleteChannel, getChannel, listChannels, recordChannelDelivery, replaceSubscriptions, resetCache, upsertChannel } from './store.js';
import { sendTelegram, testTelegram } from './channels/telegram.js';
import { sendDiscord } from './channels/discord.js';
import alerts from '../api/alerts.js';
const fixture = vi.hoisted(() => ({ root: '' }));
vi.mock('../config.js', () => ({ getSettings: () => ({ workspaceRoot: fixture.root }) }));
vi.mock('./channels/telegram.js', () => ({
    sendTelegram: vi.fn(), testTelegram: vi.fn(), detectChats: vi.fn(), getBotIdentity: vi.fn(),
}));
vi.mock('./channels/discord.js', () => ({ sendDiscord: vi.fn(), testDiscord: vi.fn() }));
vi.mock('node:fs', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, writeFileSync: vi.fn(actual.writeFileSync) };
});
const channel = {
    id: 'telegram', type: 'telegram', name: 'Operations', enabled: true, status: 'ok',
    failureCount: 0, config: { botToken: 'test-token', chatId: 'test-chat' },
};
function entry(id = randomUUID()) {
    return {
        id, eventDefId: 'system.test', severity: 'info', category: 'System',
        title: 'Test event', message: 'Test message', createdAt: new Date().toISOString(),
        read: false, deliveries: [],
    };
}
beforeEach(() => {
    fixture.root = resolve(process.cwd(), `.alerts-test-${randomUUID()}`);
    mkdirSync(fixture.root, { recursive: true });
    resetCache();
    vi.clearAllMocks();
    vi.mocked(sendTelegram).mockResolvedValue(undefined);
    vi.mocked(sendDiscord).mockResolvedValue(undefined);
    vi.mocked(testTelegram).mockResolvedValue(undefined);
});
afterEach(() => {
    vi.useRealTimers();
    resetCache();
    rmSync(fixture.root, { recursive: true, force: true });
});
describe('durable alert feed', () => {
    it('counts all unread events beyond the old 500-entry cap', () => {
        for (let i = 0; i < 505; i++)
            appendFeed(entry());
        expect(unreadCount()).toBe(505);
        expect(markAllRead()).toBe(505);
        expect(unreadCount()).toBe(0);
    });
    it('deduplicates snapshots and preserves read state during in-flight delivery', () => {
        const event = entry();
        appendFeed(event);
        markAllRead();
        updateFeed({ ...event, deliveries: [{ channelId: 'telegram', channelName: 'Ops', channelType: 'telegram', status: 'ok', at: event.createdAt }] });
        expect(listFeed()).toHaveLength(1);
        expect(listFeed()[0].read).toBe(true);
        expect(listFeed()[0].deliveries[0].status).toBe('ok');
        expect(unreadCount()).toBe(0);
    });
    it('persists an event before network delivery finishes', async () => {
        upsertChannel(channel);
        replaceSubscriptions([{ eventId: 'system.test', channelId: channel.id, enabled: true }]);
        let finish;
        vi.mocked(sendTelegram).mockImplementation(() => new Promise(resolveDelivery => { finish = resolveDelivery; }));
        const delivery = emitAlert({ eventDefId: 'system.test', title: 'Immediate visibility', message: 'Waiting for network' });
        expect(listFeed()).toHaveLength(1);
        expect(listFeed()[0].deliveries[0].status).toBe('pending');
        markAllRead();
        finish();
        await delivery;
        expect(listFeed()).toHaveLength(1);
        expect(listFeed()[0]).toMatchObject({ read: true, deliveries: [{ status: 'ok' }] });
    });
    it('deduplicates repeated event identifiers', async () => {
        const input = { eventDefId: 'system.test', title: 'Once', message: 'Only once', eventUid: randomUUID() };
        await Promise.all([emitAlert(input), emitAlert(input)]);
        expect(listFeed()).toHaveLength(1);
    });
});
describe('channel failures and persistence', () => {
    it('shows the first delivery failure and preserves the last successful delivery time', () => {
        const successfulAt = '2026-01-01T00:00:00Z';
        upsertChannel({ ...channel, lastDeliveryAt: successfulAt });
        recordChannelDelivery(channel.id, false, 'Network unavailable');
        expect(getChannel(channel.id)).toMatchObject({
            status: 'failing', failureCount: 1, enabled: true, lastDeliveryAt: successfulAt,
        });
    });
    it('auto-disables on the fifth failure and records the channel failure notification', async () => {
        upsertChannel({ ...channel, failureCount: 4, status: 'failing' });
        replaceSubscriptions([{ eventId: 'system.test', channelId: channel.id, enabled: true }]);
        vi.mocked(sendTelegram).mockRejectedValue(new Error('Delivery failed'));
        vi.useFakeTimers();
        const delivery = emitAlert({ eventDefId: 'system.test', title: 'Failure test', message: 'Cannot deliver' });
        await vi.runAllTimersAsync();
        await delivery;
        expect(sendTelegram).toHaveBeenCalledTimes(3);
        expect(getChannel(channel.id)).toMatchObject({ enabled: false, failureCount: 5, status: 'failing' });
        expect(listFeed().some(event => event.eventDefId === 'system.channel_failing')).toBe(true);
        expect(listFeed().find(event => event.eventDefId === 'system.test')?.deliveries[0].status).toBe('failed');
    });
    it('does not block a healthy channel behind a slow one', async () => {
        upsertChannel(channel);
        upsertChannel({ id: 'discord', name: 'Backup', type: 'discord', config: { webhookUrl: 'https://example.invalid' }, enabled: true, failureCount: 0, status: 'ok' });
        replaceSubscriptions(['telegram', 'discord'].map(channelId => ({ eventId: 'system.test', channelId, enabled: true })));
        let finish;
        vi.mocked(sendTelegram).mockImplementation(() => new Promise(resolveDelivery => { finish = resolveDelivery; }));
        const delivery = emitAlert({ eventDefId: 'system.test', title: 'Parallel delivery', message: 'Both channels' });
        expect(sendDiscord).toHaveBeenCalledOnce();
        finish();
        await delivery;
        expect(listFeed()[0].deliveries.every(item => item.status === 'ok')).toBe(true);
    });
    it('keeps the old in-memory and disk configuration when saving fails', () => {
        upsertChannel(channel);
        const path = resolve(fixture.root, 'arpabox.alerts.json');
        const previous = readFileSync(path, 'utf-8');
        vi.mocked(writeFileSync).mockImplementationOnce(() => { throw new Error('Disk full'); });
        expect(() => upsertChannel({ ...channel, enabled: false })).toThrow('Disk full');
        expect(getChannel(channel.id)?.enabled).toBe(true);
        expect(readFileSync(path, 'utf-8')).toBe(previous);
    });
    it('does not silently replace a corrupt configuration with defaults', async () => {
        writeFileSync(resolve(fixture.root, 'arpabox.alerts.json'), '{broken');
        expect(() => listChannels()).toThrow('Alerts configuration could not be read');
        await expect(emitAlert({ eventDefId: 'system.test', title: 'Retained despite bad config', message: 'Audit trail' })).rejects.toThrow();
        expect(listFeed()[0].dispatchError).toContain('configuration could not be read');
        expect(readFileSync(resolve(fixture.root, 'arpabox.alerts.json'), 'utf-8')).toBe('{broken');
    });
    it('retains the actual delivery outcome when channel-state persistence fails', async () => {
        upsertChannel(channel);
        replaceSubscriptions([{ eventId: 'system.test', channelId: channel.id, enabled: true }]);
        vi.mocked(writeFileSync).mockImplementationOnce(() => { throw new Error('Disk full'); });
        const log = vi.spyOn(console, 'error').mockImplementation(() => { });
        await expect(emitAlert({ eventDefId: 'system.test', title: 'Persistence failure', message: 'Delivered, but state save failed' })).rejects.toThrow('Disk full');
        expect(listFeed()).toHaveLength(1);
        expect(listFeed()[0].deliveries[0].status).toBe('ok');
        expect(listFeed()[0].dispatchError).toContain('Disk full');
        log.mockRestore();
    });
    it('records disabled subscribed channels as skipped rather than delivered', async () => {
        upsertChannel({ ...channel, enabled: false });
        replaceSubscriptions([{ eventId: 'system.test', channelId: channel.id, enabled: true }]);
        await emitAlert({ eventDefId: 'system.test', title: 'Disabled channel', message: 'Audit only' });
        expect(sendTelegram).not.toHaveBeenCalled();
        expect(listFeed()[0].deliveries[0].status).toBe('skipped');
    });
});
describe('alerts API validation', () => {
    it('preserves delivery changes made while a channel PATCH body is still arriving', async () => {
        upsertChannel({ ...channel, failureCount: 4, status: 'failing' });
        let finishBody;
        const request = new Request(`http://localhost/channels/${channel.id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: new ReadableStream({
                start(controller) {
                    finishBody = () => {
                        controller.enqueue(new TextEncoder().encode(JSON.stringify({ name: 'Renamed channel' })));
                        controller.close();
                    };
                },
            }),
            duplex: 'half',
        });
        const response = alerts.request(request);
        recordChannelDelivery(channel.id, false, 'Fifth failure during body read');
        finishBody();
        expect((await response).status).toBe(200);
        expect(getChannel(channel.id)).toMatchObject({
            name: 'Renamed channel', enabled: false, failureCount: 5, status: 'failing',
            lastError: 'Fifth failure during body read',
        });
    });
    it('does not recreate a channel deleted while its PATCH body is arriving', async () => {
        upsertChannel(channel);
        let finishBody;
        const request = new Request(`http://localhost/channels/${channel.id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: new ReadableStream({
                start(controller) {
                    finishBody = () => {
                        controller.enqueue(new TextEncoder().encode(JSON.stringify({ name: 'Renamed channel' })));
                        controller.close();
                    };
                },
            }),
            duplex: 'half',
        });
        const response = alerts.request(request);
        deleteChannel(channel.id);
        finishBody();
        expect((await response).status).toBe(404);
        expect(getChannel(channel.id)).toBeUndefined();
    });
    it('audits and notifies other channels when a failed channel test triggers auto-disable', async () => {
        const id = `manual-${randomUUID()}`;
        upsertChannel({ ...channel, id, failureCount: 4, status: 'failing' });
        upsertChannel({
            id: 'backup', name: 'Backup', type: 'discord', enabled: true, status: 'ok', failureCount: 0,
            config: { webhookUrl: 'https://example.invalid' },
        });
        replaceSubscriptions([id, 'backup'].map(channelId => ({
            eventId: 'system.channel_failing', channelId, enabled: true,
        })));
        vi.mocked(testTelegram).mockRejectedValue(new Error('Test delivery failed'));
        const response = await alerts.request(`/channels/${id}/test`, { method: 'POST' });
        expect(response.status).toBe(502);
        expect(getChannel(id)).toMatchObject({ enabled: false, failureCount: 5 });
        expect(listFeed()).toHaveLength(1);
        expect(listFeed()[0]).toMatchObject({
            eventDefId: 'system.channel_failing', payload: { channelId: id },
        });
        expect(sendDiscord).toHaveBeenCalledOnce();
        expect(sendTelegram).not.toHaveBeenCalled();
        expect(listFeed()[0].deliveries.some(delivery => delivery.channelId === id)).toBe(false);
        await alerts.request(`/channels/${id}/test`, { method: 'POST' });
        expect(listFeed()).toHaveLength(1);
        expect(sendDiscord).toHaveBeenCalledOnce();
    });
    it('rejects malformed and unknown subscriptions without changing delivery routing', async () => {
        for (const subscriptions of [
            [{ eventId: 'unknown', channelId: 'inapp', enabled: true }],
            [{ eventId: 'system.test', channelId: 'missing', enabled: true }],
            [{ eventId: 'system.test', channelId: 'inapp', enabled: 'yes' }],
            [null],
            [{ eventId: 'system.test', channelId: 'inapp', enabled: true }, { eventId: 'system.test', channelId: 'inapp', enabled: false }],
        ]) {
            const response = await alerts.request('/subscriptions', {
                method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subscriptions }),
            });
            expect(response.status).toBe(400);
        }
    });
    it('exposes the manual test event and rejects invalid feed filters', async () => {
        const response = await alerts.request('/events');
        const data = await response.json();
        expect(data.events.some((event) => event.id === 'system.test')).toBe(true);
        expect((await alerts.request('/feed?limit=invalid')).status).toBe(400);
        expect((await alerts.request('/feed?severity=unknown')).status).toBe(400);
    });
    it('marks wired autonomous events available without claiming broker SL or TP detection', async () => {
        const response = await alerts.request('/events');
        const data = await response.json();
        const sources = Object.fromEntries(data.events.map((event) => [event.id, event.source]));
        for (const id of [
            'operate.started', 'operate.paused', 'operate.resumed', 'operate.stopped',
            'operate.interrupted', 'operate.failed', 'signal.detected', 'order.placed',
            'order.rejected', 'position.closed', 'position.trailing_moved',
        ]) {
            expect(sources[id]).toBe('Operate');
        }
        expect(sources['position.sl_hit']).toBe('Not wired');
        expect(sources['position.tp_hit']).toBe('Not wired');
        expect(sources['order.filled']).toBe('Not wired');
    });
});
