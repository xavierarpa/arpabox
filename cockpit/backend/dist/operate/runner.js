/** Serialized, broker-reconciled Operate execution. No simulated fills are forwarded. */
import { pathToFileURL } from 'node:url';
import { BrokerOrderRejectedError, TIMEFRAME_MS } from './types.js';
import { LiveCandleAggregator } from './aggregator.js';
import { EventsWriter } from './events-writer.js';
import { emitOperateAlert } from './alerts.js';
import { loadStrategyModule } from './strategy-loader.js';
async function getPineRuntimeCtor(runtimePath) {
    const mod = await import(/* @vite-ignore */ pathToFileURL(runtimePath).href);
    if (typeof mod.PineRuntime !== 'function')
        throw new Error('Invalid PineRuntime module');
    return mod.PineRuntime;
}
const WARMUP_BARS = 1000;
const MIN_WARMUP_BARS = WARMUP_BARS;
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
    queue = Promise.resolve();
    stopPromise = null;
    flattened = false;
    stopping = false;
    ready = false;
    constructor(deps) {
        this.deps = deps;
        this.aggregator = new LiveCandleAggregator(deps.timeframe);
        this.events = new EventsWriter(deps.platform, deps.environment, deps.session.accountId, deps.session.id);
    }
    async preflight() {
        validateRisk(this.deps.session.risk);
        this.strategy = await loadStrategyModule(this.deps.session.strategyFile);
        this.deps.session.strategyHash = this.strategy.sourceHash;
        this.deps.session.strategyCodeHash = this.strategy.codeHash;
        this.deps.session.strategyRuntimePath = this.strategy.runtimePath;
        await this.assertCapabilities();
        if ((await this.deps.router.getPositions()).length) {
            throw new Error('Session already has broker exposure; flatten/reconcile it before starting');
        }
        await this.deps.router.getRiskSnapshot();
        await this.deps.router.getRealizedPnl();
        await this.deps.router.getClosedTrades();
    }
    async start() {
        if (!this.strategy)
            throw new Error('preflight() must succeed before start()');
        this.lifecycle('starting');
        const Runtime = this.deps.runtimeCtor ?? await getPineRuntimeCtor(this.strategy.runtimePath);
        for (const symbol of this.deps.session.instruments) {
            if (this.isStopping())
                return;
            const sizing = await this.deps.router.getSizingContext(symbol);
            if (!sizing)
                throw new Error(`Risk sizing unavailable for ${symbol}`);
            if (!sizing.accountCurrency)
                throw new Error('Broker account currency is unavailable');
            if (this.deps.session.accountCurrency && this.deps.session.accountCurrency !== sizing.accountCurrency) {
                throw new Error('Broker account currency changed during session initialization');
            }
            this.deps.session.accountCurrency = sizing.accountCurrency;
            const ps = { runtime: new Runtime(this.strategy.settings, {
                    strategyMode: false,
                    minTick: sizing.tickSize,
                    initialCapital: sizing.equity,
                    pointValue: sizing.pointValue,
                    timezone: 'UTC',
                    timeframe: this.deps.timeframe === 'D1' ? '1D' : String(TIMEFRAME_MS[this.deps.timeframe] / 60_000),
                }),
                lastBarTime: -1, positions: [], entries: [], exits: new Map(), closes: new Map(),
                exitIds: new Map(), closedTrades: [], barTimes: [], sizing, equity: sizing.equity };
            this.perSymbol.set(symbol, ps);
            this.wrapStrategy(ps);
            const candles = await this.deps.quotes.getCandles(symbol, this.deps.timeframe, WARMUP_BARS);
            if (candles.length < MIN_WARMUP_BARS) {
                throw new Error(`${symbol} needs at least ${MIN_WARMUP_BARS} closed warmup candles; got ${candles.length}`);
            }
            ps.runtime.lastBarIndex = candles.length - 1;
            for (const candle of candles)
                this.evaluate(ps, candle);
            this.clearIntents(ps);
        }
        if (this.isStopping())
            return;
        // Aggregated snapshots only detect boundaries. Never trade on their sampled OHLC/volume.
        this.offCandle = this.aggregator.onCandle(symbol => {
            if (this.ready && !this.stopping)
                this.enqueue(() => this.processClosedBars(symbol));
        });
        this.offTick = this.deps.quotes.onTick((symbol, tick) => {
            if (this.stopping || !this.perSymbol.has(symbol))
                return;
            this.deps.session.lastTickAt = this.deps.quotes.getLastTickAt();
            this.aggregator.ingest(symbol, tick);
        });
        await this.deps.quotes.start(this.deps.session.instruments);
        if (this.stopping || this.deps.session.status === 'stopping')
            return;
        if (!this.deps.quotes.isHealthy())
            throw new Error('Fresh quotes are required for every symbol');
        this.ready = true;
        if (this.deps.session.status === 'starting') {
            this.deps.session.status = 'running';
            this.lifecycle('running');
        }
        this.deps.persist();
        this.heartbeatTimer = setInterval(() => {
            if (!this.stopping)
                this.enqueue(() => this.heartbeat());
        }, 10_000);
    }
    async stop(opts) {
        if (this.stopPromise) {
            await this.stopPromise;
            if (opts.flatten && !this.flattened)
                return this.stop(opts);
            return;
        }
        this.stopping = true;
        this.ready = false;
        if (this.heartbeatTimer)
            clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
        this.offTick?.();
        this.offCandle?.();
        this.offTick = this.offCandle = null;
        this.aggregator.flush();
        this.stopPromise = (async () => {
            // Drain any submitted write before flattening; no entry may land after flatten.
            await this.deps.quotes.stop();
            await this.queue.catch(() => undefined); // Failure is already recorded; cleanup must still run.
            if (opts.flatten) {
                const result = await this.deps.router.flatten();
                this.events.write({ category: 'order', ts: new Date().toISOString(),
                    instrument: this.deps.session.instruments.join(','), action: 'flatten', details: result });
                if (result.closed > 0)
                    emitOperateAlert(this.deps.session, 'position.closed', 'Operate positions closed', `Flatten verified ${result.closed} closed position(s).`, { closed: result.closed });
                if (result.failed)
                    throw new Error(`Flatten incomplete: ${result.closed} closed, ${result.failed} failed or remain`);
                await this.refreshMetrics();
                this.flattened = true;
                this.deps.session.reconciliationRequired = false;
            }
            else if ((await this.deps.router.getPositions()).length > 0) {
                this.deps.session.reconciliationRequired = true;
            }
            this.deps.session.status = 'stopped';
            this.deps.session.stoppedAt = new Date().toISOString();
            this.lifecycle('stopped', opts.flatten ? 'flattened' : 'Broker-held stops remain; trailing is no longer managed');
            await this.events.close();
            this.deps.persist();
        })().catch(err => {
            this.fail('stop-failed', err);
            throw err;
        }).finally(() => { this.stopPromise = null; });
        return this.stopPromise;
    }
    pause() {
        if (this.stopping || !['starting', 'running'].includes(this.deps.session.status)) {
            throw new Error('Session cannot be paused in its current state');
        }
        this.deps.session.status = 'paused';
        this.lifecycle('paused');
        this.deps.persist();
    }
    async resume() {
        if (this.stopping || !this.ready || this.deps.session.status !== 'paused') {
            throw new Error('Session is not ready to resume');
        }
        await this.queue;
        await this.assertCapabilities();
        if (!this.deps.quotes.isHealthy())
            throw new Error('Cannot resume with stale quotes');
        const risk = await this.deps.router.getRiskSnapshot();
        if (risk.dailyLossPct >= this.deps.session.risk.maxDailyLossPct)
            throw new Error('Daily loss limit remains breached');
        await this.refreshMetrics();
        if (this.stopping || this.deps.session.status !== 'paused')
            throw new Error('Resume was interrupted by another lifecycle action');
        this.deps.session.status = 'running';
        this.deps.session.lastError = undefined;
        this.lifecycle('resumed');
        this.deps.persist();
    }
    lifecycle(phase, reason) {
        this.events.write({ category: 'lifecycle', ts: new Date().toISOString(), phase, reason,
            strategyHash: this.deps.session.strategyHash, strategyCodeHash: this.deps.session.strategyCodeHash,
            strategyRuntimePath: this.deps.session.strategyRuntimePath });
        if (phase !== 'starting') {
            const event = phase === 'running' ? 'started' : phase;
            emitOperateAlert(this.deps.session, `operate.${event}`, `Operate session ${event}`, reason ?? `Session ${this.deps.session.id} is ${phase}.`);
        }
    }
    isStopping() {
        return this.stopping || this.deps.session.status === 'stopping';
    }
    fail(code, err) {
        this.deps.session.status = 'error';
        this.deps.session.reconciliationRequired = true;
        this.deps.session.lastError = { code, message: err instanceof Error ? err.message : String(err), at: new Date().toISOString() };
        emitOperateAlert(this.deps.session, 'operate.failed', 'Operate session failed', this.deps.session.lastError.message, { code, reconciliationRequired: true });
        try {
            this.events.write({ category: 'error', ts: new Date().toISOString(), module: 'runner', code,
                message: this.deps.session.lastError.message });
        }
        finally {
            this.deps.persist();
        }
    }
    enqueue(work) {
        this.queue = this.queue.then(async () => {
            if (!this.stopping && this.deps.session.status !== 'error')
                await work();
        }).catch(err => { this.fail('reconciliation-required', err); });
    }
    async assertCapabilities() {
        const caps = await this.deps.router.getCapabilities();
        if (!caps.bridgeReady || !caps.tradeAllowed)
            throw new Error(caps.reason ?? 'Broker capabilities unavailable');
        if (caps.environment && caps.environment !== this.deps.environment) {
            throw new Error(`Broker account is ${caps.environment}, but the selected account is configured as ${this.deps.environment}`);
        }
    }
    clearIntents(ps) {
        ps.entries = [];
        ps.exits.clear();
        ps.closes.clear();
    }
    wrapStrategy(ps) {
        const strategy = ps.runtime.strategy;
        const supplied = (value) => value != null && !(typeof value === 'number' && Number.isNaN(value));
        strategy.entry = (id, direction, qty, limit, stop, ...rest) => {
            if (supplied(limit) || supplied(stop))
                throw new Error('Pending/stop entries are unsupported; entry.stop is not a protective SL');
            if (supplied(qty) && (!Number.isFinite(qty) || qty <= 0))
                throw new Error('Invalid Pine unit quantity');
            if (rest.some((value, index) => supplied(value) && index !== 2))
                throw new Error('Conditional/OCA entries are unsupported');
            if (direction !== 1 && direction !== -1)
                throw new Error(`Invalid entry direction for ${id}`);
            if (!id || ps.entries.some(entry => entry.id === id))
                throw new Error('Duplicate or empty entry id within a bar');
            ps.entries.push({ id, direction, qty: supplied(qty) ? qty : null });
        };
        strategy.exit = (id, fromEntry, qty, qtyPercent, profit, limit, loss, stop, ...rest) => {
            if (supplied(qty) || (supplied(qtyPercent) && qtyPercent !== 100) || supplied(profit) || supplied(loss) ||
                rest.some((value, index) => supplied(value) && index !== 4))
                throw new Error('Partial, tick-relative, trailing and conditional exits are unsupported');
            if (!id || !fromEntry)
                throw new Error('Global or unidentified strategy exits are unsupported');
            const previousId = ps.exits.get(fromEntry)?.id ?? ps.exitIds.get(fromEntry);
            if (previousId && previousId !== id)
                throw new Error('Competing exit IDs for one entry require unsupported reservation semantics');
            ps.exits.set(fromEntry, { id, stop: supplied(stop) ? stop : null, takeProfit: supplied(limit) ? limit : undefined });
        };
        strategy.close = (id, ...rest) => {
            if (rest.some((value, index) => supplied(value) && index > 2))
                throw new Error('Conditional/immediate strategy.close is unsupported');
            if (!id || ps.closes.has(id))
                throw new Error('Duplicate or unidentified same-bar close intents cannot be reconciled safely');
            const qty = supplied(rest[1]) ? Number(rest[1]) : null;
            const percent = supplied(rest[2]) ? Number(rest[2]) : 100;
            if ((qty != null && (!Number.isFinite(qty) || qty <= 0)) ||
                !Number.isFinite(percent) || percent <= 0 || percent > 100)
                throw new Error('Invalid partial close quantity');
            ps.closes.set(id, { qty, percent });
        };
        const positions = () => ps.positions;
        const positionSize = () => positions().reduce((sum, p) => sum + p.direction * p.volume * ps.sizing.unitsPerLot, 0);
        // All quantities exposed to Pine are contract units, never MT5 lots.
        Object.defineProperties(strategy, {
            positionSize: { configurable: true, get: positionSize },
            position_size: { configurable: true, get: positionSize },
            position_avg_price: { configurable: true, get: () => {
                    const volume = positions().reduce((sum, p) => sum + p.volume, 0);
                    return volume ? positions().reduce((sum, p) => sum + p.volume * p.openPrice, 0) / volume : NaN;
                } },
            equity: { configurable: true, get: () => ps.equity },
            netprofit: { configurable: true, get: () => this.deps.session.metrics.realizedPnl },
            opentrades: { configurable: true, get: () => {
                    const rows = positions().map(p => ({ id: p.clientId, price: p.openPrice,
                        size: p.direction * p.volume * ps.sizing.unitsPerLot, bar: this.fillBarIndex(ps, p.openedAt) }));
                    return { valueOf: () => rows.length, entry_id: (i) => rows[i]?.id ?? '',
                        entry_price: (i) => rows[i]?.price ?? NaN,
                        size: (i) => rows[i]?.size ?? NaN, entry_bar_index: (i) => rows[i]?.bar ?? NaN };
                } },
            closedtrades: { configurable: true, get: () => {
                    const rows = ps.closedTrades.map(t => ({ ...t, size: t.direction * t.volume * ps.sizing.unitsPerLot,
                        entryBar: this.fillBarIndex(ps, t.openedAt), exitBar: this.fillBarIndex(ps, t.closedAt) }));
                    return { valueOf: () => rows.length, entry_id: (i) => rows[i]?.clientId ?? '',
                        entry_price: (i) => rows[i]?.entryPrice ?? NaN, exit_price: (i) => rows[i]?.exitPrice ?? NaN,
                        entry_bar_index: (i) => rows[i]?.entryBar ?? NaN, exit_bar_index: (i) => rows[i]?.exitBar ?? NaN,
                        size: (i) => rows[i]?.size ?? NaN, profit: (i) => rows[i]?.pnl ?? NaN };
                } },
        });
    }
    fillBarIndex(ps, time) {
        if (!Number.isFinite(time) || time <= 0)
            throw new Error('Broker fill timestamp is unavailable');
        const bucket = Math.floor(time / TIMEFRAME_MS[this.deps.timeframe]) * TIMEFRAME_MS[this.deps.timeframe];
        if (bucket > ps.barTimes[ps.barTimes.length - 1])
            return ps.barTimes.length;
        let low = 0;
        let high = ps.barTimes.length - 1;
        while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            if (ps.barTimes[mid] <= bucket)
                low = mid + 1;
            else
                high = mid - 1;
        }
        if (high < 0)
            throw new Error('Broker fill precedes available strategy history');
        return high;
    }
    evaluate(ps, candle) {
        if (candle.time <= ps.lastBarTime)
            throw new Error('Duplicate or unordered closed candle');
        this.clearIntents(ps);
        ps.barTimes.push(candle.time);
        ps.runtime.feedCandle(candle);
        this.strategy.pineMain(ps.runtime);
        ps.lastBarTime = candle.time;
    }
    async processClosedBars(symbol) {
        const ps = this.perSymbol.get(symbol);
        const candles = await this.deps.quotes.getCandles(symbol, this.deps.timeframe, WARMUP_BARS);
        if (!candles.length)
            throw new Error(`Closed candles unavailable for ${symbol}`);
        if (ps.lastBarTime < candles[0].time)
            throw new Error(`Historical gap exceeds available recovery window for ${symbol}`);
        const fresh = candles.filter(c => c.time > ps.lastBarTime);
        if (!fresh.length)
            return;
        if (fresh.length > 1)
            throw new Error('Missed strategy evaluations require reconciliation; current broker state cannot be replayed into historical bars');
        await this.assertCapabilities();
        await this.refreshMetrics();
        ps.runtime.lastBarIndex = ps.runtime.barIndex + fresh.length;
        this.evaluate(ps, fresh[0]);
        if (Date.now() - fresh[0].time > 2 * TIMEFRAME_MS[this.deps.timeframe]) {
            throw new Error(`Latest closed candle for ${symbol} is stale`);
        }
        if (this.stopping || this.deps.session.status === 'error')
            return;
        await this.executeIntents(symbol, ps);
    }
    async executeIntents(symbol, ps) {
        for (const p of ps.positions) {
            if (!p.clientId)
                throw new Error(`Cannot reconcile Pine entry id for broker position ${p.brokerOrderId}`);
            const close = ps.closes.get(p.clientId);
            if (close) {
                const rawVolume = close.qty == null ? p.volume * close.percent / 100 : Math.min(p.volume, close.qty / ps.sizing.unitsPerLot);
                const volume = closeVolume(rawVolume, p.volume, ps.sizing);
                await this.closeOwnedPosition(p, volume);
                if (volume === p.volume)
                    continue;
            }
            const exit = ps.exits.get(p.clientId);
            if (exit) {
                if (exit.stop == null || !Number.isFinite(exit.stop) || exit.stop <= 0) {
                    throw new Error('Existing exits must retain an explicit finite protective stop');
                }
                await this.deps.router.modifyStop(p.brokerOrderId, symbol, exit.stop, exit.takeProfit, this.deps.session.risk.maxRiskPctPerTrade);
                ps.exitIds.set(p.clientId, exit.id);
                if (exit.stop != null && exit.stop !== p.stopLoss) {
                    this.events.write({ category: 'position', ts: new Date().toISOString(), instrument: symbol,
                        brokerOrderId: p.brokerOrderId, action: 'sl-modified', stopLoss: exit.stop });
                    emitOperateAlert(this.deps.session, 'position.trailing_moved', 'Operate protective stop updated', `Updated the protective stop on ${symbol} to ${exit.stop}.`, { brokerOrderId: p.brokerOrderId, symbol, previousStop: p.stopLoss, stopLoss: exit.stop });
                }
                if (exit.takeProfit !== undefined && exit.takeProfit !== p.takeProfit) {
                    this.events.write({ category: 'position', ts: new Date().toISOString(), instrument: symbol,
                        brokerOrderId: p.brokerOrderId, action: 'tp-modified', takeProfit: exit.takeProfit });
                }
            }
        }
        for (const entry of ps.entries) {
            if (this.stopping || this.deps.session.status !== 'running')
                return;
            // Entry eligibility is fixed to the project's UTC trading windows; exits remain available.
            if (!isTradingWindow(Date.now()))
                continue;
            if (!this.deps.quotes.isHealthy())
                throw new Error('Cannot enter with stale quotes');
            await this.assertCapabilities();
            let risk = await this.deps.router.getRiskSnapshot();
            if (risk.dailyLossPct >= this.deps.session.risk.maxDailyLossPct) {
                this.deps.session.status = 'paused';
                this.deps.session.lastError = { code: 'daily-loss-limit', message: 'Account daily loss limit reached', at: new Date().toISOString() };
                this.lifecycle('paused', this.deps.session.lastError.message);
                this.deps.persist();
                return;
            }
            const positions = await this.deps.router.getPositions();
            const existing = positions.filter(p => p.symbol === symbol);
            const reversing = existing.some(p => p.direction !== entry.direction);
            if (!reversing && existing.length >= Math.max(1, this.strategy.strategyOptions?.pyramiding ?? 0)) {
                continue;
            }
            if (existing.some(p => p.clientId === entry.id))
                throw new Error('Reusing an active Pine entry ID is unsupported');
            if (!reversing && risk.exposureCount >= this.deps.session.risk.maxOpenPositions)
                continue;
            const exit = ps.exits.get(entry.id);
            if (!exit?.stop)
                throw new Error(`Entry ${entry.id} has no same-bar protective strategy.exit stop`);
            const sizing = await this.deps.router.getSizingContext(symbol);
            if (!sizing || Date.now() - sizing.quoteTime > 30_000)
                throw new Error('Fresh risk sizing is unavailable');
            if (sizing.unitsPerLot !== ps.sizing.unitsPerLot || sizing.accountCurrency !== this.deps.session.accountCurrency) {
                throw new Error('Broker contract or account currency changed');
            }
            const quote = entry.direction === 1 ? sizing.ask : sizing.bid;
            const slippageTicks = this.strategy.strategyOptions?.slippage ?? 0;
            const deviationPoints = Math.ceil(slippageTicks * sizing.tickSize / sizing.pointSize);
            const entryPrice = quote + entry.direction * deviationPoints * sizing.pointSize;
            if ((quote - exit.stop) * entry.direction <= 0)
                throw new Error('Stop loss is on the wrong side of the market');
            if (exit.takeProfit != null && (!Number.isFinite(exit.takeProfit) || (exit.takeProfit - entryPrice) * entry.direction <= 0)) {
                throw new Error('Take profit is on the wrong side of the entry');
            }
            const volume = computeVolume({ userQty: entry.qty, riskPct: this.deps.session.risk.maxRiskPctPerTrade,
                entryPrice, quantityPrice: ps.runtime.close.get(0), stopPrice: exit.stop, sizing,
                quantityEquity: ps.equity, strategyOptions: this.strategy.strategyOptions });
            if (this.stopping || this.deps.session.status !== 'running')
                return;
            if (reversing) {
                for (const position of existing)
                    await this.closeOwnedPosition(position, position.volume);
                await this.refreshMetrics();
                risk = await this.deps.router.getRiskSnapshot();
                if (risk.dailyLossPct >= this.deps.session.risk.maxDailyLossPct) {
                    this.deps.session.status = 'paused';
                    this.deps.session.lastError = { code: 'daily-loss-limit', message: 'Account daily loss limit reached after closing opposite exposure', at: new Date().toISOString() };
                    this.lifecycle('paused', this.deps.session.lastError.message);
                    this.deps.persist();
                    return;
                }
                if (risk.exposureCount >= this.deps.session.risk.maxOpenPositions)
                    return;
            }
            if (this.stopping || this.deps.session.status !== 'running')
                return;
            this.events.write({ category: 'signal', ts: new Date().toISOString(), instrument: symbol,
                signalType: 'strategy.entry', direction: entry.direction === 1 ? 'long' : 'short',
                entryPrice, slPrice: exit.stop, tpPrice: exit.takeProfit, lot: volume });
            this.deps.persist(); // Refuse writes when durable state/audit storage is unavailable.
            emitOperateAlert(this.deps.session, 'signal.detected', 'Operate entry signal', `${entry.direction === 1 ? 'Buy' : 'Sell'} signal ${entry.id} on ${symbol}.`, { symbol, entryId: entry.id, direction: entry.direction, volume, stopLoss: exit.stop });
            const result = await this.deps.router.openOrder({ clientId: entry.id, symbol, direction: entry.direction,
                volume, limitPrice: null, stopLoss: exit.stop, takeProfit: exit.takeProfit,
                riskPct: this.deps.session.risk.maxRiskPctPerTrade, maxOpenPositions: this.deps.session.risk.maxOpenPositions,
                deviationPoints })
                .catch(err => {
                if (err instanceof BrokerOrderRejectedError) {
                    emitOperateAlert(this.deps.session, 'order.rejected', 'Operate order rejected', err.message, { symbol, entryId: entry.id });
                }
                throw err;
            });
            this.deps.session.metrics.ordersSent++;
            this.deps.session.metrics.signalsTaken++;
            this.events.write({ category: 'order', ts: new Date().toISOString(), instrument: symbol,
                action: 'open', brokerOrderId: result.brokerOrderId, lot: volume, price: result.fillPrice ?? undefined });
            emitOperateAlert(this.deps.session, 'order.placed', 'Operate order accepted', `Broker accepted order ${result.brokerOrderId} on ${symbol}.`, { brokerOrderId: result.brokerOrderId, symbol, volume, fillPrice: result.fillPrice });
            const filled = (await this.deps.router.getPositions()).filter(p => p.symbol === symbol && p.clientId === entry.id);
            const fillSizing = await this.deps.router.getSizingContext(symbol);
            if (!fillSizing)
                throw new Error('Cannot verify nominal risk after broker execution');
            for (const position of filled) {
                const loss = Math.max(0, (position.openPrice - position.stopLoss) * position.direction) / fillSizing.tickSize *
                    fillSizing.tickValue * position.volume;
                if (!Number.isFinite(position.stopLoss) || position.stopLoss <= 0 ||
                    !Number.isFinite(loss) || loss > fillSizing.equity * this.deps.session.risk.maxRiskPctPerTrade / 100 + 1e-8) {
                    await this.closeOwnedPosition(position, position.volume);
                    throw new Error('Broker fill breached protective-stop or nominal-risk requirements and was closed');
                }
            }
            ps.exitIds.set(entry.id, exit.id);
            await this.refreshMetrics();
            if (!ps.positions.some(p => p.positionId === result.brokerOrderId) &&
                !ps.closedTrades.some(t => t.positionId === result.brokerOrderId && t.clientId === entry.id)) {
                throw new Error('Accepted order is absent from owned positions and confirmed closing history; reconcile before continuing');
            }
            this.deps.persist();
        }
        await this.refreshMetrics();
    }
    async closeOwnedPosition(position, volume) {
        await this.deps.router.closePosition({ ...position, volume });
        const full = Math.abs(volume - position.volume) < 1e-8;
        this.events.write({ category: 'position', ts: new Date().toISOString(), instrument: position.symbol,
            brokerOrderId: position.brokerOrderId, action: full ? 'closed' : 'partially-closed', closedVolume: volume });
        if (full)
            emitOperateAlert(this.deps.session, 'position.closed', 'Operate position closed', `Closed owned position ${position.brokerOrderId} on ${position.symbol}.`, { brokerOrderId: position.brokerOrderId, symbol: position.symbol });
    }
    async refreshMetrics() {
        const [positions, closedTrades, realized, risk] = await Promise.all([
            this.deps.router.getPositions(), this.deps.router.getClosedTrades(),
            this.deps.router.getRealizedPnl(), this.deps.router.getRiskSnapshot(),
        ]);
        if (!Number.isFinite(realized) || positions.some(p => !Number.isFinite(p.unrealizedPnl) || !(p.stopLoss > 0) ||
            !p.clientId || !p.positionId || !Number.isFinite(p.openedAt) || p.openedAt <= 0 || !Number.isFinite(p.volume) || p.volume <= 0) ||
            closedTrades.some(t => !t.clientId || !t.positionId || !t.brokerDealId ||
                ![t.volume, t.entryPrice, t.exitPrice, t.openedAt, t.closedAt].every(v => Number.isFinite(v) && v > 0) ||
                !Number.isFinite(t.pnl))) {
            throw new Error('Invalid broker metrics or unprotected session position');
        }
        for (const [symbol, ps] of this.perSymbol) {
            ps.positions = positions.filter(p => p.symbol === symbol)
                .sort((a, b) => a.openedAt - b.openedAt || Number(a.positionId) - Number(b.positionId));
            ps.closedTrades = closedTrades.filter(t => t.symbol === symbol);
            for (const entryId of ps.exitIds.keys()) {
                if (!ps.positions.some(p => p.clientId === entryId))
                    ps.exitIds.delete(entryId);
            }
            ps.equity = risk.equity;
        }
        this.deps.session.metrics.realizedPnl = realized;
        this.deps.session.metrics.unrealizedPnl = positions.reduce((sum, p) => sum + p.unrealizedPnl, 0);
        this.deps.session.metricsUpdatedAt = new Date().toISOString();
        this.events.write({ category: 'state', ts: new Date().toISOString(), status: this.deps.session.status,
            ...this.deps.session.metrics, openPositions: positions.length, accountCurrency: this.deps.session.accountCurrency });
        this.deps.persist();
    }
    async heartbeat() {
        await this.assertCapabilities();
        if (!this.deps.quotes.isHealthy()) {
            if (this.deps.session.status === 'running') {
                this.deps.session.status = 'paused';
                this.deps.session.lastError = { code: 'stale-quotes', message: 'Fresh quotes are missing for one or more symbols', at: new Date().toISOString() };
                this.lifecycle('paused', this.deps.session.lastError.message);
            }
        }
        await this.refreshMetrics();
        const risk = await this.deps.router.getRiskSnapshot();
        if (risk.dailyLossPct >= this.deps.session.risk.maxDailyLossPct && this.deps.session.status === 'running') {
            this.deps.session.status = 'paused';
            this.deps.session.lastError = { code: 'daily-loss-limit', message: 'Account daily loss limit reached', at: new Date().toISOString() };
            this.lifecycle('paused', this.deps.session.lastError.message);
        }
        this.deps.persist();
    }
    static get magic() { return ARPABOX_MAGIC; }
}
export function validateRisk(risk) {
    if (!risk || !Number.isFinite(risk.maxRiskPctPerTrade) || risk.maxRiskPctPerTrade <= 0 || risk.maxRiskPctPerTrade > 1 ||
        !Number.isInteger(risk.maxOpenPositions) || risk.maxOpenPositions <= 0 ||
        !Number.isFinite(risk.maxDailyLossPct) || risk.maxDailyLossPct <= 0 || risk.maxDailyLossPct > 100) {
        throw new Error('Risk requires 0 < per-trade risk <= 1%, positive integer position limit, and 0 < daily loss <= 100%');
    }
}
export function isTradingWindow(time) {
    const date = new Date(time);
    const minutes = date.getUTCHours() * 60 + date.getUTCMinutes();
    return date.getUTCDay() !== 0 && date.getUTCDay() !== 6 &&
        ((minutes >= 9 * 60 && minutes < 10 * 60) || (minutes >= 15 * 60 + 30 && minutes < 16 * 60 + 30));
}
export function computeVolume(args) {
    const { userQty, riskPct, entryPrice, stopPrice, sizing } = args;
    if (!sizing || ![riskPct, entryPrice, stopPrice, sizing.equity, sizing.tickSize,
        sizing.tickValue, sizing.volumeMin, sizing.volumeMax, sizing.volumeStep, sizing.fxRateProfitToAccount,
        sizing.unitsPerLot, sizing.pointValue]
        .every(v => typeof v === 'number' && Number.isFinite(v) && v > 0) ||
        riskPct > 1 || sizing.volumeMax < sizing.volumeMin || entryPrice === stopPrice ||
        (userQty != null && (!Number.isFinite(userQty) || userQty <= 0))) {
        throw new Error('Cannot safely size an order from invalid risk inputs');
    }
    const lossPerLot = Math.abs(entryPrice - stopPrice) / sizing.tickSize * sizing.tickValue * sizing.fxRateProfitToAccount;
    const budget = sizing.equity * riskPct / 100;
    let units = userQty;
    if (units == null) {
        const value = args.strategyOptions?.default_qty_value ?? 1;
        const type = args.strategyOptions?.default_qty_type ?? 'fixed';
        if (type === 'fixed')
            units = value;
        else if (type === 'cash' || type === 'percent_of_equity') {
            const referencePrice = args.quantityPrice;
            const equity = args.quantityEquity ?? sizing.equity;
            if (!referencePrice || !Number.isFinite(referencePrice) || referencePrice <= 0 || !Number.isFinite(equity) || equity <= 0) {
                throw new Error('Declared allocation requires a valid decision-bar price and account equity');
            }
            const cash = type === 'cash' ? value : equity * value / 100;
            units = cash / (referencePrice * sizing.pointValue);
        }
        else
            throw new Error('Unsupported Pine quantity declaration');
    }
    if (!Number.isFinite(units) || units <= 0)
        throw new Error('Declared Pine quantity must be positive');
    const raw = units / sizing.unitsPerLot;
    const volume = floorVolume(raw, sizing.volumeStep);
    if (!Number.isFinite(volume) || volume < sizing.volumeMin || volume > sizing.volumeMax) {
        throw new Error('Declared Pine quantity is outside broker volume bounds; it was not resized');
    }
    if (volume * lossPerLot > budget + 1e-8) {
        throw new Error('Declared Pine quantity exceeds the permitted nominal risk; it was not resized');
    }
    return volume;
}
function floorVolume(volume, step) {
    return Number((Math.floor(volume / step + 1e-9) * step).toFixed(10));
}
export function closeVolume(requested, remaining, sizing) {
    const volume = floorVolume(Math.min(requested, remaining), sizing.volumeStep);
    if (!Number.isFinite(volume) || volume < sizing.volumeMin ||
        (remaining - volume > 1e-8 && remaining - volume < sizing.volumeMin - 1e-8)) {
        throw new Error('Partial close cannot satisfy broker volume constraints without changing the requested semantics');
    }
    return volume;
}
