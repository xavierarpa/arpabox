/** MT5 Operate adapters. Every write is scoped to a persisted session token. */
import { createHash } from 'node:crypto';
import { bridgeCall, bridgePost } from '../../mt5/index.js';
import { getTerminalManager } from '../../mt5/manager-singleton.js';
import { BridgeHttpError } from '../../mt5/terminal-health.js';
import { mt5AccountEnvironment, mt5AutomationBlockReason } from '../../mt5/account-capabilities.js';
import type { AccountInfoResponse, OrderResponse, PositionResponse, TerminalInstance } from '../../mt5/types.js';
import { BrokerOrderRejectedError, TIMEFRAME_MS } from '../types.js';
import type {
  BrokerCapabilities, BrokerClosedTrade, BrokerPosition, Candle, ClosePositionRequest, OrderRequest,
  OrderResult, OrderRouter, QuoteSource, SizingContext, TickListener, Timeframe,
} from '../types.js';

type AccountInfo = AccountInfoResponse;
interface Mt5Tick {
  bid: number; ask: number; time: number; time_msc?: number;
}
interface Deal {
  ticket: number; symbol: string; type: 'buy' | 'sell' | 'other'; entry: 'in' | 'out' | 'inout' | 'other';
  volume: number; price: number; time_msc: number;
  magic: number; comment: string; position_id: number; time: number;
  profit: number; swap: number; commission: number; fee?: number;
  external_flow?: boolean;
}
interface SymbolInfo {
  point: number; volume_min: number; volume_max: number; volume_step: number;
  trade_tick_size: number; trade_tick_value: number; trade_tick_value_loss?: number;
  trade_contract_size: number;
}
interface WriteResult {
  ok: boolean; failed?: boolean; code?: number | string; retcode?: number;
  order?: number; deal?: number; price?: number; volume?: number;
}
const HEALTH_MS = 30_000;

function getInstance(accountId: string): TerminalInstance {
  const inst = getTerminalManager().getAllInstances().find(i => i.account.id === accountId);
  if (!inst || inst.status !== 'running') throw new Error(`MT5 terminal not running for ${accountId}`);
  return inst;
}
function positive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}
function tickTime(tick: Mt5Tick): number {
  return tick.time_msc && tick.time_msc > 0 ? tick.time_msc : tick.time * 1000;
}
function validTick(tick: Mt5Tick): boolean {
  const time = tickTime(tick);
  return positive(tick.bid) && positive(tick.ask) && tick.ask >= tick.bid &&
    positive(time) && Date.now() - time <= HEALTH_MS && time <= Date.now() + 5_000;
}
function accepted(result: WriteResult, operation: string): void {
  const code = Number(result.code ?? result.retcode);
  if (code === 10012 || code === 10031) throw new Error(`MT5 ${operation} outcome is unknown: ${code}`);
  if (result.ok === false || result.failed) {
    throw new BrokerOrderRejectedError(`MT5 ${operation} rejected: ${result.code ?? result.retcode ?? 'unknown result'}`);
  }
  if (result.ok !== true) throw new Error(`MT5 ${operation} returned no confirmed acknowledgement`);
}
function utcMidnight(): number {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  return date.getTime();
}
function dealPnl(deal: Deal): number {
  const values = [deal.profit, deal.swap, deal.commission, deal.fee ?? 0];
  if (!values.every(Number.isFinite)) throw new Error('Invalid broker deal accounting');
  return values.reduce((sum, value) => sum + value, 0);
}

