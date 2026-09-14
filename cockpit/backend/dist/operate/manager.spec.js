import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveSessionManager } from './manager.js';
const mocks = vi.hoisted(() => ({
    preflight: vi.fn(), start: vi.fn(), stop: vi.fn(), resume: vi.fn(), pause: vi.fn(),
    account: vi.fn(), flatten: vi.fn(), pnl: vi.fn(), limit: 1,
}));
vi.mock('./runner.js', () => ({ LiveSessionRunner: class {
        static magic = 202604;
        preflight = mocks.preflight;
        start = mocks.start;
        stop = mocks.stop;
        pause = mocks.pause;
        resume = mocks.resume;
    } }));
vi.mock('./adapters/mt5.js', () => ({
    Mt5QuoteSource: class {
    }, Mt5OrderRouter: class {
        flatten = mocks.flatten;
        getRealizedPnl = mocks.pnl;
        getIdentity = () => ({ login: 123, server: 'Broker' });
    },
}));
vi.mock('./account-loader.js', () => ({ loadAccount: mocks.account }));
vi.mock('../config.js', () => ({
    getSettings: () => ({ arpaboxConfig: { cockpit: { operate: { maxConcurrentSessions: mocks.limit } } } }),
}));
vi.mock('../alerts/bus.js', () => ({ emitAlert: vi.fn(async () => { }) }));
beforeEach(() => {
    vi.resetAllMocks();
    mocks.limit = 1;
    mocks.account.mockReturnValue({ id: 'account', enabled: true, platform: 'mt5', environment: 'demo', externalEaActive: false });
    mocks.preflight.mockResolvedValue(undefined);
    mocks.start.mockResolvedValue(undefined);
    mocks.stop.mockResolvedValue(undefined);
    mocks.flatten.mockResolvedValue({ closed: 0, failed: 0 });
    mocks.pnl.mockResolvedValue(0);
});
function session(id) {
    return { id, accountId: id, status: 'starting', startedAt: '2026-09-14T09:00:00Z', ownershipVersion: 1,
        brokerIdentity: { login: 123, server: 'Broker' },
        strategyFile: 'test.pine', instruments: ['X'],
        risk: { maxRiskPctPerTrade: 1, maxOpenPositions: 3, maxDailyLossPct: 3 },
        metrics: { ordersSent: 0, signalsTaken: 0, realizedPnl: 0, unrealizedPnl: 0 } };
}
describe('LiveSessionManager', () => {
    it.each([
        { platform: 'etoro', environment: 'demo' },
        { platform: 'unknown', environment: 'demo' },
        { platform: 'mt5', environment: 'unknown' },
    ])('rejects unsupported account configuration before strategy loading: %j', async (config) => {
        mocks.account.mockReturnValue({ id: 'account', enabled: true, externalEaActive: false, ...config });
        const manager = new LiveSessionManager();
        manager.init({ getSession: () => undefined, persist: vi.fn() });
        const item = session('a');
        await expect(manager.startSession(item, 'M5')).rejects.toThrow();
        expect(mocks.preflight).not.toHaveBeenCalled();
        expect(item.status).toBe('error');
    });
    it('reserves concurrency slots before asynchronous preflight', async () => {
        let release;
        mocks.preflight.mockReturnValue(new Promise(resolve => { release = resolve; }));
        const manager = new LiveSessionManager();
        manager.init({ getSession: () => undefined, persist: vi.fn() });
        const starting = manager.startSession(session('a'), 'M5');
        const second = session('b');
        await expect(manager.startSession(second, 'M5')).rejects.toThrow('Maximum concurrent');
        expect(second.status).toBe('error');
        release();
        await starting;
        expect(mocks.start).toHaveBeenCalledTimes(1);
    });
    it('cleans quote resources when startup partially fails', async () => {
        mocks.start.mockRejectedValue(new Error('quote connection failed'));
        const manager = new LiveSessionManager();
        manager.init({ getSession: () => undefined, persist: vi.fn() });
        const item = session('a');
        await expect(manager.startSession(item, 'M5')).rejects.toThrow('quote connection');
        expect(mocks.stop).toHaveBeenCalledWith({ flatten: false });
        expect(manager.hasRunner('a')).toBe(false);
        expect(item.status).toBe('error');
    });
    it('retains the runner after failed flatten so the operator can retry', async () => {
        const manager = new LiveSessionManager();
        const item = session('a');
        manager.init({ getSession: () => item, persist: vi.fn() });
        await manager.startSession(item, 'M5');
        expect(item).toMatchObject({ platform: 'mt5', environment: 'demo' });
        mocks.stop.mockRejectedValueOnce(new Error('flatten failed'));
        await expect(manager.stopSession('a', true)).rejects.toThrow('flatten failed');
        expect(manager.hasRunner('a')).toBe(true);
        await manager.stopSession('a', true);
        expect(manager.hasRunner('a')).toBe(false);
    });
    it('waits for startup to finish before releasing a stopping session', async () => {
        let release;
        mocks.start.mockReturnValue(new Promise(resolve => { release = resolve; }));
        const manager = new LiveSessionManager();
        const item = session('a');
        manager.init({ getSession: () => item, persist: vi.fn() });
        const starting = manager.startSession(item, 'M5');
        const stopping = manager.stopSession('a', false);
        expect(item.status).toBe('stopping');
        expect(mocks.stop).not.toHaveBeenCalled();
        release();
        await starting;
        await stopping;
        expect(mocks.stop).toHaveBeenCalledTimes(1);
    });
    it('fails recovery flatten for legacy sessions whose ownership cannot be proven', async () => {
        const manager = new LiveSessionManager();
        const item = session('a');
        delete item.ownershipVersion;
        manager.init({ getSession: () => item, persist: vi.fn() });
        await expect(manager.stopSession('a', true)).rejects.toThrow('ownership cannot be proven');
        expect(mocks.flatten).not.toHaveBeenCalled();
    });
    it('allows broker-verified recovery flatten for persisted v1 ownership', async () => {
        const manager = new LiveSessionManager();
        const item = session('a');
        item.reconciliationRequired = true;
        manager.init({ getSession: () => item, persist: vi.fn() });
        expect(await manager.stopSession('a', true)).toBe(true);
        expect(item.reconciliationRequired).toBe(false);
        expect(mocks.flatten).toHaveBeenCalledTimes(1);
    });
});
