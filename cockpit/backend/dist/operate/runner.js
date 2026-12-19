/**
 * LiveSessionRunner — drives one OperateSession end-to-end.
 *
 * Responsibilities:
 *   1. Start the QuoteSource and pipe ticks to per-symbol candle aggregators.
 *   2. On every closed candle, feed it to the strategy runtime, then
 *      intercept any `strategy.entry` / `strategy.exit` / `strategy.close`
 *      calls and route them to the OrderRouter.
 *   3. Maintain capability heartbeat: pause the session if the broker loses
 *      trade-allowed; auto-resume requires manual UI action.
 *   4. Update `session.metrics` from broker positions every heartbeat.
 *   5. Honour `flatten` on stop.
 *
 * The runner does not own session persistence — it mutates the
 * `OperateSessionSummary` reference handed in by the manager, and a
 * `persist` callback is invoked after every status / metric change so the
 * route handlers see a fresh view on the next GET.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getSettings } from '../config.js';
import { LiveCandleAggregator } from './aggregator.js';
import { EventsWriter } from './events-writer.js';
import { loadStrategyModule, preflightStopLoss } from './strategy-loader.js';
let cachedRuntimeCtor = null;
async function getPineRuntimeCtor() {
    if (cachedRuntimeCtor)
        return cachedRuntimeCtor;
    const root = getSettings().workspaceRoot;
    // pine-runtime.ts is compiled to .js at the repo root by the workspace
    // build pipeline; in dev we import the .ts via tsx loader. Resolve to .js
    // first, fall back to .ts.
    const candidates = ['pine-runtime.js', 'pine-runtime.ts'];
    for (const name of candidates) {
        const abs = resolve(root, name);
        try {
            const mod = (await import(/* @vite-ignore */ pathToFileURL(abs).href));
            if (mod.PineRuntime) {
                cachedRuntimeCtor = mod.PineRuntime;
                return cachedRuntimeCtor;
            }
        }
        catch {
            // try next candidate
        }
    }
    throw new Error('Could not load PineRuntime from repo root. Expected pine-runtime.js or pine-runtime.ts.');
}
const HEARTBEAT_MS = 60_000;
/** Magic number shared with the MT5 EA. Defined in copilot-instructions.md. */
const ARPABOX_MAGIC = 202604;
export class LiveSessionRunner {
    deps;
    aggregator;
    events;
    perSymbol = new Map();
    strategy = null;
    heartbeatTimer = null;
    offTick = null;
    offCandle = null;
    stopping = false;
    firstTickReceived = false;
    constructor(deps) {
        this.deps = deps;
        this.aggregator = new LiveCandleAggregator(deps.timeframe);
        this.events = new EventsWriter(deps.platform, deps.environment, deps.session.accountId, deps.session.id);
    }
    // ─── Public API ───────────────────────────────────────────────────
    /** Resolve and validate the strategy + broker capabilities. Throws on failure. */
    async preflight() {
        this.strategy = await loadStrategyModule(this.deps.session.strategyFile);
        const sl = preflightStopLoss(this.strategy.pinePath);
        if (!sl.ok)
            throw new Error(sl.reason);
        const caps = await this.deps.router.getCapabilities();
        if (!caps.bridgeReady) {
            throw new Error(`Broker connection not ready: ${caps.reason ?? 'unknown'}`);
        }
        if (!caps.tradeAllowed) {
            throw new Error(`Account is not allowed to trade: ${caps.reason ?? 'unknown'}`);
        }
    }
    async start() {
        if (!this.strategy)
            throw new Error('preflight() must succeed before start()');
        this.events.write({
            category: 'lifecycle',
            ts: new Date().toISOString(),
            phase: 'starting',
        });
        // Build a runtime per instrument (each one tracks its own series).
        const PineRuntimeCtor = await getPineRuntimeCtor();
        for (const symbol of this.deps.session.instruments) {
            const settings = this.strategy.settings;
            const rt = new PineRuntimeCtor(settings, { strategyMode: true });
            this.wrapStrategy(rt, symbol);
            this.perSymbol.set(symbol, {
                runtime: rt,
                knownStops: new Map(),
                openedClientIds: new Map(),
                sizing: null,
            });
        }
        this.offCandle = this.aggregator.onCandle((symbol, candle) => {
            this.onClosedCandle(symbol, candle);
        });
        this.offTick = this.deps.quotes.onTick((symbol, tick) => {
            if (!this.firstTickReceived) {
                this.firstTickReceived = true;
                this.deps.session.status = 'running';
                this.deps.persist();
                this.events.write({
                    category: 'lifecycle',
                    ts: new Date().toISOString(),
                    phase: 'running',
                });
            }
            this.deps.session.lastTickAt = Date.now();
            this.aggregator.ingest(symbol, tick);
        });
        await this.deps.quotes.start(this.deps.session.instruments);
        // Best-effort first sizing snapshot so the very first signal is risk-sized.
        await this.refreshSizingContexts().catch(() => undefined);
        this.heartbeatTimer = setInterval(() => {
            this.heartbeat().catch((err) => {
                console.error('[runner] heartbeat threw:', err);
            });
        }, HEARTBEAT_MS);
    }
    async stop(opts) {
        if (this.stopping)
            return;
        this.stopping = true;
        this.events.write({
            category: 'lifecycle',
            ts: new Date().toISOString(),
            phase: 'stopping',
            reason: opts.flatten ? 'flatten' : 'soft',
        });
        if (this.heartbeatTimer)
            clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
        if (this.offTick)
            this.offTick();
        if (this.offCandle)
            this.offCandle();
        this.offTick = null;
        this.offCandle = null;
        this.aggregator.flush();
        if (opts.flatten) {
            try {
                const result = await this.deps.router.flatten();
                this.events.write({
                    category: 'order',
                    ts: new Date().toISOString(),
                    instrument: this.deps.session.instruments.join(','),
                    action: 'flatten',
                    details: { ...result },
                });
                if (result.failed > 0) {
                    this.deps.session.lastError = {
                        code: 'flatten-partial',
                        message: `Flatten closed ${result.closed} positions but ${result.failed} failed.`,
                        at: new Date().toISOString(),
                    };
                }
            }
            catch (err) {
                const message = err.message;
                this.deps.session.lastError = {
                    code: 'flatten-failed',
                    message,
                    at: new Date().toISOString(),
                };
                this.events.write({
                    category: 'error',
                    ts: new Date().toISOString(),
                    module: 'runner',
                    code: 'flatten-failed',
                    message,
                });
            }
        }
        await this.deps.quotes.stop();
        this.events.write({
            category: 'lifecycle',
            ts: new Date().toISOString(),
            phase: 'stopped',
        });
        await this.events.close();
        this.deps.persist();
    }
    pause() {
        if (this.deps.session.status !== 'running')
            return;
        this.deps.session.status = 'paused';
        this.deps.persist();
        this.events.write({
            category: 'lifecycle',
            ts: new Date().toISOString(),
            phase: 'paused',
        });
    }
    resume() {
        if (this.deps.session.status !== 'paused')
            return;
        this.deps.session.status = 'running';
        this.deps.persist();
        this.events.write({
            category: 'lifecycle',
            ts: new Date().toISOString(),
            phase: 'resumed',
        });
    }
    // ─── Internals ────────────────────────────────────────────────────
    /**
     * Wrap `rt.strategy.entry` / `exit` / `close` so calls flow to both the
     * in-memory simulator (for shadow PnL / equity) and the real broker via
     * the OrderRouter. The runtime tracks `live=true` so equity stays
     * meaningful for diagnostics.
     */
    wrapStrategy(rt, symbol) {
        const router = this.deps.router;
        const session = this.deps.session;
        const events = this.events;
        const persist = this.deps.persist;
        const perSymbolRef = () => {
            const entry = this.perSymbol.get(symbol);
            if (!entry)
                throw new Error(`No per-symbol state for ${symbol}`);
            return entry;
        };
        const origEntry = rt.strategy.entry.bind(rt.strategy);
        const origExit = rt.strategy.exit.bind(rt.strategy);
        const origClose = rt.strategy.close.bind(rt.strategy);
        rt.strategy.entry = ((id, direction, qty, limit, stop, ...rest) => {
            origEntry(id, direction, qty, limit, stop, ...rest);
            // Real-money guardrail: refuse to forward an entry that lacks SL even
            // if the source pre-flight passed (defensive).
            if (stop == null || !Number.isFinite(stop) || stop <= 0) {
                events.write({
                    category: 'error',
                    ts: new Date().toISOString(),
                    module: 'runner',
                    code: 'entry-without-sl',
                    message: `Refused entry ${id} on ${symbol}: missing or invalid stop-loss.`,
                });
                return;
            }
            if (session.status !== 'running')
                return;
            const dir = direction >= 0 ? 1 : -1;
            const entryPrice = limit ?? rt.close.get(0) ?? 0;
            const sizing = perSymbolRef().sizing;
            const volume = computeVolume({
                userQty: qty ?? null,
                riskPct: session.risk.maxRiskPctPerTrade,
                entryPrice,
                stopPrice: stop,
                sizing,
            });
            const tpRaw = perSymbolRef().knownStops.get(`tp:${id}`);
            events.write({
                category: 'signal',
                ts: new Date().toISOString(),
                instrument: symbol,
                signalType: 'strategy.entry',
                direction: dir === 1 ? 'long' : 'short',
                entryPrice,
                slPrice: stop,
                tpPrice: tpRaw ?? null,
                lot: volume,
            });
            session.metrics.signalsTaken += 1;
            void router
                .openOrder({
                clientId: id,
                symbol,
                direction: dir,
                volume,
                limitPrice: limit ?? null,
                stopLoss: stop,
                takeProfit: tpRaw ?? null,
                comment: `arpabox:${id}`,
            })
                .then((result) => {
                session.metrics.ordersSent += 1;
                perSymbolRef().openedClientIds.set(id, result.brokerOrderId);
                events.write({
                    category: 'order',
                    ts: new Date().toISOString(),
                    instrument: symbol,
                    action: 'open',
                    brokerOrderId: result.brokerOrderId,
                    price: result.fillPrice ?? undefined,
                    lot: volume,
                    details: result.raw,
                });
                persist();
            })
                .catch((err) => {
                session.lastError = {
                    code: 'order-open-failed',
                    message: err.message,
                    at: new Date().toISOString(),
                };
                events.write({
                    category: 'error',
                    ts: new Date().toISOString(),
                    module: 'runner',
                    code: 'order-open-failed',
                    message: err.message,
                    details: { id, symbol },
                });
                persist();
            });
        });
        rt.strategy.exit = ((idArg, fromEntry, ...rest) => {
            origExit(idArg, fromEntry, ...rest);
            // Pine `exit(id, from_entry, qty, qty_percent, profit, limit, _, stop, ...)`
            const limit = rest[3];
            const stop = rest[5];
            const target = fromEntry ?? '';
            if (stop != null && Number.isFinite(stop)) {
                perSymbolRef().knownStops.set(target, stop);
                const broker = perSymbolRef().openedClientIds.get(target);
                if (broker) {
                    void router.modifyStop(broker, symbol, stop).then(() => {
                        events.write({
                            category: 'position',
                            ts: new Date().toISOString(),
                            instrument: symbol,
                            brokerOrderId: broker,
                            action: 'sl-modified',
                        });
                    }, (err) => {
                        events.write({
                            category: 'error',
                            ts: new Date().toISOString(),
                            module: 'runner',
                            code: 'modify-stop-failed',
                            message: err.message,
                            details: { brokerOrderId: broker },
                        });
                    });
                }
            }
            if (limit != null && Number.isFinite(limit)) {
                perSymbolRef().knownStops.set(`tp:${target}`, limit);
            }
        });
        rt.strategy.close = ((id, ...rest) => {
            origClose(id, ...rest);
            const broker = perSymbolRef().openedClientIds.get(id);
            if (!broker)
                return;
            void router
                .closePosition({
                brokerOrderId: broker,
                symbol,
                direction: 1,
                volume: 0,
            })
                .then((result) => {
                events.write({
                    category: 'position',
                    ts: new Date().toISOString(),
                    instrument: symbol,
                    brokerOrderId: broker,
                    action: 'closed',
                    exitPrice: result.fillPrice ?? undefined,
                });
                perSymbolRef().openedClientIds.delete(id);
            }, (err) => {
                events.write({
                    category: 'error',
                    ts: new Date().toISOString(),
                    module: 'runner',
                    code: 'close-failed',
                    message: err.message,
                    details: { brokerOrderId: broker },
                });
            });
        });
    }
    onClosedCandle(symbol, candle) {
        if (this.deps.session.status !== 'running')
            return;
        const ps = this.perSymbol.get(symbol);
        if (!ps || !this.strategy)
            return;
        try {
            ps.runtime.feedCandle(candle);
            ps.runtime.strategy.processBar(ps.runtime.barIndex, candle.time, candle.open, candle.high, candle.low, candle.close);
            this.strategy.pineMain(ps.runtime);
        }
        catch (err) {
            const message = err.message;
            this.deps.session.lastError = {
                code: 'strategy-eval-failed',
                message,
                at: new Date().toISOString(),
            };
            this.events.write({
                category: 'error',
                ts: new Date().toISOString(),
                module: 'runner',
                code: 'strategy-eval-failed',
                message,
                details: { symbol },
            });
            this.deps.persist();
        }
    }
    async heartbeat() {
        if (this.stopping)
            return;
        // Capability re-check — auto-pause on loss.
        const caps = await this.deps.router.getCapabilities().catch((err) => {
            return { tradeAllowed: false, bridgeReady: false, reason: err.message };
        });
        if (!caps.tradeAllowed || !caps.bridgeReady) {
            if (this.deps.session.status === 'running') {
                this.deps.session.status = 'paused';
                this.deps.session.lastError = {
                    code: 'capability-lost',
                    message: caps.reason ?? 'Broker capabilities lost',
                    at: new Date().toISOString(),
                };
                this.events.write({
                    category: 'lifecycle',
                    ts: new Date().toISOString(),
                    phase: 'paused',
                    reason: 'capability-lost',
                });
                this.deps.persist();
            }
            return;
        }
        // Refresh real metrics from the broker.
        try {
            const positions = await this.deps.router.getPositions();
            let unrealized = 0;
            for (const p of positions)
                unrealized += p.unrealizedPnl;
            this.deps.session.metrics.unrealizedPnl = unrealized;
            // Realized PnL: sum of closed deals today scoped to this session's
            // magic. Errors are swallowed by the adapter (returns 0) so the
            // heartbeat does not fail the whole tick.
            try {
                this.deps.session.metrics.realizedPnl =
                    await this.deps.router.getRealizedPnlToday();
            }
            catch (err) {
                console.warn('[runner] getRealizedPnlToday failed:', err.message);
            }
            this.events.write({
                category: 'state',
                ts: new Date().toISOString(),
                status: this.deps.session.status,
                realizedPnl: this.deps.session.metrics.realizedPnl,
                unrealizedPnl: unrealized,
                openPositions: positions.length,
                ordersSent: this.deps.session.metrics.ordersSent,
                signalsTaken: this.deps.session.metrics.signalsTaken,
            });
            this.deps.persist();
        }
        catch (err) {
            console.warn('[runner] getPositions failed:', err.message);
        }
        // Refresh per-symbol sizing inputs (equity + symbol info). Failures
        // leave the cache stale; computeVolume falls back to broker minimum.
        await this.refreshSizingContexts().catch((err) => {
            console.warn('[runner] refreshSizingContexts failed:', err.message);
        });
    }
    async refreshSizingContexts() {
        for (const symbol of this.deps.session.instruments) {
            try {
                const ctx = await this.deps.router.getSizingContext(symbol);
                const ps = this.perSymbol.get(symbol);
                if (ps)
                    ps.sizing = ctx;
            }
            catch (err) {
                console.warn(`[runner] getSizingContext(${symbol}) failed:`, err.message);
            }
        }
    }
    static get magic() {
        return ARPABOX_MAGIC;
    }
}
function snapToStep(value, step) {
    if (step <= 0)
        return value;
    return Math.floor(value / step) * step;
}
function computeVolume(args) {
    const { userQty, riskPct, entryPrice, stopPrice, sizing } = args;
    const fallbackMin = sizing?.volumeMin ?? 0.01;
    // Mode 1: explicit strategy override.
    if (userQty != null && Number.isFinite(userQty) && userQty > 0) {
        const step = sizing?.volumeStep ?? 0.01;
        const clamped = snapToStep(userQty, step);
        return Math.max(clamped || fallbackMin, fallbackMin);
    }
    // Mode 2: risk-based sizing requires a valid context + stop distance.
    if (!sizing ||
        !Number.isFinite(entryPrice) ||
        !Number.isFinite(stopPrice) ||
        sizing.equity <= 0 ||
        sizing.tickSize <= 0 ||
        sizing.tickValue <= 0) {
        return fallbackMin;
    }
    const slDistance = Math.abs(entryPrice - stopPrice);
    if (slDistance <= 0)
        return fallbackMin;
    // FX: convert lossPerLot from profitCurrency to accountCurrency. If the
    // adapter could not resolve a rate for a non-matching pair, refuse to
    // size and fall back to the minimum lot.
    const fx = sizing.fxRateProfitToAccount;
    if (fx == null || !Number.isFinite(fx) || fx <= 0) {
        return fallbackMin;
    }
    const riskCash = sizing.equity * (riskPct / 100);
    const lossPerLot = (slDistance / sizing.tickSize) * sizing.tickValue * fx;
    if (lossPerLot <= 0)
        return fallbackMin;
    const raw = riskCash / lossPerLot;
    const snapped = snapToStep(raw, sizing.volumeStep);
    const clamped = Math.min(Math.max(snapped, sizing.volumeMin), sizing.volumeMax);
    return clamped > 0 ? clamped : fallbackMin;
}