export class Mt5QuoteSource implements QuoteSource {
  private readonly listeners = new Set<TickListener>();
  private readonly lastTimes = new Map<string, number>();
  private symbols: string[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private polling: Promise<void> | null = null;
  private stopped = true;

  constructor(private readonly accountId: string) {}

  async getCandles(symbol: string, timeframe: Timeframe, count: number): Promise<Candle[]> {
    const inst = getInstance(this.accountId);
    const rows = await bridgeCall<Array<Candle & { tick_volume: number }>>(inst,
      `/api/candles?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&count=${count + 1}`);
    if (!Array.isArray(rows)) throw new Error(`Invalid candle response for ${symbol}`);
    const currentBucket = Math.floor(Date.now() / TIMEFRAME_MS[timeframe]) * TIMEFRAME_MS[timeframe];
    let previous = -1;
    const candles: Candle[] = [];
    for (const row of rows) {
      const time = row.time * 1000;
      if (![time, row.open, row.high, row.low, row.close].every(positive) ||
          time <= previous || row.high < Math.max(row.open, row.close, row.low) ||
          row.low > Math.min(row.open, row.close) ||
          !Number.isFinite(row.tick_volume) || row.tick_volume < 0) {
        throw new Error(`Invalid or unordered broker candles for ${symbol}`);
      }
      previous = time;
      if (time >= currentBucket) continue;
      candles.push({ time, open: row.open, high: row.high, low: row.low,
        close: row.close, volume: row.tick_volume });
    }
    return candles.slice(-count);
  }

  async start(symbols: string[]): Promise<void> {
    if (this.timer) return;
    this.symbols = [...new Set(symbols)];
    this.stopped = false;
    await this.poll();
    if (!this.isHealthy()) throw new Error('Fresh quotes are required for every selected symbol');
    if (this.stopped) return;
    this.timer = setInterval(() => {
      void this.poll().catch(err => console.warn('[mt5-quote]', (err as Error).message));
    }, 1_000);
  }
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.polling;
    this.listeners.clear();
  }
  onTick(listener: TickListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  isHealthy(): boolean {
    return this.symbols.length > 0 && this.symbols.every(symbol =>
      Date.now() - (this.lastTimes.get(symbol) ?? 0) <= HEALTH_MS);
  }
  getLastTickAt(): number {
    return this.symbols.length ? Math.min(...this.symbols.map(s => this.lastTimes.get(s) ?? 0)) : 0;
  }
  private poll(): Promise<void> {
    if (this.polling) return this.polling;
    this.polling = this.pollOnce().finally(() => { this.polling = null; });
    return this.polling;
  }
  private async pollOnce(): Promise<void> {
    const inst = getInstance(this.accountId);
    for (const symbol of this.symbols) {
      if (this.stopped) return;
      const tick = await bridgeCall<Mt5Tick>(inst, `/api/tick?symbol=${encodeURIComponent(symbol)}`);
      const time = tickTime(tick);
      if (this.stopped || !validTick(tick) || time <= (this.lastTimes.get(symbol) ?? 0)) continue;
      this.lastTimes.set(symbol, time);
      // Broker candles use bid prices; the runner fetches authoritative OHLCV on boundaries.
      for (const listener of this.listeners) listener(symbol, {
        price: tick.bid, bid: tick.bid, ask: tick.ask, time,
      });
    }
  }
}

export class Mt5OrderRouter implements OrderRouter {
  private readonly prefix: string;
  private readonly clientIds = new Map<string, string>();
  private readonly identity: { login: number; server: string };

