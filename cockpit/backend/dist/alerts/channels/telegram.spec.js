import { afterEach, expect, it, vi } from 'vitest';
import { sendTelegram } from './telegram.js';
afterEach(() => vi.unstubAllGlobals());
it('requires Telegram application-level confirmation, not only HTTP success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: false, description: 'Rejected' }), { status: 200 })));
    await expect(sendTelegram({
        id: 'tg', type: 'telegram', name: 'Test', enabled: true, status: 'unverified', failureCount: 0,
        config: { botToken: 'test', chatId: 'test' },
    }, {
        id: 'event', eventDefId: 'system.test', title: 'Test', message: 'Message',
        category: 'System', severity: 'info', createdAt: new Date().toISOString(),
    })).rejects.toThrow('Rejected');
});
