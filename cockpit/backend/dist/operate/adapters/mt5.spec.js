import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { Mt5OrderRouter, Mt5QuoteSource } from './mt5.js';
import { BrokerOrderRejectedError } from '../types.js';
import { BridgeHttpError } from '../../mt5/terminal-health.js';
const mocks = vi.hoisted(() => ({ call: vi.fn(), post: vi.fn(), login: 123 }));
vi.mock('../../mt5/index.js', () => ({ bridgeCall: mocks.call, bridgePost: mocks.post }));
vi.mock('../../mt5/manager-singleton.js', () => ({ getTerminalManager: () => ({
        getAllInstances: () => [{ account: { id: 'account', login: mocks.login, server: 'Broker' }, status: 'running' }],
    }) }));
const now = Date.parse('2026-09-14T09:05:00Z');
const prefix = `op:${createHash('sha256').update('session').digest('hex').slice(0, 16)}:`;
const owned = { ticket: 1, symbol: 'X', type: 'buy', volume: 1, open_price: 100,
    current_price: 101, sl: 90, tp: 120, profit: 10, swap: -1, magic: 202604, comment: prefix + 'entry',
    identifier: 1, open_time_msc: now };
const capabilities = {
    login: 123, server: 'Broker', operate_protocol: 2, margin_mode: 2, trade_mode: 0,
    trade_allowed: true, trade_expert: true, terminal_trade_allowed: true, mql_trade_allowed: true,
    equity: 10_000, balance: 10_000, currency: 'EUR',
    server_time: now / 1000, utc_time: now / 1000,
};
const request = { clientId: 'entry', symbol: 'X', direction: 1, volume: 0.1, limitPrice: null, stopLoss: 90 };
beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    vi.resetAllMocks();
    mocks.login = 123;
    mocks.call.mockImplementation(async (_instance, path) => {
        if (path === '/api/account-info')
            return capabilities;
        if (path === '/api/positions')
            return [];
        if (path === '/api/orders')
            return [];
        if (path.startsWith('/api/history/deals'))
            return [];
        if (path.startsWith('/api/tick'))
            return { bid: 100, ask: 101, time: now / 1000 };
        if (path.startsWith('/api/symbol-info'))
            return { point: 0.01, volume_min: 0.01, volume_max: 100,
                volume_step: 0.01, trade_tick_size: 0.1, trade_tick_value: 2, trade_tick_value_loss: 2.5, trade_contract_size: 100 };
        throw new Error(`Unexpected bridge read: ${path}`);
    });
});
afterEach(() => { vi.useRealTimers(); });
function router() { return new Mt5OrderRouter('account', 202604, 'session', new Date(now).toISOString()); }
describe('MT5 Operate ownership and capabilities', () => {
    it('binds a session to its original broker login even if the account alias is reused', async () => {
        const bound = router();
        mocks.login = 456;
        await expect(bound.getPositions()).rejects.toThrow('account changed');
        await expect(bound.flatten()).rejects.toThrow('account changed');
        expect(mocks.post).not.toHaveBeenCalled();
    });
    it.each([
        { operate_protocol: undefined }, { operate_protocol: 1 }, { margin_mode: 0 }, { trade_expert: false },
        { terminal_trade_allowed: false }, { mql_trade_allowed: false }, { login: 456 }, { server: 'Other' },
        { trade_mode: undefined }, { trade_mode: 1 },
        { server_time: now / 1000 + 7200 }, { server_time: undefined }, { utc_time: now / 1000 - 60 },
    ])('fails closed on missing capability or account mismatch: %j', async (override) => {
        mocks.call.mockResolvedValue({ ...capabilities, ...override });
        expect((await router().getCapabilities()).tradeAllowed).toBe(false);
        await expect(router().openOrder(request)).rejects.toThrow();
        expect(mocks.post).not.toHaveBeenCalled();
    });
    it('does not claim positions from manual trades, another session, or an EA sharing the magic', async () => {
        mocks.call.mockResolvedValue([owned, { ...owned, ticket: 2, comment: 'arpabox:external' },
            { ...owned, ticket: 3, magic: 999 }, { ...owned, ticket: 4, comment: 'op:another-session:entry' }]);
        expect(await router().getPositions()).toEqual([expect.objectContaining({ brokerOrderId: '1', unrealizedPnl: 9 })]);
    });
    it('refuses closing a ticket that does not belong to this session', async () => {
        await expect(router().closePosition({ brokerOrderId: '99', symbol: 'X', direction: 1, volume: 1 })).rejects.toThrow('not owned');
        expect(mocks.post).not.toHaveBeenCalled();
    });
    it('preserves TP on SL modification and checks the broker acknowledgement', async () => {
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => path === '/api/positions' ? [owned] : fallback(instance, path));
        mocks.post.mockResolvedValue({ ok: false, code: 'rejected' });
        await expect(router().modifyStop('1', 'X', 98)).rejects.toThrow('rejected');
        expect(mocks.post).toHaveBeenCalledWith(expect.anything(), '/api/modify-position', expect.objectContaining({ sl: 98, tp: 120, owner: prefix, magic: 202604 }));
    });
    it('refuses excessive stop risk and acknowledges unchanged positions as close failure', async () => {
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => path === '/api/positions' ? [owned] : fallback(instance, path));
        await expect(router().modifyStop('1', 'X', 85)).rejects.toThrow('nominal risk');
        mocks.post.mockResolvedValue({ ok: true });
        await expect(router().closePosition({ brokerOrderId: '1', symbol: 'X', direction: 1, volume: 1 }))
            .rejects.toThrow('differs from requested');
    });
    it('permits source stop updates within the nominal risk budget, including widening', async () => {
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => path === '/api/positions'
            ? [{ ...owned, sl: 99 }] : fallback(instance, path));
        mocks.post.mockResolvedValue({ ok: true });
        await router().modifyStop('1', 'X', 98);
        expect(mocks.post).toHaveBeenCalledWith(expect.anything(), '/api/modify-position', expect.objectContaining({ sl: 98, tp: 120, maxRiskPct: 1 }));
    });
    it('sends only the requested partial volume and verifies remaining quantity using stable position identity', async () => {
        let remaining = 1;
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => path === '/api/positions'
            ? [{ ...owned, ticket: remaining === 1 ? 1 : 2, volume: remaining }] : fallback(instance, path));
        mocks.post.mockImplementation(async (_instance, path, body) => {
            expect(path).toBe('/api/close-position');
            expect(body).toMatchObject({ ticket: 1, volume: 0.5, owner: prefix });
            remaining = 0.5;
            return { ok: true, volume: 0.5, price: 101 };
        });
        expect(await router().closePosition({ brokerOrderId: '1', symbol: 'X', direction: 1, volume: 0.5 }))
            .toMatchObject({ executedVolume: 0.5, fillPrice: 101 });
    });
    it('does not send pending orders or accept an acknowledgement without a ticket', async () => {
        await expect(router().openOrder({ ...request, limitPrice: 95 })).rejects.toThrow('Pending');
        mocks.post.mockResolvedValue({ ok: true });
        await expect(router().openOrder(request)).rejects.toThrow('reliable ticket');
    });
    it('classifies HTTP broker rejection separately from a broker timeout', async () => {
        mocks.post.mockRejectedValueOnce(new BridgeHttpError('/api/open-position', 500, '{"ok":false,"code":10019}'));
        await expect(router().openOrder(request)).rejects.toBeInstanceOf(BrokerOrderRejectedError);
        mocks.post.mockRejectedValueOnce(new BridgeHttpError('/api/open-position', 500, '{"ok":false,"code":10012}'));
        await expect(router().openOrder(request)).rejects.toThrow('outcome is unknown');
    });
    it('cancels only owned pending orders before flattening and verifies the account afterwards', async () => {
        const order = { ticket: 10, magic: 202604, comment: prefix + 'entry' };
        let cancelled = false;
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => path === '/api/orders'
            ? [...(cancelled ? [] : [order]), { ...order, ticket: 11, comment: 'manual' }]
            : fallback(instance, path));
        mocks.post.mockImplementation(async (_instance, path, body) => {
            expect(path).toBe('/api/cancel-order');
            expect(body.ticket).toBe(10);
            cancelled = true;
            return { ok: true };
        });
        expect(await router().flatten()).toEqual({ closed: 0, failed: 0 });
        expect(mocks.post).toHaveBeenCalledTimes(1);
    });
    it('still allows owned risk-reducing flatten when the broker clock is unsupported', async () => {
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => path === '/api/account-info'
            ? { ...capabilities, server_time: capabilities.server_time + 7200 } : fallback(instance, path));
        const bound = router();
        expect((await bound.getCapabilities()).reason).toContain('UTC');
        expect(await bound.flatten()).toEqual({ closed: 0, failed: 0 });
        expect(mocks.post).not.toHaveBeenCalled();
    });
});
describe('MT5 broker accounting and market data', () => {
    it('uses broker tick value in account currency without a second FX conversion', async () => {
        expect(await router().getSizingContext('X')).toEqual(expect.objectContaining({
            tickValue: 2.5, accountCurrency: 'EUR', profitCurrency: 'EUR', fxRateProfitToAccount: 1,
            unitsPerLot: 100, pointValue: 0.25, pointSize: 0.01,
            bid: 100, ask: 101, slippageDistance: 0.2,
        }));
        expect(mocks.call).toHaveBeenCalledTimes(3);
    });
    it.each([0, undefined, NaN])('refuses missing or invalid broker contract units: %s', async (contractSize) => {
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => {
            const result = await fallback(instance, path);
            return path.startsWith('/api/symbol-info') ? { ...result, trade_contract_size: contractSize } : result;
        });
        await expect(router().getSizingContext('X')).rejects.toThrow('sizing data');
    });
    it('reconstructs actual partial closing fills in order and allocates opening fees once', async () => {
        const bound = router();
        mocks.post.mockResolvedValue({ ok: true, order: 1, volume: 1, price: 100 });
        await bound.openOrder({ ...request, volume: 1 });
        const comment = mocks.post.mock.calls[0][2].comment;
        const entry = { ticket: 1, position_id: 1, symbol: 'X', type: 'buy', entry: 'in', volume: 1,
            price: 100, profit: 0, commission: -4, fee: 0, swap: 0, time: now / 1000, time_msc: now,
            magic: 202604, comment };
        const close = { ...entry, entry: 'out', type: 'sell', magic: 0, comment: '[sl]', volume: 0.25, commission: -0.5 };
        const deals = [
            { ...close, ticket: 4, time_msc: now + 3000, profit: -2, price: 98 },
            entry,
            { ...entry, position_id: 99, magic: 0, comment: 'unrelated' },
            { ...close, ticket: 3, time_msc: now + 2000, profit: 5, price: 120, fee: -0.25 },
            { ...close, ticket: 2, time_msc: now + 1000, volume: 0.5, profit: 10, price: 120, commission: -1 },
        ];
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => path.startsWith('/api/history/deals') ? deals : fallback(instance, path));
        const trades = await bound.getClosedTrades();
        expect(trades.map(t => [t.brokerDealId, t.volume, t.pnl])).toEqual([['2', 0.5, 7], ['3', 0.25, 3.25], ['4', 0.25, -3.5]]);
        expect(trades.every(t => t.clientId === 'entry' && t.positionId === '1' && t.openedAt === now && t.entryPrice === 100)).toBe(true);
        expect(trades.reduce((sum, t) => sum + t.pnl, 0)).toBe(await bound.getRealizedPnl());
    });
    it.each(['unknown-entry', 'oversized-close', 'missing-time', 'inout'])('fails closed on unreconciled broker history: %s', async (failure) => {
        const bound = router();
        mocks.post.mockResolvedValue({ ok: true, order: 1 });
        await bound.openOrder(request);
        const entry = { ticket: 1, position_id: 1, symbol: 'X', type: 'buy', entry: 'in', volume: 1, price: 100,
            profit: 0, commission: 0, fee: 0, swap: 0, magic: 202604, comment: mocks.post.mock.calls[0][2].comment,
            time: now / 1000, time_msc: now };
        const deals = [entry];
        if (failure === 'unknown-entry')
            entry.comment = prefix + 'unknown';
        if (failure === 'missing-time')
            delete deals[0].time_msc;
        if (failure === 'inout')
            entry.entry = 'inout';
        if (failure === 'oversized-close')
            deals.push({ ...entry, ticket: 2, entry: 'out', volume: 2, time_msc: now + 1000 });
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => path.startsWith('/api/history/deals') ? deals : fallback(instance, path));
        await expect(bound.getClosedTrades()).rejects.toThrow();
    });
    it('attributes broker-triggered exit PnL and opening fees by position id', async () => {
        mocks.call.mockResolvedValue([
            { magic: 202604, comment: prefix + 'entry', position_id: 7, time: now / 1000, profit: 0, swap: 0, commission: -2 },
            { magic: 0, comment: '[sl]', position_id: 7, time: now / 1000 + 60, profit: -50, swap: -1, commission: -2, fee: -1 },
            { magic: 202604, comment: 'external', position_id: 8, time: now / 1000, profit: 999, swap: 0, commission: 0 },
        ]);
        const fractionalStart = new Mt5OrderRouter('account', 202604, 'session', new Date(now + 100).toISOString());
        expect(await fractionalStart.getRealizedPnl()).toBe(-56);
    });
    it('propagates history failure instead of resetting reported PnL to zero', async () => {
        mocks.call.mockRejectedValue(new Error('history unavailable'));
        await expect(router().getRealizedPnl()).rejects.toThrow('history unavailable');
    });
    it('includes unrelated account exposures and floating loss in the daily guard', async () => {
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => {
            if (path === '/api/account-info')
                return { ...capabilities, equity: 9500 };
            if (path === '/api/positions')
                return [owned, { ...owned, ticket: 2, comment: 'manual' }];
            if (path === '/api/orders')
                return [{}];
            return fallback(instance, path);
        });
        expect(await router().getRiskSnapshot()).toEqual({ equity: 9500, dailyLossPct: 5, exposureCount: 3 });
    });
    it('does not keep stale repeated quotes healthy', async () => {
        const source = new Mt5QuoteSource('account');
        const tick = vi.fn();
        source.onTick(tick);
        await source.start(['X']);
        await vi.advanceTimersByTimeAsync(31_000);
        expect(tick).toHaveBeenCalledTimes(1);
        expect(source.isHealthy()).toBe(false);
        await source.stop();
    });
    it('does not let a deposit hide trading losses from the daily limit', async () => {
        const fallback = mocks.call.getMockImplementation();
        mocks.call.mockImplementation(async (instance, path) => {
            if (path === '/api/account-info')
                return { ...capabilities, balance: 20_000, equity: 15_000 };
            if (path.startsWith('/api/history/deals'))
                return [
                    { profit: 10_000, swap: 0, commission: 0, external_flow: true },
                ];
            return fallback(instance, path);
        });
        expect((await router().getRiskSnapshot()).dailyLossPct).toBe(50);
    });
    it('rejects stale initial quotes', async () => {
        mocks.call.mockResolvedValue({ bid: 100, ask: 101, time: (now - 60_000) / 1000 });
        const source = new Mt5QuoteSource('account');
        await expect(source.start(['X'])).rejects.toThrow('Fresh quotes');
        await source.stop();
    });
    it('uses authoritative closed OHLCV and excludes the current partial candle', async () => {
        const candle = { open: 100, high: 105, low: 95, close: 101, tick_volume: 99 };
        mocks.call.mockResolvedValue([{ ...candle, time: now / 1000 - 300 }, { ...candle, time: now / 1000 }]);
        const source = new Mt5QuoteSource('account');
        expect(await source.getCandles('X', 'M5', 1000)).toEqual([{ time: now - 300_000,
                open: 100, high: 105, low: 95, close: 101, volume: 99 }]);
    });
});
