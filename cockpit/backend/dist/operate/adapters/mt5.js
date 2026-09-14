/** MT5 Operate adapters. Every write is scoped to a persisted session token. */
import { createHash } from 'node:crypto';
import { bridgeCall, bridgePost } from '../../mt5/index.js';
import { getTerminalManager } from '../../mt5/manager-singleton.js';
import { BridgeHttpError } from '../../mt5/terminal-health.js';
import { mt5AccountEnvironment, mt5AutomationBlockReason } from '../../mt5/account-capabilities.js';
import { BrokerOrderRejectedError, TIMEFRAME_MS } from '../types.js';
const HEALTH_MS = 30_000;
function getInstance(accountId) {
    const inst = getTerminalManager().getAllInstances().find(i => i.account.id === accountId);
    if (!inst || inst.status !== 'running')
        throw new Error(`MT5 terminal not running for ${accountId}`);
    return inst;
}
function positive(value) {
    return Number.isFinite(value) && value > 0;
}
function tickTime(tick) {
    return tick.time_msc && tick.time_msc > 0 ? tick.time_msc : tick.time * 1000;
}
function validTick(tick) {
    const time = tickTime(tick);
    return positive(tick.bid) && positive(tick.ask) && tick.ask >= tick.bid &&
        positive(time) && Date.now() - time <= HEALTH_MS && time <= Date.now() + 5_000;
}
function accepted(result, operation) {
    const code = Number(result.code ?? result.retcode);
    if (code === 10012 || code === 10031)
        throw new Error(`MT5 ${operation} outcome is unknown: ${code}`);
    if (result.ok === false || result.failed) {
        throw new BrokerOrderRejectedError(`MT5 ${operation} rejected: ${result.code ?? result.retcode ?? 'unknown result'}`);
    }
    if (result.ok !== true)
        throw new Error(`MT5 ${operation} returned no confirmed acknowledgement`);
}
function utcMidnight() {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    return date.getTime();
}
function dealPnl(deal) {
    const values = [deal.profit, deal.swap, deal.commission, deal.fee ?? 0];
    if (!values.every(Number.isFinite))
        throw new Error('Invalid broker deal accounting');
    return values.reduce((sum, value) => sum + value, 0);
}
export class Mt5QuoteSource {
    accountId;
    listeners = new Set();
    lastTimes = new Map();
    symbols = [];
    timer = null;
    polling = null;
    stopped = true;
    constructor(accountId) {
        this.accountId = accountId;
    }
    async getCandles(symbol, timeframe, count) {
        const inst = getInstance(this.accountId);
        const rows = await bridgeCall(inst, `/api/candles?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&count=${count + 1}`);
        if (!Array.isArray(rows))
            throw new Error(`Invalid candle response for ${symbol}`);
        const currentBucket = Math.floor(Date.now() / TIMEFRAME_MS[timeframe]) * TIMEFRAME_MS[timeframe];
        let previous = -1;
        const candles = [];
        for (const row of rows) {
            const time = row.time * 1000;
            if (![time, row.open, row.high, row.low, row.close].every(positive) ||
                time <= previous || row.high < Math.max(row.open, row.close, row.low) ||
                row.low > Math.min(row.open, row.close) ||
                !Number.isFinite(row.tick_volume) || row.tick_volume < 0) {
                throw new Error(`Invalid or unordered broker candles for ${symbol}`);
            }
            previous = time;
            if (time >= currentBucket)
                continue;
            candles.push({ time, open: row.open, high: row.high, low: row.low,
                close: row.close, volume: row.tick_volume });
        }
        return candles.slice(-count);
    }
    async start(symbols) {
        if (this.timer)
            return;
        this.symbols = [...new Set(symbols)];
        this.stopped = false;
        await this.poll();
        if (!this.isHealthy())
            throw new Error('Fresh quotes are required for every selected symbol');
        if (this.stopped)
            return;
        this.timer = setInterval(() => {
            void this.poll().catch(err => console.warn('[mt5-quote]', err.message));
        }, 1_000);
    }
    async stop() {
        this.stopped = true;
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
        await this.polling;
        this.listeners.clear();
    }
    onTick(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    isHealthy() {
        return this.symbols.length > 0 && this.symbols.every(symbol => Date.now() - (this.lastTimes.get(symbol) ?? 0) <= HEALTH_MS);
    }
    getLastTickAt() {
        return this.symbols.length ? Math.min(...this.symbols.map(s => this.lastTimes.get(s) ?? 0)) : 0;
    }
    poll() {
        if (this.polling)
            return this.polling;
        this.polling = this.pollOnce().finally(() => { this.polling = null; });
        return this.polling;
    }
    async pollOnce() {
        const inst = getInstance(this.accountId);
        for (const symbol of this.symbols) {
            if (this.stopped)
                return;
            const tick = await bridgeCall(inst, `/api/tick?symbol=${encodeURIComponent(symbol)}`);
            const time = tickTime(tick);
            if (this.stopped || !validTick(tick) || time <= (this.lastTimes.get(symbol) ?? 0))
                continue;
            this.lastTimes.set(symbol, time);
            // Broker candles use bid prices; the runner fetches authoritative OHLCV on boundaries.
            for (const listener of this.listeners)
                listener(symbol, {
                    price: tick.bid, bid: tick.bid, ask: tick.ask, time,
                });
        }
    }
}
export class Mt5OrderRouter {
    accountId;
    magic;
    startedAt;
    slippagePoints;
    prefix;
    clientIds = new Map();
    identity;
    constructor(accountId, magic, sessionId, startedAt, expectedIdentity, slippagePoints = 20) {
        this.accountId = accountId;
        this.magic = magic;
        this.startedAt = startedAt;
        this.slippagePoints = slippagePoints;
        if (!sessionId || !Number.isFinite(Date.parse(startedAt)))
            throw new Error('Session identity is required');
        this.prefix = `op:${createHash('sha256').update(sessionId).digest('hex').slice(0, 16)}:`;
        const account = expectedIdentity ?? getInstance(accountId).account;
        this.identity = { login: account.login, server: account.server };
    }
    getIdentity() {
        return { ...this.identity };
    }
    instance() {
        const inst = getInstance(this.accountId);
        if (inst.account.login !== this.identity.login || inst.account.server !== this.identity.server) {
            throw new Error('Terminal account changed; session is bound to its original broker identity');
        }
        return inst;
    }
    owns(item) {
        return item.magic === this.magic && item.comment.startsWith(this.prefix);
    }
    ownership() {
        return { magic: this.magic, owner: this.prefix, expectedLogin: this.identity.login, expectedServer: this.identity.server };
    }
    async getCapabilities(verifyClock = true) {
        try {
            const inst = this.instance();
            const info = await bridgeCall(inst, '/api/account-info');
            const detected = mt5AccountEnvironment(info.trade_mode);
            const environment = detected === 'demo' || detected === 'real' ? detected : undefined;
            let reason = mt5AutomationBlockReason(info, verifyClock);
            if (info.login !== inst.account.login || info.server !== inst.account.server) {
                reason = 'Connected terminal identity does not match the selected account';
            }
            return { bridgeReady: true, tradeAllowed: !reason, reason, environment };
        }
        catch (err) {
            return { bridgeReady: false, tradeAllowed: false, reason: err.message };
        }
    }
    async assertCapabilities(verifyClock = true) {
        const caps = await this.getCapabilities(verifyClock);
        if (!caps.bridgeReady || !caps.tradeAllowed)
            throw new Error(caps.reason ?? 'Broker unavailable');
    }
    async getPositions() {
        const list = await bridgeCall(this.instance(), '/api/positions');
        if (!Array.isArray(list))
            throw new Error('Invalid positions response');
        return list.filter(p => this.owns(p)).map(p => ({
            brokerOrderId: String(p.ticket), symbol: p.symbol, direction: p.type === 'buy' ? 1 : -1,
            volume: p.volume, openPrice: p.open_price, currentPrice: p.current_price,
            stopLoss: p.sl, takeProfit: p.tp || null, unrealizedPnl: p.profit + p.swap,
            comment: p.comment, clientId: this.clientIds.get(p.comment),
            positionId: String(p.identifier ?? p.ticket), openedAt: p.open_time_msc ?? p.open_time * 1000,
        }));
    }
    async openOrder(request) {
        await this.assertCapabilities();
        if (request.limitPrice != null)
            throw new Error('Pending entries are not supported by autonomous Operate');
        if (!positive(request.volume) || !positive(request.stopLoss))
            throw new Error('Invalid volume or protective stop');
        const comment = this.prefix + createHash('sha256').update(`${request.symbol}:${request.clientId}`).digest('hex').slice(0, 10);
        this.clientIds.set(comment, request.clientId);
        const res = await bridgePost(this.instance(), '/api/open-position', {
            orderType: request.direction === 1 ? 'buy' : 'sell', symbol: request.symbol,
            volume: request.volume, sl: request.stopLoss, tp: request.takeProfit ?? 0,
            deviation: request.deviationPoints ?? this.slippagePoints, comment, ...this.ownership(),
            maxRiskPct: request.riskPct ?? 1, maxOpenPositions: request.maxOpenPositions,
        }).catch(err => {
            if (err instanceof BridgeHttpError) {
                let result;
                try {
                    result = JSON.parse(err.responseBody);
                }
                catch { /* Not a broker acknowledgement. */ }
                if (result?.ok === false)
                    accepted(result, 'open-position');
            }
            throw err;
        });
        accepted(res, 'open-position');
        if (!res.order || !Number.isSafeInteger(res.order))
            throw new Error('Broker accepted order without a reliable ticket; reconcile before resuming');
        return { brokerOrderId: String(res.order), fillPrice: res.price ?? null, executedVolume: res.volume, raw: { ...res } };
    }
    async ownedPosition(ticket, symbol) {
        const position = (await this.getPositions()).find(p => p.brokerOrderId === ticket && p.symbol === symbol);
        if (!position)
            throw new Error(`Position ${ticket} is not owned by this session`);
        return position;
    }
    async modifyStop(ticket, symbol, stop, takeProfit, riskPct = 1) {
        const position = await this.ownedPosition(ticket, symbol);
        if (!positive(stop))
            throw new Error('Cannot remove the protective stop');
        const sizing = await this.getSizingContext(symbol);
        const loss = Math.max(0, (position.openPrice - stop) * position.direction) / sizing.tickSize * sizing.tickValue * position.volume;
        if (!positive(riskPct) || riskPct > 1 || loss > sizing.equity * riskPct / 100 + 1e-8) {
            throw new Error('Protective stop would exceed the permitted nominal risk');
        }
        const res = await bridgePost(this.instance(), '/api/modify-position', {
            ticket: Number(ticket), sl: stop, tp: takeProfit === undefined ? position.takeProfit ?? 0 : takeProfit ?? 0,
            ...this.ownership(), maxRiskPct: riskPct,
        });
        accepted(res, 'modify-position');
    }
    async closePosition(request) {
        const before = await this.ownedPosition(request.brokerOrderId, request.symbol);
        if (!positive(request.volume) || request.volume > before.volume + 1e-10)
            throw new Error('Invalid owned close volume');
        const res = await bridgePost(this.instance(), '/api/close-position', {
            ticket: Number(request.brokerOrderId), volume: request.volume, ...this.ownership(),
        });
        accepted(res, 'close-position');
        const remaining = (await this.getPositions()).find(p => p.positionId === before.positionId)?.volume ?? 0;
        const closed = before.volume - remaining;
        if (Math.abs(closed - request.volume) > 1e-8) {
            throw new Error(`Position ${request.brokerOrderId} close outcome differs from requested volume; reconcile before continuing`);
        }
        return { brokerOrderId: request.brokerOrderId, fillPrice: res.price ?? null, executedVolume: closed, raw: { ...res } };
    }
    async flatten() {
        await this.assertCapabilities(false);
        const inst = this.instance();
        const orders = await bridgeCall(inst, '/api/orders');
        let closed = 0;
        let failed = 0;
        for (const order of orders.filter(o => this.owns(o))) {
            try {
                accepted(await bridgePost(inst, '/api/cancel-order', {
                    ticket: order.ticket, ...this.ownership(),
                }), 'cancel-order');
            }
            catch {
                failed++;
            }
        }
        for (const position of await this.getPositions()) {
            try {
                await this.closePosition(position);
                closed++;
            }
            catch {
                failed++;
            }
        }
        const remainingOrders = await bridgeCall(inst, '/api/orders');
        const remainingPositions = await this.getPositions();
        failed = Math.max(failed, remainingOrders.filter(o => this.owns(o)).length + remainingPositions.length);
        return { closed, failed };
    }
    async history(from) {
        const deals = await bridgeCall(this.instance(), `/api/history/deals?from=${Math.floor(from / 1000)}`);
        if (!Array.isArray(deals))
            throw new Error('Invalid deal history response');
        return deals;
    }
    async sessionPnl(since) {
        const deals = await this.history(Date.parse(this.startedAt));
        // SL/TP and manual exits can have a different comment/magic. Attribute by position id.
        const owned = new Set(deals.filter(d => this.owns(d)).map(d => d.position_id));
        return deals.filter(d => owned.has(d.position_id) && d.time * 1000 >= since)
            .reduce((sum, d) => sum + dealPnl(d), 0);
    }
    getRealizedPnlToday() { return this.sessionPnl(utcMidnight()); }
    getRealizedPnl() { return this.sessionPnl(0); }
    async getClosedTrades() {
        const deals = await this.history(Date.parse(this.startedAt));
        const ownedIds = new Set(deals.filter(d => this.owns(d)).map(d => d.position_id));
        const ordered = deals.filter(d => ownedIds.has(d.position_id))
            .sort((a, b) => a.time_msc - b.time_msc || a.ticket - b.ticket);
        const entries = new Map();
        const closed = [];
        for (const deal of ordered) {
            if (![deal.ticket, deal.position_id, deal.time_msc, deal.volume, deal.price].every(positive)) {
                throw new Error('Broker fill history lacks valid ticket, time, quantity or price');
            }
            if (deal.entry === 'in') {
                const clientId = this.clientIds.get(deal.comment);
                if (!clientId || (deal.type !== 'buy' && deal.type !== 'sell')) {
                    throw new Error('Cannot reconcile the Pine entry identity of an owned broker fill');
                }
                const previous = entries.get(deal.position_id);
                if (previous && (previous.clientId !== clientId || previous.symbol !== deal.symbol ||
                    previous.direction !== (deal.type === 'buy' ? 1 : -1))) {
                    throw new Error('Broker position combines incompatible strategy entries');
                }
                const volume = (previous?.remaining ?? 0) + deal.volume;
                entries.set(deal.position_id, {
                    clientId, symbol: deal.symbol, direction: deal.type === 'buy' ? 1 : -1,
                    remaining: volume, price: ((previous?.price ?? 0) * (previous?.remaining ?? 0) + deal.price * deal.volume) / volume,
                    openedAt: previous?.openedAt ?? deal.time_msc, fees: (previous?.fees ?? 0) + dealPnl(deal),
                });
            }
            else if (deal.entry === 'out') {
                const entry = entries.get(deal.position_id);
                if (!entry || deal.volume > entry.remaining + 1e-8)
                    throw new Error('Unmatched or oversized broker closing fill');
                const entryFee = entry.fees * deal.volume / entry.remaining;
                closed.push({ brokerDealId: String(deal.ticket), positionId: String(deal.position_id),
                    clientId: entry.clientId, symbol: entry.symbol, direction: entry.direction, volume: deal.volume,
                    entryPrice: entry.price, exitPrice: deal.price, openedAt: entry.openedAt, closedAt: deal.time_msc,
                    pnl: dealPnl(deal) + entryFee });
                entry.remaining -= deal.volume;
                entry.fees -= entryFee;
            }
            else {
                throw new Error(`Unsupported owned broker deal entry type: ${deal.entry}`);
            }
        }
        return closed;
    }
    async getRiskSnapshot() {
        const inst = this.instance();
        const [account, deals, positions, orders] = await Promise.all([
            bridgeCall(inst, '/api/account-info'), this.history(utcMidnight()),
            bridgeCall(inst, '/api/positions'), bridgeCall(inst, '/api/orders'),
        ]);
        const openingBalance = account.balance - deals.reduce((sum, d) => sum + dealPnl(d), 0);
        if (deals.some(d => typeof d.external_flow !== 'boolean'))
            throw new Error('Broker history does not classify external cash flows');
        const tradingPnl = deals.filter(d => !d.external_flow).reduce((sum, d) => sum + dealPnl(d), 0);
        if (!positive(account.equity) || !positive(openingBalance) || !Array.isArray(positions) || !Array.isArray(orders)) {
            throw new Error('Invalid account risk snapshot');
        }
        return { equity: account.equity,
            dailyLossPct: Math.max(0, -(tradingPnl + account.equity - account.balance) / openingBalance * 100),
            exposureCount: positions.length + orders.length };
    }
    async getSizingContext(symbol) {
        const inst = this.instance();
        const [info, account, tick] = await Promise.all([
            bridgeCall(inst, `/api/symbol-info?symbol=${encodeURIComponent(symbol)}`),
            bridgeCall(inst, '/api/account-info'),
            bridgeCall(inst, `/api/tick?symbol=${encodeURIComponent(symbol)}`),
        ]);
        const tickValue = info.trade_tick_value_loss ?? info.trade_tick_value;
        if (![account.equity, info.trade_tick_size, tickValue, info.volume_min, info.volume_max,
            info.volume_step, info.point, info.trade_contract_size].every(positive) || !validTick(tick)) {
            throw new Error(`Invalid or stale sizing data for ${symbol}`);
        }
        // MT5 tick values are already in deposit currency. Applying another FX rate double-converts risk.
        return { equity: account.equity, accountCurrency: account.currency, symbol,
            tickSize: info.trade_tick_size, tickValue, volumeMin: info.volume_min,
            volumeMax: info.volume_max, volumeStep: info.volume_step,
            profitCurrency: account.currency, fxRateProfitToAccount: 1,
            bid: tick.bid, ask: tick.ask, quoteTime: tickTime(tick),
            slippageDistance: this.slippagePoints * info.point,
            pointSize: info.point, unitsPerLot: info.trade_contract_size,
            pointValue: tickValue / info.trade_tick_size / info.trade_contract_size };
    }
}
