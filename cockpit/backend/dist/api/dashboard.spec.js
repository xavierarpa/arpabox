import { describe, it, expect, vi } from 'vitest';
import { buildOperationsDashboard } from './dashboard.js';
import dashboard from './dashboard.js';
import { listOperateSessions } from './operate.js';
import { loadMergedWorkspaceConfig } from '../config-files.js';
vi.mock('./operate.js', () => ({ listOperateSessions: vi.fn(() => []) }));
vi.mock('../config.js', () => ({ getSettings: () => ({ workspaceRoot: 'unused', arpaboxConfig: {} }) }));
vi.mock('../config-files.js', () => ({ loadMergedWorkspaceConfig: vi.fn(() => ({})) }));
vi.mock('../alerts/index.js', () => ({
    listChannels: () => [], listFeed: () => [], unreadCount: () => 0,
}));
const now = Date.parse('2026-09-12T03:00:00Z');
const account = {
    id: 'a', label: 'Demo account', platform: 'mt5', environment: 'demo',
    enabled: true, externalEaActive: false,
};
function session(overrides = {}) {
    return {
        id: 's', accountId: 'a', status: 'running', strategyFile: 'test.pine', instruments: ['EURUSD'],
        risk: { maxRiskPctPerTrade: 1, maxOpenPositions: 2, maxDailyLossPct: 3 },
        metrics: { realizedPnl: 100, unrealizedPnl: 10, ordersSent: 1, signalsTaken: 1 },
        lastTickAt: now, ...overrides,
    };
}
describe('operational dashboard', () => {
    it('counts actual enabled accounts and sessions without summing financial metrics', () => {
        const result = buildOperationsDashboard([account, { ...account, id: 'b', environment: 'real', enabled: false }], [session(), session({ id: 'paused', status: 'paused' }), session({ id: 'old', status: 'stopped' })], [], [], 601, now);
        expect(result.counts).toMatchObject({
            accounts: 2, enabledAccounts: 1, activeSessions: 2, runningSessions: 1,
            pausedSessions: 1, attentionSessions: 0, unreadAlerts: 601,
        });
        expect(result.accounts[0].activeSessions).toBe(2);
        expect(JSON.stringify(result)).not.toMatch(/realizedPnl|unrealizedPnl|total_pnl|equity|balance/);
    });
    it('makes stale, missing-quote, drifted and interrupted sessions visible', () => {
        const result = buildOperationsDashboard([account], [
            session({ id: 'stale', lastTickAt: now - 30_001 }),
            session({ id: 'waiting', lastTickAt: undefined }),
            session({ id: 'drift', strategyDrift: true }),
            session({ id: 'interrupted', status: 'stopped', lastError: { code: 'cockpit-restart', message: 'Restarted', at: new Date(now).toISOString() } }),
            session({ id: 'healthy' }),
        ], [], [], 0, now);
        expect(result.counts.attentionSessions).toBe(4);
        expect(result.counts.interruptedSessions).toBe(1);
        expect(result.sessions.at(-1)?.id).toBe('healthy');
        expect(result.sessions.find(row => row.id === 'interrupted')?.issues[0]).toContain('positions may still be open');
        expect(result.sessions.find(row => row.id === 'stale')?.quoteState).toBe('stale');
    });
    it('exposes unsupported platforms and missing or disabled account configuration', () => {
        const result = buildOperationsDashboard([{ ...account, platform: 'etoro', enabled: false }], [
            session(), session({ id: 'missing', accountId: 'deleted' }),
        ], [], [], 0, now);
        expect(result.counts.attentionSessions).toBe(2);
        expect(result.sessions.find(row => row.id === 's')?.issues).toContain('The account is disabled.');
        expect(result.platforms.find(row => row.id === 'etoro')?.execution).toBe('unavailable');
        expect(result.platforms.find(row => row.id === 'tradingview')?.execution).toBe('tools-only');
    });
    it('reports disabled failing channels without exposing their credentials', () => {
        const channels = [{
                id: 'telegram', name: 'Ops', type: 'telegram', enabled: false, status: 'failing',
                failureCount: 5, lastError: 'Timed out', config: { botToken: 'secret', chatId: 'private' },
            }];
        const result = buildOperationsDashboard([], [], channels, [], 0, now);
        expect(result.alerts.enabledChannels).toBe(0);
        expect(result.alerts.failingChannels).toEqual([{ id: 'telegram', name: 'Ops', enabled: false, lastError: 'Timed out' }]);
        expect(JSON.stringify(result)).not.toContain('secret');
    });
    it('keeps stopped sessions with unresolved broker exposure in the review queue', () => {
        const result = buildOperationsDashboard([account], [
            session({ status: 'stopped', reconciliationRequired: true }),
        ], [], [], 0, now);
        expect(result.counts.activeSessions).toBe(0);
        expect(result.counts.attentionSessions).toBe(1);
        expect(result.sessions[0].issues[0]).toContain('reconciled');
    });
    it('uses persisted session identity after account configuration changes', () => {
        const result = buildOperationsDashboard([{ ...account, platform: 'etoro' }], [
            session({ platform: 'mt5', environment: 'real' }),
            session({ id: 'old', platform: 'mt5', environment: 'real', status: 'stopped' }),
        ], [], [], 0, now);
        expect(result.sessions.every(row => row.platform === 'mt5' && row.environment === 'real')).toBe(true);
        expect(result.sessions.find(row => row.id === 's')?.issues).toContain('Account platform or environment no longer matches this session.');
        expect(result.sessions.find(row => row.id === 'old')?.issues).toEqual([]);
    });
    it('returns inventory and current session snapshots through the API, with no credentials', async () => {
        vi.mocked(loadMergedWorkspaceConfig).mockReturnValueOnce({
            accounts: { a: { ...account, credentials: { password: 'secret' } } },
        });
        vi.mocked(listOperateSessions).mockReturnValueOnce([session()]);
        const response = await dashboard.request('/dashboard/operations');
        expect(response.status).toBe(200);
        const data = await response.json();
        expect(data.counts.accounts).toBe(1);
        expect(data.sessions).toHaveLength(1);
        expect(JSON.stringify(data)).not.toContain('secret');
    });
    it('returns unavailable rather than a fake empty dashboard on a source error', async () => {
        vi.mocked(loadMergedWorkspaceConfig).mockImplementationOnce(() => { throw new Error('Unreadable config'); });
        const log = vi.spyOn(console, 'error').mockImplementation(() => { });
        const response = await dashboard.request('/dashboard/operations');
        expect(response.status).toBe(503);
        expect(await response.json()).toHaveProperty('error');
        log.mockRestore();
    });
});
