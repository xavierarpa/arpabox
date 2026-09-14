import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { tokenize, parseWithErrors, extractSettings } from '@arpabox/tools/pine-lib';
import { generate } from '@arpabox/tools/pine2js';
import { BrokerOrderRejectedError, TIMEFRAME_MS } from './types.js';
import { emitAlert } from '../alerts/bus.js';
import { closeVolume, computeVolume, isTradingWindow, LiveSessionRunner, validateRisk } from './runner.js';
const mocks = vi.hoisted(() => ({ pineMain: vi.fn(), write: vi.fn(), load: vi.fn() }));
vi.mock('./strategy-loader.js', () => ({
    loadStrategyModule: mocks.load, preflightStopLoss: () => ({ ok: true, entries: [] }),
}));
vi.mock('./events-writer.js', () => ({
    EventsWriter: class {
        write = mocks.write;
        close = async () => { };
    },
}));
vi.mock('../config.js', () => ({ getSettings: () => ({ workspaceRoot: process.cwd() }) }));
vi.mock('../alerts/bus.js', () => ({ emitAlert: vi.fn(async () => { }) }));
const now = Date.parse('2026-09-14T09:05:00Z');
function sizing() {
    return { symbol: 'X', equity: 10_000, accountCurrency: 'USD', profitCurrency: 'USD',
        tickSize: 1, tickValue: 10, volumeMin: 0.01, volumeMax: 100, volumeStep: 0.01,
        fxRateProfitToAccount: 1, bid: 110, ask: 111, quoteTime: Date.now(), slippageDistance: 1,
        unitsPerLot: 100, pointValue: 0.1, pointSize: 1 };
}
class Runtime {
    barIndex = -1;
    candle = null;
    strategy = { entry: vi.fn(), exit: vi.fn(), close: vi.fn(), processBar: vi.fn() };
    open = { get: () => this.candle?.open };
    high = { get: () => this.candle?.high };
    low = { get: () => this.candle?.low };
    close = { get: () => this.candle?.close };
    feedCandle(candle) { this.candle = candle; this.barIndex++; }
}
function setup(runtimeCtor = Runtime, timeframe = 'M5', startTime = now) {
    const interval = TIMEFRAME_MS[timeframe];
    const session = { id: 'session', accountId: 'account', strategyFile: 'test.pine',
        instruments: ['X'], status: 'starting', startedAt: new Date(startTime).toISOString(),
        risk: { maxRiskPctPerTrade: 1, maxOpenPositions: 3, maxDailyLossPct: 3 },
        metrics: { ordersSent: 0, signalsTaken: 0, realizedPnl: 0, unrealizedPnl: 0 } };
    let listener = () => { };
    const positions = [];
    const closedTrades = [];
    let nextTicket = 1;
    const candles = Array.from({ length: 1000 }, (_, i) => ({
        time: startTime - (1000 - i) * interval, open: 100, high: 100, low: 100, close: 100, volume: 1,
    }));
    const quotes = {
        getCandles: vi.fn(async () => candles.slice(-1000)),
        start: vi.fn(async () => { listener('X', { time: startTime + 1, price: 100 }); }),
        stop: vi.fn(async () => { }),
        onTick: cb => { listener = cb; return () => { listener = () => { }; }; },
        isHealthy: vi.fn(() => true), getLastTickAt: () => Date.now(),
    };
    const router = {
        getCapabilities: vi.fn(async () => ({ tradeAllowed: true, bridgeReady: true })),
        getPositions: vi.fn(async () => structuredClone(positions)),
        getClosedTrades: vi.fn(async () => structuredClone(closedTrades)),
        getSizingContext: vi.fn(async () => sizing()),
        getRealizedPnl: vi.fn(async () => 0), getRealizedPnlToday: vi.fn(async () => 0),
        getRiskSnapshot: vi.fn(async () => ({ equity: 10_000, dailyLossPct: 0, exposureCount: positions.length })),
        openOrder: vi.fn(async (request) => {
            const ticket = String(nextTicket++);
            positions.push({ brokerOrderId: ticket, positionId: ticket, clientId: request.clientId, symbol: 'X', direction: request.direction,
                volume: request.volume, openPrice: request.direction === 1 ? 111 : 110, currentPrice: 110, stopLoss: request.stopLoss,
                takeProfit: request.takeProfit ?? null, unrealizedPnl: -1, openedAt: Date.now() });
            return { brokerOrderId: ticket, fillPrice: 111, executedVolume: request.volume, raw: {} };
        }),
        modifyStop: vi.fn(async (ticket, _symbol, stop, takeProfit) => {
            const position = positions.find(p => p.brokerOrderId === ticket);
            position.stopLoss = stop;
            if (takeProfit !== undefined)
                position.takeProfit = takeProfit;
        }),
        closePosition: vi.fn(async (request) => {
            const index = positions.findIndex(p => p.brokerOrderId === request.brokerOrderId);
            const position = positions[index];
            closedTrades.push({ brokerDealId: String(1000 + closedTrades.length), positionId: position.positionId,
                clientId: position.clientId, symbol: position.symbol, direction: position.direction,
                volume: request.volume, entryPrice: position.openPrice, exitPrice: 110,
                openedAt: position.openedAt, closedAt: Date.now(), pnl: 0 });
            position.volume = Number((position.volume - request.volume).toFixed(10));
            if (!position.volume)
                positions.splice(index, 1);
            return { brokerOrderId: request.brokerOrderId, fillPrice: 110, executedVolume: request.volume, raw: {} };
        }),
        flatten: vi.fn(async () => { const closed = positions.length; positions.length = 0; return { closed, failed: 0 }; }),
    };
    const runner = new LiveSessionRunner({ session, platform: 'mt5', environment: 'demo', timeframe,
        router, quotes, persist: vi.fn(), runtimeCtor });
    const tickNext = (changes = {}, offset = 0) => {
        const time = startTime + (offset + 1) * interval;
        vi.setSystemTime(time + 1);
        candles.push({ time: startTime + offset * interval, open: 100, high: 110, low: 100, close: 110, volume: 500, ...changes });
        listener('X', { time: time + 1, price: 110 });
    };
    const drain = () => runner.queue;
    return { runner, session, router, quotes, candles, positions, closedTrades, tickNext, drain };
}
function signal(rt) {
    rt.strategy.entry('long', 1);
    rt.strategy.exit('protect', 'long', undefined, undefined, undefined, 140, undefined, 100);
}
function configureStrategy(strategyOptions) {
    mocks.load.mockResolvedValue({ pineMain: mocks.pineMain, settings: { indicator: 'test', inputs: [], styles: [] },
        pinePath: 'test.pine', jsPath: 'test.js', declKind: 'strategy', strategyOptions });
}
beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    vi.clearAllMocks();
    mocks.pineMain.mockImplementation(signal);
    configureStrategy({ default_qty_type: 'fixed', default_qty_value: 83, slippage: 1 });
});
afterEach(() => { vi.useRealTimers(); });
describe('risk sizing', () => {
    it('converts Pine units to lots and floors the broker step without risk-resizing', () => {
        const volume = computeVolume({ userQty: 83.9, riskPct: 1, entryPrice: 112, stopPrice: 100, sizing: sizing() });
        expect(volume).toBe(0.83);
        expect(volume * 120).toBeLessThanOrEqual(100);
    });
    it('rejects an oversized explicit quantity instead of clipping it to the risk budget', () => {
        expect(() => computeVolume({ userQty: 100, riskPct: 1, entryPrice: 112, stopPrice: 100, sizing: sizing() }))
            .toThrow('not resized');
    });
    it('treats 10 as percent-equity allocation at the decision price, not a risk percentage', () => {
        expect(computeVolume({ userQty: null, riskPct: 1, quantityPrice: 100, entryPrice: 102, stopPrice: 95,
            sizing: { ...sizing(), tickValue: 100, pointValue: 1 },
            strategyOptions: { default_qty_type: 'percent_of_equity', default_qty_value: 10 } })).toBe(0.1);
    });
    it('preserves fixed and cash allocation declarations without substituting risk-sized lots', () => {
        expect(computeVolume({ userQty: null, riskPct: 1, entryPrice: 112, stopPrice: 100, sizing: sizing() })).toBe(0.01);
        expect(computeVolume({ userQty: null, riskPct: 1, quantityPrice: 100, entryPrice: 112, stopPrice: 100,
            sizing: sizing(), strategyOptions: { default_qty_type: 'cash', default_qty_value: 800 } })).toBe(0.8);
    });
    it('floors partial closes against remaining volume and refuses dust or uncloseable leftovers', () => {
        expect(closeVolume(0.5, 1, sizing())).toBe(0.5);
        expect(closeVolume(0.25, 0.5, sizing())).toBe(0.25);
        expect(closeVolume(1, 0.5, sizing())).toBe(0.5);
        expect(() => closeVolume(0.005, 0.01, sizing())).toThrow('volume constraints');
        expect(() => closeVolume(0.2, 0.25, { ...sizing(), volumeMin: 0.1 })).toThrow('volume constraints');
    });
    it.each([null, { ...sizing(), equity: 0 }, { ...sizing(), tickValue: NaN },
        { ...sizing(), fxRateProfitToAccount: null }, { ...sizing(), volumeStep: 0 }])('refuses unknown risk inputs', context => {
        expect(() => computeVolume({ userQty: null, riskPct: 1, entryPrice: 112, stopPrice: 100, sizing: context })).toThrow();
    });
    it('does not round up to an unaffordable broker minimum', () => {
        expect(() => computeVolume({ userQty: null, riskPct: 0.01, entryPrice: 112, stopPrice: 100,
            sizing: { ...sizing(), volumeMin: 1 } })).toThrow('volume bounds');
    });
    it.each([0, -1, 1.01, NaN, Infinity])('rejects risk percentage %s', riskPct => {
        expect(() => validateRisk({ maxRiskPctPerTrade: riskPct, maxOpenPositions: 1, maxDailyLossPct: 3 })).toThrow();
    });
    it('uses only the configured UTC trading windows', () => {
        expect(isTradingWindow(Date.parse('2026-09-14T09:00:00Z'))).toBe(true);
        expect(isTradingWindow(Date.parse('2026-09-14T10:00:00Z'))).toBe(false);
        expect(isTradingWindow(Date.parse('2026-09-14T15:30:00Z'))).toBe(true);
        expect(isTradingWindow(Date.parse('2026-09-14T16:30:00Z'))).toBe(false);
        expect(isTradingWindow(Date.parse('2026-09-12T09:30:00Z'))).toBe(false);
    });
});
describe('LiveSessionRunner', () => {
    it('seeds the final known bar index before any historical strategy evaluation', async () => {
        let firstLastBarIndex;
        mocks.pineMain.mockImplementation((runtime) => {
            if (runtime.barIndex === 0)
                firstLastBarIndex = runtime.lastBarIndex;
            signal(runtime);
        });
        const { runner } = setup();
        await runner.preflight();
        await runner.start();
        expect(firstLastBarIndex).toBe(999);
        await runner.stop({ flatten: false });
    });
    it('supplies authoritative broker tick size and the selected candle timeframe to the runtime', async () => {
        const options = [];
        class InstrumentRuntime extends Runtime {
            constructor(_settings, opts) {
                super();
                options.push(opts);
            }
        }
        const { runner } = setup(InstrumentRuntime);
        await runner.preflight();
        await runner.start();
        expect(options).toEqual([{ strategyMode: false, minTick: 1, timeframe: '5', initialCapital: 10000, pointValue: 0.1, timezone: 'UTC' }]);
        await runner.stop({ flatten: false });
    });
    it('refuses a broker real account mislabeled as demo in configuration', async () => {
        const { runner, router } = setup();
        vi.mocked(router.getCapabilities).mockResolvedValue({ tradeAllowed: true, bridgeReady: true, environment: 'real' });
        await expect(runner.preflight()).rejects.toThrow('Broker account is real');
        expect(router.openOrder).not.toHaveBeenCalled();
    });
    it('routes a freshly compiled supported Pine strategy through the actual PineRuntime', async () => {
        const runtime = await import(/* @vite-ignore */ pathToFileURL(resolve(process.cwd(), '..', '..', 'pine-runtime.ts')).href);
        const source = `//@version=6
strategy("Raw candle strategy", default_qty_value=76, slippage=1)
if close > open and close > close[1]
    strategy.entry("long", strategy.long, comment="signal")
    strategy.exit("protect", "long", stop=low - 1, limit=high + 20, comment="protection")
if close < open
    strategy.close("long", comment="exit")
`;
        const { program, errors } = parseWithErrors(tokenize(source));
        expect(errors).toHaveLength(0);
        const code = generate(program, {}, { moduleFormat: 'cjs' });
        const module = { exports: {} };
        new Function('require', 'module', code)(() => runtime, module);
        mocks.load.mockResolvedValue({ pineMain: module.exports.pineMain,
            settings: { indicator: 'test', inputs: [], styles: [] }, sourceHash: 'verified-source',
            codeHash: 'verified-code', runtimePath: resolve(process.cwd(), '..', '..', 'pine-runtime.ts'),
            strategyOptions: { default_qty_value: 76, slippage: 1 } });
        const { runner, session, router, tickNext, drain } = setup(runtime.PineRuntime);
        await runner.preflight();
        await runner.start();
        expect(router.openOrder).not.toHaveBeenCalled();
        tickNext();
        await drain();
        expect(session.status).toBe('running');
        expect(session.strategyHash).toBe('verified-source');
        expect(session.strategyCodeHash).toBe('verified-code');
        expect(mocks.write).toHaveBeenCalledWith(expect.objectContaining({ category: 'lifecycle', phase: 'starting',
            strategyHash: 'verified-source', strategyCodeHash: 'verified-code',
            strategyRuntimePath: session.strategyRuntimePath }));
        expect(router.openOrder).toHaveBeenCalledWith(expect.objectContaining({ stopLoss: 99, takeProfit: 130, volume: 0.76 }));
        tickNext({ open: 110, high: 110, low: 105, close: 105 }, 1);
        await drain();
        expect(router.closePosition).toHaveBeenCalledWith(expect.objectContaining({ brokerOrderId: '1', clientId: 'long' }));
        expect(session.status).toBe('running');
        await runner.stop({ flatten: false });
    });
    it('warms up without orders, then pairs same-bar protection with the declared entry size', async () => {
        const { runner, session, router, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        expect(mocks.pineMain).toHaveBeenCalledTimes(1000);
        expect(router.openOrder).not.toHaveBeenCalled();
        tickNext();
        await drain();
        expect(router.openOrder).toHaveBeenCalledWith(expect.objectContaining({
            stopLoss: 100, takeProfit: 140, limitPrice: null, volume: 0.83,
        }));
        expect(session.metrics).toEqual({ ordersSent: 1, signalsTaken: 1, realizedPnl: 0, unrealizedPnl: -1 });
        expect(session.accountCurrency).toBe('USD');
        expect(mocks.write).toHaveBeenCalledWith(expect.objectContaining({ category: 'state', accountCurrency: 'USD' }));
        expect(emitAlert).toHaveBeenCalledWith(expect.objectContaining({ eventDefId: 'operate.started' }));
        expect(emitAlert).toHaveBeenCalledWith(expect.objectContaining({ eventDefId: 'order.placed', payload: expect.objectContaining({ brokerOrderId: '1' }) }));
        await runner.stop({ flatten: false });
        expect(session.reconciliationRequired).toBe(true);
    });
    it('uses actual broker trade views for dynamic pyramiding and repeated remaining-quantity closes', async () => {
        const runtime = await import(/* @vite-ignore */ pathToFileURL(resolve(process.cwd(), '..', '..', 'pine-runtime.ts')).href);
        const source = `//@version=5
strategy("Broker history", pyramiding=2, default_qty_value=20, slippage=1)
var sequence = 0
previousSize = strategy.position_size[1]
if bar_index >= 1000 and strategy.opentrades < 2
    sequence += 1
    entryId = "Long " + str.tostring(sequence)
    strategy.entry(entryId, strategy.long)
    strategy.exit(entryId + " Exit", from_entry=entryId, stop=100)
if bar_index >= 1002
    strategy.close(strategy.opentrades.entry_id(0), qty_percent=50)
`;
        const { program, errors } = parseWithErrors(tokenize(source));
        expect(errors).toHaveLength(0);
        const module = { exports: {} };
        new Function('require', 'module', generate(program, {}, { moduleFormat: 'cjs' }))(() => runtime, module);
        const snapshots = [];
        mocks.load.mockResolvedValue({ settings: { indicator: 'test', inputs: [], styles: [] },
            strategyOptions: module.exports.PINE_STRATEGY, pineMain: (rt) => {
                if (rt.barIndex >= 1000)
                    snapshots.push({
                        size: rt.strategy.position_size, previousSize: rt.historyGet?.('strategy.position_size', rt.strategy.position_size, 1),
                        open: rt.strategy.opentrades, closed: rt.strategy.closedtrades,
                    });
                module.exports.pineMain(rt);
            } });
        const { runner, session, router, positions, tickNext, drain } = setup(runtime.PineRuntime);
        await runner.preflight();
        await runner.start();
        for (let i = 0; i < 4; i++) {
            tickNext({}, i);
            await drain();
        }
        expect(session.status).toBe('running');
        expect(router.openOrder).toHaveBeenCalledTimes(2);
        expect(vi.mocked(router.openOrder).mock.calls.map(([order]) => [order.clientId, order.volume]))
            .toEqual([['Long 1', 0.2], ['Long 2', 0.2]]);
        expect(vi.mocked(router.closePosition).mock.calls.map(([order]) => order.volume)).toEqual([0.1, 0.05]);
        expect(positions.map(p => p.volume)).toEqual([0.05, 0.2]);
        expect(snapshots.map(s => s.size)).toEqual([0, 20, 40, 30]);
        expect(snapshots[3].previousSize).toBe(40);
        expect(Number(snapshots[3].open)).toBe(2);
        expect(snapshots[3].open.size(0)).toBe(10);
        expect(snapshots[1].open.size(0)).toBe(20);
        expect(Number(snapshots[3].closed)).toBe(1);
        expect(snapshots[3].closed.size(0)).toBe(10);
        expect(snapshots[3].closed.entry_bar_index(0)).toBe(1001);
        expect(snapshots[3].closed.exit_bar_index(0)).toBe(1003);
        expect(mocks.write).toHaveBeenCalledWith(expect.objectContaining({ category: 'position',
            action: 'partially-closed', brokerOrderId: '1', closedVolume: 0.05 }));
        await runner.stop({ flatten: true });
    });
    it('executes the authorized BoxEngine source with attached box protection through a mocked broker', async () => {
        const root = resolve(process.cwd(), '..', '..');
        const runtime = await import(/* @vite-ignore */ pathToFileURL(resolve(root, 'pine-runtime.ts')).href);
        const source = readFileSync(resolve(root, 'scripts', 'pines', 'pine', 'ArpaBox_BoxEngine_Strategy.pine'), 'utf8');
        const { program, errors } = parseWithErrors(tokenize(source));
        expect(errors).toEqual([]);
        const settings = extractSettings(program);
        const module = { exports: {} };
        new Function('require', 'module', generate(program, settings))(() => runtime, module);
        mocks.load.mockResolvedValue({ ...module.exports, settings, strategyOptions: module.exports.PINE_STRATEGY });
        const startTime = Date.parse('2026-09-14T08:00:00Z');
        vi.setSystemTime(startTime);
        const { runner, session, router, candles, positions, tickNext, drain } = setup(runtime.PineRuntime, 'M1', startTime);
        const history = Array.from({ length: 1601 }, (_, i) => {
            const center = 100 + 2 * Math.sin(i / 17) + 0.5 * Math.sin(i / 3);
            return { time: startTime + (i - 1000) * 60_000, open: center - 0.03,
                high: center + 0.1, low: center - 0.1, close: center + 0.03, volume: 100 };
        });
        candles.splice(0, candles.length, ...history.slice(0, 1000));
        let nextOpen = history[1000].open;
        vi.mocked(router.getSizingContext).mockImplementation(async () => ({ ...sizing(),
            tickSize: 0.001, tickValue: 0.1, pointSize: 0.001, pointValue: 1,
            bid: nextOpen, ask: nextOpen + 0.002, slippageDistance: 0.002 }));
        const open = vi.mocked(router.openOrder).getMockImplementation();
        vi.mocked(router.openOrder).mockImplementation(async (request) => {
            const result = await open(request);
            const position = positions.at(-1);
            position.openPrice = nextOpen + (request.direction === 1 ? 0.002 : 0);
            position.currentPrice = nextOpen;
            return { ...result, fillPrice: position.openPrice };
        });
        await runner.preflight();
        await runner.start();
        for (let i = 1000; i < 1550; i++) {
            nextOpen = history[i + 1].open;
            tickNext(history[i], i - 1000);
            await drain();
            expect(session.lastError?.message).toBeUndefined();
        }
        const entries = vi.mocked(router.openOrder).mock.calls.map(([entry]) => entry);
        expect(entries.length).toBeGreaterThanOrEqual(2);
        expect(entries.every(entry => entry.clientId.startsWith('Long ') && entry.stopLoss > 0 && entry.volume < 0.2)).toBe(true);
        expect(new Set(entries.map(entry => entry.clientId)).size).toBe(entries.length);
        expect(router.modifyStop).toHaveBeenCalled();
        expect(session.status).toBe('running');
        await runner.stop({ flatten: true });
    });
    it.each([1, 3])('caps dynamic pyramiding at both declaration and account limit (%s)', async (limit) => {
        configureStrategy({ default_qty_value: 20, pyramiding: limit, slippage: 1 });
        mocks.pineMain.mockImplementation((rt) => {
            const id = `entry-${rt.barIndex}`;
            rt.strategy.entry(id, 1);
            rt.strategy.exit(`${id}-exit`, id, undefined, undefined, undefined, undefined, undefined, 100);
        });
        const { runner, session, router, tickNext, drain } = setup();
        session.risk.maxOpenPositions = 2;
        await runner.preflight();
        await runner.start();
        for (let i = 0; i < 3; i++) {
            tickNext({}, i);
            await drain();
        }
        expect(router.openOrder).toHaveBeenCalledTimes(Math.min(limit, 2));
        expect(session.status).toBe('running');
        await runner.stop({ flatten: true });
    });
    it.each(['allowed', 'unprotected', 'close-failed', 'daily-loss'])('reconciles owned reversal before opening: %s', async (scenario) => {
        configureStrategy({ default_qty_value: 20, pyramiding: 2, slippage: 1 });
        const { runner, session, router, positions, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        tickNext();
        await drain();
        mocks.pineMain.mockImplementation((rt) => {
            rt.strategy.entry('short', -1);
            if (scenario !== 'unprotected')
                rt.strategy.exit('short-exit', 'short', undefined, undefined, undefined, 90, undefined, 120);
        });
        if (scenario === 'close-failed')
            vi.mocked(router.closePosition).mockRejectedValue(new Error('close was not confirmed'));
        if (scenario === 'daily-loss') {
            vi.mocked(router.getRiskSnapshot).mockImplementation(async () => ({
                equity: 10_000, dailyLossPct: vi.mocked(router.closePosition).mock.calls.length ? 4 : 0, exposureCount: positions.length,
            }));
        }
        tickNext({}, 1);
        await drain();
        expect(router.openOrder).toHaveBeenCalledTimes(scenario === 'allowed' ? 2 : 1);
        expect(router.closePosition).toHaveBeenCalledTimes(scenario === 'unprotected' ? 0 : 1);
        if (scenario === 'allowed') {
            expect(positions.map(p => p.direction)).toEqual([-1]);
            expect(vi.mocked(router.closePosition).mock.invocationCallOrder[0])
                .toBeLessThan(vi.mocked(router.openOrder).mock.invocationCallOrder[1]);
        }
        else
            expect(session.status).toBe(scenario === 'daily-loss' ? 'paused' : 'error');
        await runner.stop({ flatten: false });
    });
    it.each(['stop', 'risk'])('closes a broker fill whose actual protection breaches %s requirements', async (failure) => {
        const { runner, session, router, positions, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        const open = vi.mocked(router.openOrder).getMockImplementation();
        vi.mocked(router.openOrder).mockImplementation(async (request) => {
            const result = await open(request);
            if (failure === 'stop')
                positions[0].stopLoss = 0;
            else
                positions[0].openPrice = 120;
            return result;
        });
        tickNext();
        await drain();
        expect(router.closePosition).toHaveBeenCalledTimes(1);
        expect(session.status).toBe('error');
        expect(positions).toHaveLength(0);
        await runner.stop({ flatten: false });
    });
    it('recognizes an immediately broker-closed accepted entry using actual fill history', async () => {
        const { runner, session, router, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        const open = vi.mocked(router.openOrder).getMockImplementation();
        vi.mocked(router.openOrder).mockImplementation(async (request) => {
            const result = await open(request);
            await router.closePosition({ brokerOrderId: result.brokerOrderId, ...request });
            return result;
        });
        tickNext();
        await drain();
        expect(session.status).toBe('running');
        expect(session.metrics.ordersSent).toBe(1);
        await runner.stop({ flatten: true });
    });
    it.each(['duplicate-close', 'competing-exit', 'active-entry-id'])('rejects ambiguous intents: %s', async (failure) => {
        configureStrategy({ pyramiding: 2, default_qty_value: 20 });
        const { runner, session, router, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        tickNext();
        await drain();
        mocks.pineMain.mockImplementation((rt) => {
            if (failure === 'duplicate-close') {
                rt.strategy.close('long');
                rt.strategy.close('long');
            }
            if (failure === 'competing-exit')
                rt.strategy.exit('other-exit', 'long', undefined, undefined, undefined, undefined, undefined, 100);
            if (failure === 'active-entry-id')
                signal(rt);
        });
        tickNext({}, 1);
        await drain();
        expect(session.status).toBe('error');
        expect(router.openOrder).toHaveBeenCalledTimes(1);
        expect(router.closePosition).not.toHaveBeenCalled();
        await runner.stop({ flatten: false });
    });
    it('does not silently preserve an old stop when new exit protection is ambiguous', async () => {
        const { runner, session, router, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        tickNext();
        await drain();
        mocks.pineMain.mockImplementation((rt) => rt.strategy.exit('protect', 'long', undefined, undefined, undefined, 145, undefined, NaN));
        tickNext({}, 1);
        await drain();
        expect(session.status).toBe('error');
        expect(session.lastError?.message).toContain('explicit finite protective stop');
        expect(router.modifyStop).not.toHaveBeenCalled();
        await runner.stop({ flatten: false });
    });
    it('does not replay a current broker snapshot across missed historical evaluations', async () => {
        const { runner, session, router, candles, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        candles.push({ time: now, open: 100, high: 110, low: 100, close: 110, volume: 500 });
        tickNext({}, 1);
        await drain();
        expect(session.status).toBe('error');
        expect(session.lastError?.message).toContain('Missed strategy evaluations');
        expect(router.openOrder).not.toHaveBeenCalled();
        await runner.stop({ flatten: false });
    });
    it.each([true, false])('distinguishes confirmed rejection from an unknown write outcome (rejected=%s)', async (rejected) => {
        const { runner, router, tickNext, drain, session } = setup();
        await runner.preflight();
        await runner.start();
        vi.mocked(router.openOrder).mockRejectedValueOnce(rejected
            ? new BrokerOrderRejectedError('broker rejected the order') : new Error('write timed out'));
        tickNext();
        await drain();
        const events = vi.mocked(emitAlert).mock.calls.map(([event]) => event.eventDefId);
        expect(events.includes('order.rejected')).toBe(rejected);
        expect(events).toContain('operate.failed');
        expect(events).not.toContain('order.placed');
        expect(session.reconciliationRequired).toBe(true);
        await runner.stop({ flatten: false });
    });
    it('refuses insufficient historical warmup before starting quotes', async () => {
        const { runner, router, quotes, candles } = setup();
        candles.splice(0, 501);
        await runner.preflight();
        await expect(runner.start()).rejects.toThrow('warmup');
        expect(quotes.start).not.toHaveBeenCalled();
        expect(router.openOrder).not.toHaveBeenCalled();
    });
    it('does not interpret strategy.entry stop as a protective stop', async () => {
        mocks.pineMain.mockImplementation((rt) => rt.strategy.entry('x', 1, null, null, 100));
        const { runner, router } = setup();
        await runner.preflight();
        await expect(runner.start()).rejects.toThrow('entry.stop is not a protective SL');
        expect(router.openOrder).not.toHaveBeenCalled();
    });
    it('pauses entries at the account daily loss limit', async () => {
        const { runner, router, session, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        vi.mocked(router.getRiskSnapshot).mockResolvedValue({ equity: 9000, dailyLossPct: 10, exposureCount: 0 });
        tickNext();
        await drain();
        expect(session.status).toBe('paused');
        expect(router.openOrder).not.toHaveBeenCalled();
        await runner.stop({ flatten: false });
    });
    it('continues indicator history while paused without opening entries', async () => {
        const { runner, router, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        runner.pause();
        tickNext();
        await drain();
        expect(mocks.pineMain).toHaveBeenCalledTimes(1001);
        expect(router.openOrder).not.toHaveBeenCalled();
        await runner.stop({ flatten: false });
    });
    it('waits for an in-flight entry before flattening and never writes after stop', async () => {
        const { runner, router, positions, session, tickNext } = setup();
        let release;
        let submitted;
        const entered = new Promise(resolve => { submitted = resolve; });
        const wait = new Promise(resolve => { release = resolve; });
        const original = router.openOrder;
        vi.mocked(router.openOrder).mockImplementationOnce(async (request) => {
            submitted();
            await wait;
            positions.push({ brokerOrderId: '1', positionId: '1', clientId: request.clientId, symbol: 'X', direction: 1,
                volume: request.volume, openPrice: 111, currentPrice: 110, stopLoss: 100, takeProfit: 140, unrealizedPnl: 0,
                openedAt: Date.now() });
            return { brokerOrderId: '1', fillPrice: 111, raw: {} };
        });
        await runner.preflight();
        await runner.start();
        tickNext();
        await entered;
        const stopping = runner.stop({ flatten: true });
        await Promise.resolve();
        expect(router.flatten).not.toHaveBeenCalled();
        release();
        await stopping;
        expect(router.flatten).toHaveBeenCalledTimes(1);
        expect(original).toHaveBeenCalledTimes(1);
        expect(positions).toHaveLength(0);
        expect(session.status).toBe('stopped');
    });
    it('surfaces partial flatten as failure and permits a deliberate retry', async () => {
        const { runner, router, session } = setup();
        await runner.preflight();
        await runner.start();
        vi.mocked(router.flatten).mockResolvedValueOnce({ closed: 0, failed: 1 });
        await expect(runner.stop({ flatten: true })).rejects.toThrow('Flatten incomplete');
        expect(session.status).toBe('error');
        expect(session.reconciliationRequired).toBe(true);
        await runner.stop({ flatten: true });
        expect(session.status).toBe('stopped');
        expect(session.reconciliationRequired).toBe(false);
    });
    it('honors a stronger flatten request arriving during an in-flight soft stop', async () => {
        const { runner, router, quotes } = setup();
        await runner.preflight();
        await runner.start();
        let release;
        vi.mocked(quotes.stop).mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
        const soft = runner.stop({ flatten: false });
        const flatten = runner.stop({ flatten: true });
        release();
        await Promise.all([soft, flatten]);
        expect(router.flatten).toHaveBeenCalledTimes(1);
    });
    it('does not resurrect a session when stop races an asynchronous resume check', async () => {
        const { runner, router, session } = setup();
        await runner.preflight();
        await runner.start();
        runner.pause();
        let release;
        let checking;
        const checkStarted = new Promise(resolve => { checking = resolve; });
        vi.mocked(router.getRiskSnapshot).mockImplementationOnce(() => {
            checking();
            return new Promise(resolve => { release = resolve; });
        });
        const resuming = runner.resume();
        await checkStarted;
        await runner.stop({ flatten: false });
        release({ equity: 10000, dailyLossPct: 0, exposureCount: 0 });
        await expect(resuming).rejects.toThrow('interrupted');
        expect(session.status).toBe('stopped');
    });
    it('keeps prior PnL and fails closed when broker history becomes unavailable', async () => {
        const { runner, router, session, tickNext, drain } = setup();
        await runner.preflight();
        await runner.start();
        session.metrics.realizedPnl = -120;
        vi.mocked(router.getRealizedPnl).mockRejectedValue(new Error('history offline'));
        tickNext();
        await drain();
        expect(session.metrics.realizedPnl).toBe(-120);
        expect(session.status).toBe('error');
        expect(router.openOrder).not.toHaveBeenCalled();
        await runner.stop({ flatten: false });
    });
});