  constructor(
    private readonly accountId: string,
    private readonly magic: number,
    sessionId: string,
    private readonly startedAt: string,
    expectedIdentity?: { login: number; server: string },
    private readonly slippagePoints = 20,
  ) {
    if (!sessionId || !Number.isFinite(Date.parse(startedAt))) throw new Error('Session identity is required');
    this.prefix = `op:${createHash('sha256').update(sessionId).digest('hex').slice(0, 16)}:`;
    const account = expectedIdentity ?? getInstance(accountId).account;
    this.identity = { login: account.login, server: account.server };
  }
  getIdentity(): { login: number; server: string } {
    return { ...this.identity };
  }
  private instance(): TerminalInstance {
    const inst = getInstance(this.accountId);
    if (inst.account.login !== this.identity.login || inst.account.server !== this.identity.server) {
      throw new Error('Terminal account changed; session is bound to its original broker identity');
    }
    return inst;
  }
  private owns(item: { magic: number; comment: string }): boolean {
    return item.magic === this.magic && item.comment.startsWith(this.prefix);
  }
  private ownership(): Record<string, string | number> {
    return { magic: this.magic, owner: this.prefix, expectedLogin: this.identity.login, expectedServer: this.identity.server };
  }
  async getCapabilities(verifyClock = true): Promise<BrokerCapabilities> {
    try {
      const inst = this.instance();
      const info = await bridgeCall<AccountInfo>(inst, '/api/account-info');
      const detected = mt5AccountEnvironment(info.trade_mode);
      const environment = detected === 'demo' || detected === 'real' ? detected : undefined;
      let reason = mt5AutomationBlockReason(info, verifyClock);
      if (info.login !== inst.account.login || info.server !== inst.account.server) {
        reason = 'Connected terminal identity does not match the selected account';
      }
      return { bridgeReady: true, tradeAllowed: !reason, reason, environment };
    } catch (err) {
      return { bridgeReady: false, tradeAllowed: false, reason: (err as Error).message };
    }
  }
  private async assertCapabilities(verifyClock = true): Promise<void> {
    const caps = await this.getCapabilities(verifyClock);
    if (!caps.bridgeReady || !caps.tradeAllowed) throw new Error(caps.reason ?? 'Broker unavailable');
  }
  async getPositions(): Promise<BrokerPosition[]> {
    const list = await bridgeCall<PositionResponse[]>(this.instance(), '/api/positions');
    if (!Array.isArray(list)) throw new Error('Invalid positions response');
    return list.filter(p => this.owns(p)).map(p => ({
      brokerOrderId: String(p.ticket), symbol: p.symbol, direction: p.type === 'buy' ? 1 : -1,
      volume: p.volume, openPrice: p.open_price, currentPrice: p.current_price,
      stopLoss: p.sl, takeProfit: p.tp || null, unrealizedPnl: p.profit + p.swap,
      comment: p.comment, clientId: this.clientIds.get(p.comment),
      positionId: String(p.identifier ?? p.ticket), openedAt: p.open_time_msc ?? p.open_time * 1000,
    }));
  }
  async openOrder(request: OrderRequest): Promise<OrderResult> {
    await this.assertCapabilities();
    if (request.limitPrice != null) throw new Error('Pending entries are not supported by autonomous Operate');
    if (!positive(request.volume) || !positive(request.stopLoss)) throw new Error('Invalid volume or protective stop');
    const comment = this.prefix + createHash('sha256').update(`${request.symbol}:${request.clientId}`).digest('hex').slice(0, 10);
    this.clientIds.set(comment, request.clientId);
    const res = await bridgePost<WriteResult>(this.instance(), '/api/open-position', {
      orderType: request.direction === 1 ? 'buy' : 'sell', symbol: request.symbol,
      volume: request.volume, sl: request.stopLoss, tp: request.takeProfit ?? 0,
      deviation: request.deviationPoints ?? this.slippagePoints, comment, ...this.ownership(),
      maxRiskPct: request.riskPct ?? 1, maxOpenPositions: request.maxOpenPositions,
    }).catch(err => {
      if (err instanceof BridgeHttpError) {
        let result: WriteResult | undefined;
        try { result = JSON.parse(err.responseBody) as WriteResult; } catch { /* Not a broker acknowledgement. */ }
        if (result?.ok === false) accepted(result, 'open-position');
      }
      throw err;
    });
    accepted(res, 'open-position');
    if (!res.order || !Number.isSafeInteger(res.order)) throw new Error('Broker accepted order without a reliable ticket; reconcile before resuming');
    return { brokerOrderId: String(res.order), fillPrice: res.price ?? null, executedVolume: res.volume, raw: { ...res } };
  }
  private async ownedPosition(ticket: string, symbol: string): Promise<BrokerPosition> {
    const position = (await this.getPositions()).find(p => p.brokerOrderId === ticket && p.symbol === symbol);
    if (!position) throw new Error(`Position ${ticket} is not owned by this session`);
    return position;
  }
  async modifyStop(ticket: string, symbol: string, stop: number, takeProfit?: number | null, riskPct = 1): Promise<void> {
    const position = await this.ownedPosition(ticket, symbol);
    if (!positive(stop)) throw new Error('Cannot remove the protective stop');
    const sizing = await this.getSizingContext(symbol);
    const loss = Math.max(0, (position.openPrice - stop) * position.direction) / sizing.tickSize * sizing.tickValue * position.volume;
    if (!positive(riskPct) || riskPct > 1 || loss > sizing.equity * riskPct / 100 + 1e-8) {
      throw new Error('Protective stop would exceed the permitted nominal risk');
    }
    const res = await bridgePost<WriteResult>(this.instance(), '/api/modify-position', {
      ticket: Number(ticket), sl: stop, tp: takeProfit === undefined ? position.takeProfit ?? 0 : takeProfit ?? 0,
      ...this.ownership(), maxRiskPct: riskPct,
    });
    accepted(res, 'modify-position');
  }
  async closePosition(request: ClosePositionRequest): Promise<OrderResult> {
    const before = await this.ownedPosition(request.brokerOrderId, request.symbol);
    if (!positive(request.volume) || request.volume > before.volume + 1e-10) throw new Error('Invalid owned close volume');
    const res = await bridgePost<WriteResult>(this.instance(), '/api/close-position', {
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
  async flatten(): Promise<{ closed: number; failed: number }> {
    await this.assertCapabilities(false);
    const inst = this.instance();
    const orders = await bridgeCall<OrderResponse[]>(inst, '/api/orders');
    let closed = 0;
    let failed = 0;
    for (const order of orders.filter(o => this.owns(o))) {
      try {
        accepted(await bridgePost<WriteResult>(inst, '/api/cancel-order', {
          ticket: order.ticket, ...this.ownership(),
        }), 'cancel-order');
      } catch { failed++; }
    }
    for (const position of await this.getPositions()) {
      try { await this.closePosition(position); closed++; } catch { failed++; }
    }
    const remainingOrders = await bridgeCall<OrderResponse[]>(inst, '/api/orders');
    const remainingPositions = await this.getPositions();
    failed = Math.max(failed, remainingOrders.filter(o => this.owns(o)).length + remainingPositions.length);
    return { closed, failed };
  }
  private async history(from: number): Promise<Deal[]> {
    const deals = await bridgeCall<Deal[]>(this.instance(),
      `/api/history/deals?from=${Math.floor(from / 1000)}`);
    if (!Array.isArray(deals)) throw new Error('Invalid deal history response');
    return deals;
  }
  private async sessionPnl(since: number): Promise<number> {
    const deals = await this.history(Date.parse(this.startedAt));
    // SL/TP and manual exits can have a different comment/magic. Attribute by position id.
    const owned = new Set(deals.filter(d => this.owns(d)).map(d => d.position_id));
    return deals.filter(d => owned.has(d.position_id) && d.time * 1000 >= since)
      .reduce((sum, d) => sum + dealPnl(d), 0);
  }
  getRealizedPnlToday(): Promise<number> { return this.sessionPnl(utcMidnight()); }
  getRealizedPnl(): Promise<number> { return this.sessionPnl(0); }
  async getClosedTrades(): Promise<BrokerClosedTrade[]> {
    const deals = await this.history(Date.parse(this.startedAt));
    const ownedIds = new Set(deals.filter(d => this.owns(d)).map(d => d.position_id));
    const ordered = deals.filter(d => ownedIds.has(d.position_id))
      .sort((a, b) => a.time_msc - b.time_msc || a.ticket - b.ticket);
    const entries = new Map<number, {
      clientId: string; symbol: string; direction: 1 | -1; remaining: number;
      price: number; openedAt: number; fees: number;
    }>();
    const closed: BrokerClosedTrade[] = [];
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
      } else if (deal.entry === 'out') {
        const entry = entries.get(deal.position_id);
        if (!entry || deal.volume > entry.remaining + 1e-8) throw new Error('Unmatched or oversized broker closing fill');
        const entryFee = entry.fees * deal.volume / entry.remaining;
        closed.push({ brokerDealId: String(deal.ticket), positionId: String(deal.position_id),
          clientId: entry.clientId, symbol: entry.symbol, direction: entry.direction, volume: deal.volume,
          entryPrice: entry.price, exitPrice: deal.price, openedAt: entry.openedAt, closedAt: deal.time_msc,
          pnl: dealPnl(deal) + entryFee });
        entry.remaining -= deal.volume;
        entry.fees -= entryFee;
      } else {
        throw new Error(`Unsupported owned broker deal entry type: ${deal.entry}`);
      }
    }
    return closed;
  }
  async getRiskSnapshot(): Promise<{ equity: number; dailyLossPct: number; exposureCount: number }> {
    const inst = this.instance();
    const [account, deals, positions, orders] = await Promise.all([
      bridgeCall<AccountInfo>(inst, '/api/account-info'), this.history(utcMidnight()),
      bridgeCall<PositionResponse[]>(inst, '/api/positions'), bridgeCall<OrderResponse[]>(inst, '/api/orders'),
    ]);
    const openingBalance = account.balance - deals.reduce((sum, d) => sum + dealPnl(d), 0);
    if (deals.some(d => typeof d.external_flow !== 'boolean')) throw new Error('Broker history does not classify external cash flows');
    const tradingPnl = deals.filter(d => !d.external_flow).reduce((sum, d) => sum + dealPnl(d), 0);
    if (!positive(account.equity) || !positive(openingBalance) || !Array.isArray(positions) || !Array.isArray(orders)) {
      throw new Error('Invalid account risk snapshot');
    }
    return { equity: account.equity,
      dailyLossPct: Math.max(0, -(tradingPnl + account.equity - account.balance) / openingBalance * 100),
      exposureCount: positions.length + orders.length };
  }
  async getSizingContext(symbol: string): Promise<SizingContext> {
    const inst = this.instance();
    const [info, account, tick] = await Promise.all([
      bridgeCall<SymbolInfo>(inst, `/api/symbol-info?symbol=${encodeURIComponent(symbol)}`),
      bridgeCall<AccountInfo>(inst, '/api/account-info'),
      bridgeCall<Mt5Tick>(inst, `/api/tick?symbol=${encodeURIComponent(symbol)}`),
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
